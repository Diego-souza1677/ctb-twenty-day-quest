import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Headphones, LoaderCircle, Pause, Play, RefreshCw, Volume2 } from "lucide-react";
import { estimateAudioDurationSeconds, sanitizeAudioScript } from "@/lib/study";

const SPEEDS = [1, 1.25, 1.5, 2] as const;
type PlaybackSpeed = (typeof SPEEDS)[number];

type LessonAudioPlayerProps = {
  chapterTitle: string;
  dayNumber: number;
  roteiroAudio?: string | null;
  audioUrl?: string | null;
  onRegenerate: () => Promise<void>;
  regenerating?: boolean;
};

type ScriptChunk = {
  text: string;
  startChar: number;
  endChar: number;
};

function splitScriptIntoChunks(script: string): ScriptChunk[] {
  const sentences = script
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks: ScriptChunk[] = [];
  let buffer = "";
  let offset = 0;

  for (const sentence of sentences) {
    if (buffer && buffer.length + sentence.length + 1 > 220) {
      const startChar = offset;
      const endChar = startChar + buffer.length;
      chunks.push({ text: buffer, startChar, endChar });
      offset = endChar + 1;
      buffer = sentence;
    } else {
      buffer = buffer ? `${buffer} ${sentence}` : sentence;
    }
  }
  if (buffer) {
    chunks.push({ text: buffer, startChar: offset, endChar: offset + buffer.length });
  }
  return chunks;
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
  const chunks = useMemo(() => splitScriptIntoChunks(cleanScript), [cleanScript]);
  const totalChars = useMemo(
    () => (chunks.length ? chunks[chunks.length - 1]!.endChar : 0),
    [chunks],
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
  const [currentChunkIndex, setCurrentChunkIndex] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playingRef = useRef(false);
  const speedRef = useRef<PlaybackSpeed>(1);
  const sessionTokenRef = useRef(0);

  useEffect(() => {
    setSpeechSupported(typeof window !== "undefined" && "speechSynthesis" in window);
  }, []);

  useEffect(() => {
    speedRef.current = speed;
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  function stopSpeech() {
    sessionTokenRef.current += 1;
    playingRef.current = false;
    setPlaying(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  useEffect(() => {
    stopSpeech();
    setCurrentChunkIndex(0);
    setProgressRatio(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    return () => {
      stopSpeech();
    };
  }, [dayNumber, cleanScript, audioUrl]);

  function pickPortugueseVoice() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    return (
      voices.find((v) => v.lang.toLowerCase().startsWith("pt-br")) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("pt")) ??
      null
    );
  }

  function speakFromChunk(index: number, rate: PlaybackSpeed) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (index >= chunks.length) {
      playingRef.current = false;
      setPlaying(false);
      setCurrentChunkIndex(0);
      setProgressRatio(1);
      return;
    }

    const token = ++sessionTokenRef.current;
    window.speechSynthesis.cancel();

    const chunk = chunks[index]!;
    const utterance = new SpeechSynthesisUtterance(chunk.text);
    utterance.lang = "pt-BR";
    utterance.rate = rate;
    const voice = pickPortugueseVoice();
    if (voice) utterance.voice = voice;

    setCurrentChunkIndex(index);
    if (totalChars > 0) {
      setProgressRatio(chunk.startChar / totalChars);
    }

    utterance.onboundary = (event) => {
      if (sessionTokenRef.current !== token || totalChars <= 0) return;
      const currentChar = Math.min(totalChars, chunk.startChar + (event.charIndex ?? 0));
      setProgressRatio(currentChar / totalChars);
    };

    utterance.onend = () => {
      if (sessionTokenRef.current !== token || !playingRef.current) return;
      speakFromChunk(index + 1, speedRef.current);
    };

    utterance.onerror = () => {
      if (sessionTokenRef.current !== token) return;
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

    if (!speechSupported || !chunks.length) return;
    if (playing) {
      stopSpeech();
    } else {
      const startIndex = progressRatio >= 0.99 ? 0 : currentChunkIndex;
      speakFromChunk(startIndex, speed);
    }
  }

  function handleSpeedChange(nextSpeed: PlaybackSpeed) {
    setSpeed(nextSpeed);
    speedRef.current = nextSpeed;
    if (hasAudioFile && audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
      return;
    }
    if (playingRef.current) {
      speakFromChunk(currentChunkIndex, nextSpeed);
    }
  }

  function handleSeek(nextRatio: number) {
    const clamped = Math.max(0, Math.min(1, nextRatio));
    setProgressRatio(clamped);

    if (hasAudioFile && audioRef.current && audioDuration > 0) {
      audioRef.current.currentTime = clamped * audioDuration;
      return;
    }

    if (!chunks.length || totalChars <= 0) return;
    const targetChar = clamped * totalChars;
    const targetIndex = Math.max(
      0,
      chunks.findIndex((c) => c.endChar >= targetChar),
    );
    const resolvedIndex = targetIndex === -1 ? chunks.length - 1 : targetIndex;
    setCurrentChunkIndex(resolvedIndex);
    if (playingRef.current) {
      speakFromChunk(resolvedIndex, speedRef.current);
    }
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
    const blob = new Blob([`${chapterTitle}\n\n${cleanScript}`], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `roteiro-audio-dia-${String(dayNumber).padStart(2, "0")}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleRegenerateClick() {
    stopSpeech();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    await onRegenerate();
  }

  const totalSeconds = hasAudioFile && audioDuration > 0 ? audioDuration : estimatedDuration;
  const effectiveTotal = totalSeconds > 0 ? totalSeconds / speed : 0;
  const elapsedSeconds = effectiveTotal * progressRatio;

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
            if (d > 0) setProgressRatio(e.currentTarget.currentTime / d);
          }}
          onEnded={() => {
            setPlaying(false);
            setProgressRatio(1);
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
              PODCAST PRF · {hasAudioFile ? "ÁUDIO HD" : "VOZ PT-BR"} · ~2–3 MIN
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
            title={
              hasAudioFile ? "Baixar áudio MP3" : "Baixar roteiro em texto (.txt)"
            }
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
            {regenerating ? (
              <LoaderCircle className="spinner" size={14} />
            ) : (
              <RefreshCw size={14} />
            )}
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

      {!hasAudioFile && !speechSupported && (
        <p className="lesson-audio-fallback">
          Seu navegador não suporta síntese de voz (Web Speech API). Use o botão Baixar para ler o
          roteiro.
        </p>
      )}
    </section>
  );
}
