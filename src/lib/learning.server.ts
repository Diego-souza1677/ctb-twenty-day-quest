import { scheduleReviews } from "./learning";
export async function scheduleChapterReviews(
  userId: string,
  chapter: { id: string; day_number: number },
  studiedAt: Date,
  timeZone: string,
) {
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  // The unique (student, chapter, stage) key makes repeated completions harmless.
  await admin.from("review_schedules").upsert(
    scheduleReviews(studiedAt).map((r) => ({
      ...r,
      user_id: userId,
      chapter_id: chapter.id,
      day_number: chapter.day_number,
      studied_at: studiedAt.toISOString(),
      time_zone: timeZone,
    })),
    { onConflict: "user_id,chapter_id,stage", ignoreDuplicates: true },
  );
}
