import { useCallback, useEffect, useMemo, useState } from "react";
import { AudioLines, Check, Clock3, Headphones, Play, SkipBack, SkipForward } from "lucide-react";
import { LessonAudioPlayer } from "./lesson-audio-player";

export type AudioTrack = {
  /** Day (CTB) or module (CONTRAN) number: also names the downloaded file. */
  number: number;
  /** Full row label, e.g. "Dia 01 · Capítulo I — Disposições preliminares (Arts. 1º a 4º)". */
  label: string;
  /** Title shown in the player ("Resumo em Áudio: …"). */
  title: string;
  /** Extra line under the label (CONTRAN: the resolutions). */
  detail?: string;
  audioUrl: string | null;
};

function formatDuration(seconds: number | undefined) {
  if (!seconds || !Number.isFinite(seconds)) return null;
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

/** "Ouvida" marks live in this browser: there is no listening-progress table yet. */
function useHeard(storageKey: string) {
  const [heard, setHeard] = useState<Set<number>>(new Set());
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]");
      setHeard(new Set(Array.isArray(saved) ? saved.filter(Number.isInteger) : []));
    } catch {
      setHeard(new Set());
    }
  }, [storageKey]);
  const markHeard = useCallback(
    (number: number) =>
      setHeard((prev) => {
        if (prev.has(number)) return prev;
        const next = new Set(prev).add(number);
        try {
          window.localStorage.setItem(storageKey, JSON.stringify([...next]));
        } catch {
          // Storage full or blocked: the mark still shows for this visit.
        }
        return next;
      }),
    [storageKey],
  );
  return { heard, markHeard };
}

/** Reads each MP3's length from its metadata only (preload="metadata"), not the whole file. */
function useDurations(tracks: AudioTrack[]) {
  const [durations, setDurations] = useState<Record<number, number>>({});
  const urls = tracks.map((t) => `${t.number}|${t.audioUrl ?? ""}`).join(",");
  useEffect(() => {
    const probes = tracks
      .filter((t) => t.audioUrl)
      .map((t) => {
        const audio = new Audio();
        audio.preload = "metadata";
        audio.onloadedmetadata = () => {
          const d = audio.duration;
          if (d > 0 && Number.isFinite(d)) setDurations((prev) => ({ ...prev, [t.number]: d }));
        };
        audio.src = t.audioUrl!;
        return audio;
      });
    return () => {
      for (const audio of probes) {
        audio.onloadedmetadata = null;
        audio.removeAttribute("src");
        audio.load();
      }
    };
    // Re-probe only when the list of URLs changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urls]);
  const setDuration = useCallback(
    (number: number, seconds: number) =>
      setDurations((prev) => (prev[number] === seconds ? prev : { ...prev, [number]: seconds })),
    [],
  );
  return { durations, setDuration };
}

export function AudioPlaylist({
  tracks,
  storageKey,
  fileLabel,
  listLabel,
}: {
  tracks: AudioTrack[];
  storageKey: string;
  fileLabel: "dia" | "modulo";
  listLabel: string;
}) {
  const { heard, markHeard } = useHeard(storageKey);
  const { durations, setDuration } = useDurations(tracks);
  const [current, setCurrent] = useState<number | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const [playing, setPlaying] = useState(false);

  const playable = useMemo(() => tracks.filter((t) => t.audioUrl), [tracks]);
  const currentIndex = playable.findIndex((t) => t.number === current);
  const track = currentIndex >= 0 ? playable[currentIndex]! : null;
  const previous = currentIndex > 0 ? playable[currentIndex - 1] : undefined;
  const next = currentIndex >= 0 ? playable[currentIndex + 1] : playable[0];

  function select(number: number) {
    setAutoPlay(true);
    setCurrent(number);
  }

  function handleEnded() {
    if (!track) return;
    markHeard(track.number);
    const following = playable[currentIndex + 1];
    if (following) select(following.number);
    else setPlaying(false);
  }

  const heardCount = tracks.filter((t) => heard.has(t.number)).length;

  return (
    <div className="audio-playlist">
      <div className="audio-playlist-summary">
        <span>
          {playable.length} de {tracks.length} áudios disponíveis
        </span>
        <span>
          {heardCount} {heardCount === 1 ? "ouvida" : "ouvidas"}
        </span>
      </div>
      <ol className="audio-track-list" aria-label={listLabel}>
        {tracks.map((t) => {
          const available = Boolean(t.audioUrl);
          const isCurrent = t.number === current;
          const isHeard = heard.has(t.number);
          const duration = formatDuration(durations[t.number]);
          return (
            <li key={t.number}>
              <button
                type="button"
                className={`audio-track${isCurrent ? " current" : ""}${isHeard ? " heard" : ""}`}
                disabled={!available}
                aria-current={isCurrent ? "true" : undefined}
                onClick={() => select(t.number)}
              >
                <span className="audio-track-icon" aria-hidden="true">
                  {isCurrent && playing ? (
                    <AudioLines size={16} />
                  ) : !available ? (
                    <Clock3 size={15} />
                  ) : isHeard ? (
                    <Check size={15} />
                  ) : (
                    <Play size={15} />
                  )}
                </span>
                <span className="audio-track-text">
                  <strong>{t.label}</strong>
                  {t.detail && <small>{t.detail}</small>}
                </span>
                <span className="audio-track-meta">
                  {available ? (
                    <>
                      {isCurrent && playing && <span className="status started">Tocando</span>}
                      {isHeard && <span className="status done">Ouvida</span>}
                      <span className="audio-track-duration">{duration ?? "--:--"}</span>
                    </>
                  ) : (
                    <span className="status">Áudio em produção</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="audio-dock" role="region" aria-label="Player">
        {track ? (
          <>
            <div className="audio-dock-nav">
              <button
                type="button"
                className="lesson-audio-icon-btn"
                disabled={!previous}
                onClick={() => previous && select(previous.number)}
                aria-label="Faixa anterior"
                title="Faixa anterior"
              >
                <SkipBack size={14} />
              </button>
              <button
                type="button"
                className="lesson-audio-icon-btn"
                disabled={!next}
                onClick={() => next && select(next.number)}
                aria-label="Próxima faixa"
                title="Próxima faixa"
              >
                <SkipForward size={14} />
              </button>
            </div>
            <LessonAudioPlayer
              key={`${track.number}|${track.audioUrl}`}
              className="audio-dock-player"
              chapterTitle={track.title}
              dayNumber={track.number}
              fileLabel={fileLabel}
              audioUrl={track.audioUrl}
              autoPlay={autoPlay}
              onEnded={handleEnded}
              onDuration={(d) => setDuration(track.number, d)}
              onPlayingChange={setPlaying}
            />
          </>
        ) : (
          <div className="audio-dock-idle">
            <Headphones size={17} />
            <span>
              {playable.length
                ? "Escolha uma faixa para começar. Ao terminar, a próxima toca sozinha."
                : "Os áudios estão em produção."}
            </span>
            {next && (
              <button type="button" className="button primary" onClick={() => select(next.number)}>
                <Play size={14} />
                Ouvir desde o início
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
