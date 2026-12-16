import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { CONTRAN_MODULES, CONTRAN_TRACK, type ContranLesson } from "./contran";

// public.track_lessons is a public catalog (no owner), read with the publishable key like the
// CTB chapter catalog. It is not in the generated types yet, so the client is untyped here.
// Until a module is published (or while the table does not exist) every read returns empty and
// the page shows the module as still in preparation.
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

/** Module numbers that already have a complete, published lesson. */
export const getContranAvailability = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await catalogClient()
    .from("track_lessons")
    .select("module_number")
    .eq("track", CONTRAN_TRACK)
    .eq("is_complete", true);
  if (error || !Array.isArray(data)) return [] as number[];
  return data
    .map((row) => Number((row as { module_number: unknown }).module_number))
    .filter((n) => CONTRAN_MODULES.some((m) => m.number === n));
});

export const getContranLesson = createServerFn({ method: "GET" })
  .inputValidator(z.object({ module: z.number().int().min(1).max(CONTRAN_MODULES.length) }))
  .handler(async ({ data }) => {
    const { data: row, error } = await catalogClient()
      .from("track_lessons")
      .select(
        "id,module_number,title,resolutions,content_markdown,diagrams,roteiro_audio,audio_url,is_complete",
      )
      .eq("track", CONTRAN_TRACK)
      .eq("module_number", data.module)
      .eq("is_complete", true)
      .maybeSingle();
    if (error || !row) return null;
    return row as ContranLesson;
  });

/**
 * The podcast of every published module, from the same track_lessons.audio_url getContranLesson
 * serves (with its ?v= cache version), for the audio-only playlist.
 */
export const getContranAudios = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await catalogClient()
    .from("track_lessons")
    .select("module_number,audio_url")
    .eq("track", CONTRAN_TRACK)
    .eq("is_complete", true);
  if (error || !Array.isArray(data)) return [] as { module: number; audioUrl: string | null }[];
  return (data as { module_number: unknown; audio_url: unknown }[]).map((row) => ({
    module: Number(row.module_number),
    audioUrl:
      typeof row.audio_url === "string" && row.audio_url.trim() ? row.audio_url.trim() : null,
  }));
});
