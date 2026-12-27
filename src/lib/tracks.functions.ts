import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { LAW_TRACKS, lawModule, type LawLesson } from "./tracks";

// Same reads and writes as contran.functions.ts, for the Direito tracks. public.track_lessons is a
// public catalog read with the publishable key; until a module is published every read returns
// empty and the page shows it in preparation.
function catalogClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("apikey", key);
        if (key.startsWith("sb_")) headers.delete("Authorization");
        return fetch(input, { ...init, headers });
      },
    },
  });
}

const trackInput = z.object({ track: z.enum(LAW_TRACKS) });
const moduleInput = trackInput.extend({ module: z.number().int().min(1).max(10) });

/** Module numbers of the track that already have a complete, published lesson. */
export const getLawTrackAvailability = createServerFn({ method: "GET" })
  .inputValidator(trackInput)
  .handler(async ({ data }) => {
    const { data: rows, error } = await catalogClient()
      .from("track_lessons")
      .select("module_number")
      .eq("track", data.track)
      .eq("is_complete", true);
    if (error || !Array.isArray(rows)) return [] as number[];
    return rows
      .map((row) => Number((row as { module_number: unknown }).module_number))
      .filter((n) => !!lawModule(data.track, n));
  });

export const getLawLesson = createServerFn({ method: "GET" })
  .inputValidator(moduleInput)
  .handler(async ({ data }) => {
    const { data: row, error } = await catalogClient()
      .from("track_lessons")
      .select(
        "id,module_number,title,resolutions,content_markdown,diagrams,roteiro_audio,audio_url,is_complete",
      )
      .eq("track", data.track)
      .eq("module_number", data.module)
      .eq("is_complete", true)
      .maybeSingle();
    if (error || !row) return null;
    return row as LawLesson;
  });

/** When the signed-in student concluded this module, or null. */
export const getLawProgress = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(moduleInput)
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase
      .from("track_progress")
      .select("completed_at")
      .eq("user_id", context.userId)
      .eq("track", data.track)
      .eq("module_number", data.module)
      .maybeSingle();
    return { completedAt: row?.completed_at ?? null };
  });

/**
 * Records the module as studied and schedules its 24 h / 7 d / 15 d reviews in the shared queue.
 * Only this verified handler writes track_progress; concluding again keeps the first date.
 */
export const completeLawModule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    moduleInput.extend({ timeZone: z.string().min(1).max(64).default("America/Sao_Paulo") }),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { data: lesson } = await admin
      .from("track_lessons")
      .select("id")
      .eq("track", data.track)
      .eq("module_number", data.module)
      .eq("is_complete", true)
      .maybeSingle();
    if (!lesson)
      return {
        error:
          "Este módulo ainda está em preparação. Tente novamente quando ele estiver disponível.",
      };
    const { error: progressError } = await admin.from("track_progress").upsert(
      {
        user_id: context.userId,
        track: data.track,
        module_number: data.module,
        time_zone: data.timeZone,
      },
      { onConflict: "user_id,track,module_number", ignoreDuplicates: true },
    );
    if (progressError) return { error: "Não foi possível salvar seu progresso." };
    const { data: progress } = await admin
      .from("track_progress")
      .select("completed_at")
      .eq("user_id", context.userId)
      .eq("track", data.track)
      .eq("module_number", data.module)
      .single();
    const { scheduleUnitReviews } = await import("./learning.server");
    const { error } = await scheduleUnitReviews(
      context.userId,
      { track: data.track, number: data.module, chapterId: null },
      new Date(progress?.completed_at ?? Date.now()),
      data.timeZone,
    );
    return { error: error ? "Não foi possível agendar suas revisões." : null };
  });
