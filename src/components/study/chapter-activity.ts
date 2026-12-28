import { useCallback, useEffect, useRef, type RefObject } from "react";
import { useServerFn } from "@tanstack/react-start";
import { startChapter } from "@/lib/study.functions";
import { useStudy } from "./study-provider";

/** Seconds of audio, and share of the handout, that count as real study. */
export const AUDIO_SECONDS_TO_START = 60;
export const READING_SHARE_TO_START = 0.25;
type Activity = "audio" | "answer" | "reading";

/**
 * Marks a CTB chapter "Em estudo" after real activity. The server changes only "A estudar"
 * chapters, so calling it again (or on a completed chapter) is harmless; it is sent once per
 * chapter and page visit.
 */
export function useChapterActivity(day: number) {
  const { session, study, refresh } = useStudy();
  const start = useServerFn(startChapter);
  const sent = useRef<number | null>(null);
  const status = study?.chapters.find((c) => c.day_number === day)?.status;
  return useCallback(
    (activity: Activity) => {
      if (!session || sent.current === day || (status && status !== "pending")) return;
      sent.current = day;
      void start({ data: { day, activity } })
        .then((r) => {
          if (r.changed) refresh();
        })
        .catch(() => {
          sent.current = null;
        });
    },
    [day, session, status, start, refresh],
  );
}

/** Counts playing time and reports once the student has listened for a minute. */
export function useListeningTime(playing: boolean, onMinute: () => void) {
  const seconds = useRef(0);
  const callback = useRef(onMinute);
  callback.current = onMinute;
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      seconds.current += 1;
      if (seconds.current === AUDIO_SECONDS_TO_START) callback.current();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing]);
}

/** Reports once the student has scrolled through a quarter of the element. */
export function useReadingProgress(target: RefObject<HTMLElement | null>, onRead: () => void) {
  const callback = useRef(onRead);
  callback.current = onRead;
  useEffect(() => {
    let done = false;
    const check = () => {
      const el = target.current;
      if (done || !el) return;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) return;
      const read = (window.innerHeight - rect.top) / rect.height;
      if (read >= READING_SHARE_TO_START) {
        done = true;
        callback.current();
      }
    };
    // Only a scroll by the student counts; the share already on screen at load does not.
    document.addEventListener("scroll", check, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", check, { capture: true });
  }, [target]);
}
