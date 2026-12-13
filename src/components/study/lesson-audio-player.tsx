import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Headphones,
  LoaderCircle,
  Pause,
  Play,
  RefreshCw,
  Square,
  Volume2,
} from "lucide-react";
import {
  estimateAudioDurationSeconds,
  isPodcastScript,
  parsePodcastScript,
  sanitizeAudioScript,
  type PodcastSpeaker,
} from "@/lib/study";

const SPEEDS = [1, 1.25, 1.5, 1.75, 2] as const;
type PlaybackSpeed = (typeof SPEEDS)[number];

/** Keep each utterance short: Chrome silently stops utterances longer than ~15 s. */
const MAX_SEGMENT_CHARS = 220;

const SPEAKER_LABEL: Record<PodcastSpeaker, string> = {
  prof: "🚔 Prof. PRF",
  aluno: "🎙️ Co-host (Dúvidas & Pegadinhas)",
};

type LessonAudioPlayerProps = {
  chapterTitle: string;
  dayNumber: number;
  roteiroAudio?: string | null;
  audioUrl?: string | null;
  onRegenerate: () => Promise<void>;
  regenerating?: boolean;
};

type SpeechSegment = {
  speaker: PodcastSpeaker;
  text: string;
  startChar: number;
  endChar: number;
};

type VoicePair = {
  prof: SpeechSynthesisVoice | null;
  aluno: SpeechSynthesisVoice | null;
  distinct: boolean;
};

function splitTurnIntoPieces(text: string): string[] {
  const sentences = text
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const pieces: string[] = [];
  let buffer = "";
  for (const sentence of sentences) {
    if (buffer && buffer.length + sentence.length + 1 > MAX_SEGMENT_CHARS) {
      pieces.push(buffer);
      buffer = sentence;
    } else {
      buffer = buffer ? `${buffer} ${sentence}` : sentence;
    }
  }
  if (buffer) pieces.push(buffer);
  return pieces;
}

function buildSegments(script: string): SpeechSegment[] {
  const segments: SpeechSegment[] = [];
  let offset = 0;
  for (const turn of parsePodcastScript(script)) {
    for (const piece of splitTurnIntoPieces(turn.text)) {
      segments.push({
        speaker: turn.speaker,
        text: piece,
        startChar: offset,
        endChar: offset + piece.length,
      });
      offset += piece.length + 1;
    }
  }
  return segments;
}

const MALE_HINTS =
  /\b(daniel|antonio|antônio|felipe|ricardo|fabio|fábio|humberto|julio|júlio|nicolau|valerio|valério|donato|macerio|male|masculin)/i;
const FEMALE_HINTS =
  /\b(maria|francisca|luciana|helena|thalita|leila|brenda|elza|giovanna|leticia|letícia|manuela|yara|fernanda|raquel|joana|catarina|camila|vitoria|vitória|female|feminin)/i;

function pickVoicePair(): VoicePair {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return { prof: null, aluno: null, distinct: false };
  }
  const all = window.speechSynthesis.getVoices();
  const ptBr = all.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith("pt-br"));
  const pool = ptBr.length ? ptBr : all.filter((v) => v.lang.toLowerCase().startsWith("pt"));
  if (!pool.length) return { prof: null, aluno: null, distinct: false };

  // Use only the best quality tier present: with any neural voice installed, legacy desktop
  // voices (Microsoft Daniel, Microsoft Maria) are never chosen; one neural voice is then
  // shared by both hosts with a pitch shift.
  const best = Math.max(...pool.map(voiceQuality));
  const tier = pool
    .filter((v) => voiceQuality(v) === best)
    .sort((a, b) => Number(NATURAL_HINT.test(b.name)) - Number(NATURAL_HINT.test(a.name)));

  const male = tier.find((v) => MALE_HINTS.test(v.name));
  const female = tier.find((v) => FEMALE_HINTS.test(v.name) && v !== male);
  const prof = male ?? tier.find((v) => v !== female) ?? tier[0]!;
  const aluno = female ?? tier.find((v) => v !== prof) ?? prof;
  return { prof, aluno, distinct: aluno !== prof };
}

const NATURAL_HINT = /natural/i;

/** 2 = neural ("Natural" in Edge, "Google" in Chrome), 1 = legacy system voice. */
function voiceQuality(voice: SpeechSynthesisVoice) {
  return NATURAL_HINT.test(voice.name) || /google/i.test(voice.name) ? 2 : 1;
}

type AudioCue = { speaker: PodcastSpeaker; start: number; end: number };

/** dia-N.mp3?v=... -> dia-N.cues.json?v=..., published next to the MP3 by generate-podcast-audio. */
function cuesUrlFor(audioUrl: string) {
  try {
    const url = new URL(audioUrl);
    if (!/\.mp3$/i.test(url.pathname)) return null;
    url.pathname = url.pathname.replace(/\.mp3$/i, ".cues.json");
    return url.toString();
  } catch {
    return null;
  }
}

function parseCues(value: unknown): AudioCue[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (c): c is AudioCue =>
      !!c &&
      (c.speaker === "prof" || c.speaker === "aluno") &&
      typeof c.start === "number" &&
      typeof c.end === "number",
  );
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function LessonAudioPlayer({
  chapterTitle,
  dayNumber,
  roteiroAudio,
  audioUrl,
  onRegenerate,
  regenerating = false,
}: LessonAudioPlayerProps) {
  const cleanScript = useMemo(() => sanitizeAudioScript(roteiroAudio ?? ""), [roteiroAudio]);
  const podcastMode = useMemo(() => isPodcastScript(cleanScript), [cleanScript]);
  const segments = useMemo(() => buildSegments(cleanScript), [cleanScript]);
  const totalChars = useMemo(
    () => (segments.length ? segments[segments.length - 1]!.endChar : 0),
    [segments],
  );
  const estimatedDuration = useMemo(
    () => estimateAudioDurationSeconds(cleanScript),
    [cleanScript],
  );

  const hasAudioFile = Boolean(audioUrl?.trim());
  const [speechSupported, setSpeechSupported] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [progressRatio, setProgressRatio] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [cues, setCues] = useState<AudioCue[]>([]);
  const [audioTime, setAudioTime] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playingRef = useRef(false);
  const speedRef = useRef<PlaybackSpeed>(1);
  const indexRef = useRef(0);
  const sessionTokenRef = useRef(0);
  const voicesRef = useRef<VoicePair>({ prof: null, aluno: null, distinct: false });

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    setSpeechSupported(true);
    const refresh = () => {
      const pair = pickVoicePair();
      voicesRef.current = pair;
    };
    refresh();
    window.speechSynthesis.addEventListener("voiceschanged", refresh);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", refresh);
  }, []);

  useEffect(() => {
    setCues([]);
    setAudioTime(0);
    const url = audioUrl?.trim() ? cuesUrlFor(audioUrl.trim()) : null;
    if (!url) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setCues(parseCues(data)))
      .catch(() => setCues([])); // no cues: the MP3 still plays, just without the speaker badge
    return () => controller.abort();
  }, [audioUrl]);

  useEffect(() => {
    speedRef.current = speed;
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  function cancelSpeech() {
    sessionTokenRef.current += 1;
    playingRef.current = false;
    setPlaying(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  function goToIndex(index: number) {
    indexRef.current = index;
    setCurrentIndex(index);
  }

  useEffect(() => {
    cancelSpeech();
    goToIndex(0);
    setStarted(false);
    setProgressRatio(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    return () => cancelSpeech();
  }, [dayNumber, cleanScript, audioUrl]);

  function speakFrom(index: number, rate: PlaybackSpeed) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (index >= segments.length) {
      cancelSpeech();
      goToIndex(0);
      setStarted(false);
      setProgressRatio(1);
      return;
    }

    const token = ++sessionTokenRef.current;
    window.speechSynthesis.cancel();

    const segment = segments[index]!;
    const pair = voicesRef.current;
    const utterance = new SpeechSynthesisUtterance(segment.text);
    utterance.lang = "pt-BR";
    utterance.rate = rate;
    const voice = segment.speaker === "aluno" ? pair.aluno : pair.prof;
    if (voice) utterance.voice = voice;
    if (segment.speaker === "aluno") {
      utterance.pitch = pair.distinct ? 1.02 : 1.15;
    } else {
      utterance.pitch = 0.96;
    }

    goToIndex(index);
    setStarted(true);
    if (totalChars > 0) setProgressRatio(segment.startChar / totalChars);

    utterance.onboundary = (event) => {
      if (sessionTokenRef.current !== token || totalChars <= 0) return;
      const currentChar = Math.min(totalChars, segment.startChar + (event.charIndex ?? 0));
      setProgressRatio(currentChar / totalChars);
    };
    utterance.onend = () => {
      if (sessionTokenRef.current !== token || !playingRef.current) return;
      speakFrom(index + 1, speedRef.current);
    };
    utterance.onerror = (event) => {
      if (sessionTokenRef.current !== token) return;
      // A dropped utterance should not freeze the queue: skip to the next one.
      if (playingRef.current && event.error !== "interrupted" && event.error !== "canceled") {
        speakFrom(index + 1, speedRef.current);
        return;
      }
      playingRef.current = false;
      setPlaying(false);
    };

    playingRef.current = true;
    setPlaying(true);
    window.speechSynthesis.speak(utterance);
  }

  function togglePlay() {
    if (hasAudioFile && audioRef.current) {
      if (playing) {
        audioRef.current.pause();
        setPlaying(false);
      } else {
        audioRef.current.playbackRate = speed;
        void audioRef.current.play();
        setPlaying(true);
      }
      return;
    }

    if (!speechSupported || !segments.length) return;
    if (playing) {
      // Pause keeps the current fala; resuming restarts it from its beginning,
      // which is reliable across browsers (speechSynthesis.pause is not).
      cancelSpeech();
    } else {
      const startIndex = progressRatio >= 0.999 ? 0 : indexRef.current;
      speakFrom(startIndex, speed);
    }
  }

  function handleStop() {
    if (hasAudioFile && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
      setProgressRatio(0);
      setAudioTime(0);
      return;
    }
    cancelSpeech();
    goToIndex(0);
    setStarted(false);
    setProgressRatio(0);
  }

  function handleSpeedChange(nextSpeed: PlaybackSpeed) {
    setSpeed(nextSpeed);
    speedRef.current = nextSpeed;
    if (hasAudioFile && audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
      return;
    }
    if (playingRef.current) speakFrom(indexRef.current, nextSpeed);
  }

  function handleSeek(nextRatio: number) {
    const clamped = Math.max(0, Math.min(1, nextRatio));
    setProgressRatio(clamped);

    if (hasAudioFile && audioRef.current && audioDuration > 0) {
      audioRef.current.currentTime = clamped * audioDuration;
      return;
    }

    if (!segments.length || totalChars <= 0) return;
    const targetChar = clamped * totalChars;
    const found = segments.findIndex((s) => s.endChar >= targetChar);
    const resolvedIndex = found === -1 ? segments.length - 1 : found;
    goToIndex(resolvedIndex);
    setStarted(true);
    if (playingRef.current) speakFrom(resolvedIndex, speedRef.current);
  }

  function handleDownload() {
    if (hasAudioFile && audioUrl) {
      const link = document.createElement("a");
      link.href = audioUrl;
      link.download = `aula-dia-${String(dayNumber).padStart(2, "0")}-prf.mp3`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
      return;
    }

    if (!cleanScript) return;
    const body = podcastMode
      ? parsePodcastScript(cleanScript)
          .map((t) => `${t.speaker === "prof" ? "Prof. PRF" : "Co-host"}: ${t.text}`)
          .join("\n\n")
      : cleanScript;
    const blob = new Blob([`${chapterTitle}\n\n${body}`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `roteiro-audio-dia-${String(dayNumber).padStart(2, "0")}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleRegenerateClick() {
    cancelSpeech();
    if (audioRef.current) audioRef.current.pause();
    await onRegenerate();
  }

  const totalSeconds = hasAudioFile && audioDuration > 0 ? audioDuration : estimatedDuration;
  const effectiveTotal = totalSeconds > 0 ? totalSeconds / speed : 0;
  const elapsedSeconds = effectiveTotal * progressRatio;
  // Who is speaking: MP3 follows its published cues, speech synthesis its current segment.
  const mp3Cue = cues.find((c) => audioTime >= c.start && audioTime < c.end + 0.4);
  const activeSpeaker: PodcastSpeaker | null = hasAudioFile
    ? audioTime > 0 || playing
      ? (mp3Cue?.speaker ?? null)
      : null
    : started
      ? (segments[currentIndex]?.speaker ?? null)
      : null;
  const showSpeakers = podcastMode && (hasAudioFile ? cues.length > 0 : speechSupported);

  if (!cleanScript && !hasAudioFile) {
    return (
      <section className="lesson-audio-player lesson-audio-empty" aria-label="Resumo em áudio">
        <div className="lesson-audio-head">
          <div className="lesson-audio-badge">
            <Headphones size={16} />
          </div>
          <div>
            <div className="lesson-audio-eyebrow">PODCAST PRF · RESUMO EM ÁUDIO</div>
            <p className="lesson-audio-title">
              Resumo em áudio ainda não gerado para este capítulo.
            </p>
          </div>
        </div>
        <button
          type="button"
          className="button primary"
          disabled={regenerating}
          onClick={handleRegenerateClick}
        >
          {regenerating ? <LoaderCircle className="spinner" size={15} /> : <RefreshCw size={15} />}
          {regenerating ? "Gerando roteiro..." : "Gerar áudio resumo"}
        </button>
      </section>
    );
  }

  return (
    <section className="lesson-audio-player" aria-label="Player de áudio da aula">
      {hasAudioFile && audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => {
            const d = e.currentTarget.duration;
            setAudioTime(e.currentTarget.currentTime);
            if (d > 0) setProgressRatio(e.currentTarget.currentTime / d);
          }}
          onEnded={() => {
            setPlaying(false);
            setProgressRatio(1);
            setAudioTime(0);
          }}
        />
      )}

      <div className="lesson-audio-top">
        <div className="lesson-audio-head">
          <div className="lesson-audio-badge">
            <Volume2 size={17} />
          </div>
          <div>
            <div className="lesson-audio-eyebrow">
              PODCAST PRF ·{" "}
              {hasAudioFile
                ? "ÁUDIO HD · VOZES NEURAIS"
                : podcastMode
                  ? "BATE-PAPO · 2 VOZES PT-BR"
                  : "VOZ PT-BR"}{" "}
              · ~3 MIN
            </div>
            <h2 className="lesson-audio-title">Resumo Tático: {chapterTitle}</h2>
          </div>
        </div>

        <div className="lesson-audio-actions">
          <div className="lesson-audio-speeds" role="group" aria-label="Velocidade de reprodução">
            {SPEEDS.map((option) => (
              <button
                key={option}
                type="button"
                className={speed === option ? "active" : ""}
                aria-pressed={speed === option}
                onClick={() => handleSpeedChange(option)}
              >
                {option}x
              </button>
            ))}
          </div>

          <button
            type="button"
            className="lesson-audio-icon-btn"
            onClick={handleDownload}
            title={hasAudioFile ? "Baixar áudio MP3" : "Baixar roteiro em texto (.txt)"}
            aria-label={hasAudioFile ? "Baixar áudio" : "Baixar roteiro"}
          >
            <Download size={14} />
            <span>Baixar</span>
          </button>

          <button
            type="button"
            className="lesson-audio-icon-btn"
            disabled={regenerating}
            onClick={handleRegenerateClick}
            title="Regenerar roteiro em áudio com IA"
            aria-label="Regenerar áudio"
          >
            {regenerating ? <LoaderCircle className="spinner" size={14} /> : <RefreshCw size={14} />}
            <span>{regenerating ? "Gerando..." : "Regenerar"}</span>
          </button>
        </div>
      </div>

      <div className="lesson-audio-controls">
        <button
          type="button"
          className="lesson-audio-play"
          disabled={regenerating || (!hasAudioFile && !speechSupported)}
          onClick={togglePlay}
          aria-label={playing ? "Pausar áudio" : "Reproduzir áudio"}
        >
          {playing ? <Pause size={17} /> : <Play size={17} />}
        </button>

        <button
          type="button"
          className="lesson-audio-stop"
          disabled={regenerating || (!playing && progressRatio === 0)}
          onClick={handleStop}
          aria-label="Parar áudio"
          title="Parar e voltar ao início"
        >
          <Square size={13} />
        </button>

        <div className="lesson-audio-progress-wrap">
          <input
            type="range"
            min={0}
            max={100}
            step={0.5}
            value={Math.round(progressRatio * 1000) / 10}
            onChange={(e) => handleSeek(Number(e.target.value) / 100)}
            className="lesson-audio-range"
            aria-label="Progresso do áudio"
            style={{ "--audio-progress": `${progressRatio * 100}%` } as React.CSSProperties}
          />
          <div className="lesson-audio-times">
            <span>{formatTime(elapsedSeconds)}</span>
            <span>{formatTime(effectiveTotal)}</span>
          </div>
        </div>
      </div>

      {showSpeakers && (
        <div className="lesson-audio-speakers" aria-label="Quem está falando">
          {(["prof", "aluno"] as const).map((who) => (
            <span
              key={who}
              className={`lesson-audio-speaker ${who}${activeSpeaker === who ? " active" : ""}`}
            >
              {playing && activeSpeaker === who && (
                <span className="lesson-audio-eq" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              )}
              {SPEAKER_LABEL[who]}
            </span>
          ))}
        </div>
      )}

      {!hasAudioFile && !speechSupported && (
        <p className="lesson-audio-fallback">
          Seu navegador não suporta síntese de voz (Web Speech API). Use o botão Baixar para ler o
          roteiro.
        </p>
      )}
    </section>
  );
}
