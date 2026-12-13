// Helpers shared by the offline lesson scripts (import-lessons, generate-podcast-audio).
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

/** Load .env / .env.local into process.env without overriding variables already set. */
export function loadEnvFiles() {
  const cwd = process.cwd();
  for (const filename of [".env", ".env.local"]) {
    const filePath = path.join(cwd, filename);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIndex = trimmed.indexOf("=");
      if (eqIndex <= 0) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      let value = trimmed.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  }
}

function isNewSupabaseApiKey(value) {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

/** fetch wrapper: new sb_* keys go only in the apikey header, never as a Bearer token. */
export function createSupabaseFetch(supabaseKey) {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    if (isNewSupabaseApiKey(supabaseKey) && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

/** Mirror of sanitizeAudioScript in src/lib/study.ts. */
export function sanitizeAudioScript(text) {
  return String(text ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\|[^\n]*\|/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`~>$]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^[ \t]+$\n?/gm, "")
    .replace(/\r?\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export const PODCAST_TAG = /\[\s*(PROF|ALUNO)\s*\]\s*:?/gi;

export function isPodcastScript(text) {
  return /\[\s*(PROF|ALUNO)\s*\]\s*:?/i.test(text);
}

/**
 * Mirror of parsePodcastScript in src/lib/study.ts: speaker turns in order.
 * Text before the first tag, and legacy scripts without tags, belong to PROF.
 */
export function parsePodcastTurns(text) {
  const clean = sanitizeAudioScript(text);
  const turns = [];
  let speaker = "PROF";
  let cursor = 0;
  const push = (who, raw) => {
    const body = raw.replace(/\s+/g, " ").trim();
    if (!body) return;
    const last = turns[turns.length - 1];
    if (last && last.speaker === who) last.text += ` ${body}`;
    else turns.push({ speaker: who, text: body });
  };
  for (const match of clean.matchAll(PODCAST_TAG)) {
    push(speaker, clean.slice(cursor, match.index));
    speaker = match[1].toUpperCase();
    cursor = match.index + match[0].length;
  }
  push(speaker, clean.slice(cursor));
  return turns;
}

/** Mirror of normalizeAudioScript in src/lib/study.ts: one "[PROF]:"/"[ALUNO]:" fala per line. */
export function normalizeAudioScript(text) {
  const clean = sanitizeAudioScript(text);
  if (!isPodcastScript(clean)) return clean;
  return parsePodcastTurns(clean)
    .map((t) => `[${t.speaker}]: ${t.text}`)
    .join("\n");
}

export function countSpokenWords(script) {
  return script.replace(PODCAST_TAG, " ").split(/\s+/).filter(Boolean).length;
}
