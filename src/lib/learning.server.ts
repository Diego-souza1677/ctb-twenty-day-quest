import { scheduleReviews, type ReviewTrack } from "./learning";

/**
 * Schedules the 24 h / 7 d / 15 d reviews of one studied unit: a CTB chapter (with its
 * chapter_id) or a CONTRAN module (day_number holds the module number, no chapter_id).
 * The unique (student, track, unit, stage) key makes repeated completions harmless.
 */
export async function scheduleUnitReviews(
  userId: string,
  unit: { track: ReviewTrack; number: number; chapterId: string | null },
  studiedAt: Date,
  timeZone: string,
) {
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const { error } = await admin.from("review_schedules").upsert(
    scheduleReviews(studiedAt).map((r) => ({
      ...r,
      user_id: userId,
      track: unit.track,
      chapter_id: unit.track === "ctb" ? unit.chapterId : null,
      day_number: unit.number,
      studied_at: studiedAt.toISOString(),
      time_zone: timeZone,
    })),
    { onConflict: "user_id,track,day_number,stage", ignoreDuplicates: true },
  );
  return { error };
}

export async function scheduleChapterReviews(
  userId: string,
  chapter: { id: string; day_number: number },
  studiedAt: Date,
  timeZone: string,
) {
  return scheduleUnitReviews(
    userId,
    { track: "ctb", number: chapter.day_number, chapterId: chapter.id },
    studiedAt,
    timeZone,
  );
}
