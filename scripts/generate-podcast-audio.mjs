// Generate the two-voice podcast MP3 of each lesson with Edge neural voices (no API key),
// publish it to the public Supabase Storage bucket "lesson-audios" and set lessons.audio_url.
//
//   node scripts/generate-podcast-audio.mjs --days 1-5           generate, upload, update audio_url
//   node scripts/generate-podcast-audio.mjs --days 1,3 --dry-run  only write MP3s to --out (default: OS temp)
//   node scripts/generate-podcast-audio.mjs --track contran --modules 1-3
//                                       CONTRAN modules: contran-N.mp3, sets track_lessons.audio_url
//   node scripts/generate-podcast-audio.mjs --track igualdade_racial --modules 1-2
//                                       Direito modules: <trilha>-N.mp3 (igualdade_racial-1.mp3)
//   node scripts/generate-podcast-audio.mjs --track adm --modules 3 --upload-saved
//                                       no synthesis: publish the MP3 and cues an earlier run saved to --out
//                                       after its upload failed
//
// Besides dia-N.mp3 (or contran-N.mp3) it uploads dia-N.cues.json ([{speaker,start,end}] in seconds). The
// player does not read it today; it is a timing map (who speaks when) kept for future use.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { createClient } from "@supabase/supabase-js";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { createSupabaseFetch, loadEnvFiles, parsePodcastTurns } from "./lib/podcast-shared.mjs";

const BUCKET = "lesson-audios";
const VOICES = { PROF: "pt-BR-AntonioNeural", ALUNO: "pt-BR-FranciscaNeural" };
const OUTPUT = OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3;
const BITRATE_BPS = 48_000; // constant bitrate of OUTPUT, used to time each fala
const PAUSE_BETWEEN_TURNS_MS = 350;
const MAX_ATTEMPTS = 10;
// Wait before retry N: RETRY_DELAY_MS * N (3 s, 6 s, ... 27 s), so a flaky TTS endpoint has time to recover.
const RETRY_DELAY_MS = 3000;
// The library's synthesisTimeoutMs does not always fire: a stream that never ends stalled a whole run.
// This guard bounds each fala; on expiry the client is dropped and the fala retried.
const FALA_TIMEOUT_MS = 90_000;
const PROGRESS_EVERY = 20;
// A finished podcast costs many minutes of synthesis: a network blip on upload must not throw it away.
// Each upload is retried; if it still fails, the MP3 and cues are saved to --out for --upload-saved.
const UPLOAD_ATTEMPTS = 5;
const UPLOAD_RETRY_DELAY_MS = 5000;

// Where each track keeps its lessons and how its MP3 files are named.
const TRACKS = {
  ctb: { prefix: "dia", unit: "Dia" },
  contran: { prefix: "contran", unit: "Módulo" },
  // Direito tracks (src/lib/tracks.ts): the file prefix is the track itself.
  ...Object.fromEntries(
    ["igualdade_racial", "adm", "const", "leg_esp", "penal", "proc_penal", "dh"].map((t) => [t, { prefix: t, unit: "Módulo" }]),
  ),
};

// The Edge endpoint rejects SSML <break>, so pauses are silent MP3 frames in the exact format
// of OUTPUT: MPEG-2 Layer III, 48 kbps, 24 kHz, mono, no CRC -> 144-byte frames of 24 ms.
const SILENT_FRAME_HEADER = Buffer.from([0xff, 0xf3, 0x64, 0xc0]);
const SILENT_FRAME_BYTES = 144;
const SILENT_FRAME_SECONDS = 576 / 24_000;

function silence(ms) {
  const frame = Buffer.alloc(SILENT_FRAME_BYTES); // zeroed side info and main data decode as silence
  SILENT_FRAME_HEADER.copy(frame);
  const count = Math.max(1, Math.round(ms / 1000 / SILENT_FRAME_SECONDS));
  return Buffer.concat(Array.from({ length: count }, () => frame));
}

/** Ensure Edge still returns the format the silent frames imitate (first frame header). */
function assertExpectedFormat(audio) {
  const start = audio.indexOf(0xff);
  const header = audio.subarray(start, start + 4);
  // Compare everything except the padding/private bits of byte 3.
  if (header[1] !== 0xf3 || (header[2] & 0xfc) !== 0x64 || (header[3] & 0xc0) !== 0xc0) {
    throw new Error(`Formato MP3 inesperado do Edge (cabeçalho ${header.toString("hex")}); ajuste SILENT_FRAME_HEADER.`);
  }
}

function parseArgs(argv) {
  const opts = { track: "ctb", days: null, dryRun: false, uploadSaved: false, out: path.join(os.tmpdir(), "prf-podcast-audio") };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--upload-saved") opts.uploadSaved = true;
    else if (arg === "--days" || arg === "--modules") opts.days = parseDays(argv[++i] ?? "");
    else if (arg === "--track") {
      opts.track = argv[++i] ?? "";
      if (!TRACKS[opts.track]) throw new Error(`--track inválido: "${opts.track}" (use ${Object.keys(TRACKS).join(", ")})`);
    }
    else if (arg === "--out") opts.out = path.resolve(argv[++i] ?? opts.out);
    else throw new Error(`Argumento desconhecido: ${arg}`);
  }
  if (opts.dryRun && opts.uploadSaved) throw new Error("Use --dry-run ou --upload-saved, não os dois.");
  return opts;
}

function parseDays(spec) {
  const days = new Set();
  for (const part of spec.split(",").map((p) => p.trim()).filter(Boolean)) {
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      for (let d = Number(range[1]); d <= Number(range[2]); d += 1) days.add(d);
    } else if (/^\d+$/.test(part)) {
      days.add(Number(part));
    } else {
      throw new Error(`--days inválido: "${spec}" (use 1-5 ou 1,2,3)`);
    }
  }
  if (!days.size) throw new Error("--days precisa de pelo menos um dia.");
  return [...days].sort((a, b) => a - b);
}

function escapeXml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** One TTS client per voice, reused across falas and recreated after a failure. */
class VoicePool {
  constructor() {
    this.clients = new Map();
  }
  async get(voice) {
    if (!this.clients.has(voice)) {
      const tts = new MsEdgeTTS({ connectionTimeoutMs: 30_000, synthesisTimeoutMs: 60_000 });
      await tts.setMetadata(voice, OUTPUT);
      this.clients.set(voice, tts);
    }
    return this.clients.get(voice);
  }
  drop(voice) {
    this.clients.get(voice)?.close();
    this.clients.delete(voice);
  }
  closeAll() {
    for (const voice of [...this.clients.keys()]) this.drop(voice);
  }
}

async function synthesize(pool, voice, text) {
  const ssml = escapeXml(text);
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const tts = await pool.get(voice);
      const { audioStream } = tts.toStream(ssml);
      const collect = (async () => {
        const chunks = [];
        for await (const chunk of audioStream) chunks.push(chunk);
        return Buffer.concat(chunks);
      })();
      let timer;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`sem resposta em ${FALA_TIMEOUT_MS / 1000} s`)), FALA_TIMEOUT_MS);
      });
      collect.catch(() => {}); // a stream torn down after the timeout must not surface as unhandled
      const audio = await Promise.race([collect, timeout]).finally(() => clearTimeout(timer));
      if (!audio.length) throw new Error("áudio vazio");
      return audio;
    } catch (error) {
      lastError = error;
      console.log(`  [tentativa ${attempt}/${MAX_ATTEMPTS}] ${voice}: ${error instanceof Error ? error.message : error}`);
      pool.drop(voice);
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * attempt));
    }
  }
  throw new Error(`Falha ao sintetizar com ${voice}: ${lastError instanceof Error ? lastError.message : lastError}`);
}

async function buildPodcast(pool, script) {
  const turns = parsePodcastTurns(script);
  if (!turns.length) throw new Error("roteiro_audio vazio.");
  const pause = silence(PAUSE_BETWEEN_TURNS_MS);
  const pauseSeconds = (pause.length * 8) / BITRATE_BPS;
  const parts = [];
  const cues = [];
  let elapsed = 0;
  for (const [index, turn] of turns.entries()) {
    const audio = await synthesize(pool, VOICES[turn.speaker] ?? VOICES.PROF, turn.text);
    if (index === 0) assertExpectedFormat(audio);
    const seconds = (audio.length * 8) / BITRATE_BPS;
    cues.push({
      speaker: turn.speaker === "ALUNO" ? "aluno" : "prof",
      start: Number(elapsed.toFixed(2)),
      end: Number((elapsed + seconds).toFixed(2)),
    });
    elapsed += seconds;
    parts.push(audio);
    if ((index + 1) % PROGRESS_EVERY === 0) console.log(`  ${index + 1}/${turns.length} falas`);
    if (index < turns.length - 1) {
      parts.push(pause);
      elapsed += pauseSeconds;
    }
  }
  // Same codec, sample rate and bitrate in every part, so MP3 frames concatenate cleanly.
  return { mp3: Buffer.concat(parts), cues, seconds: elapsed, turns: turns.length };
}

function createAdminClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env (o Storage exige a service role para criar o bucket).",
    );
  }
  return createClient(url, key, {
    global: { fetch: createSupabaseFetch(key) },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function ensurePublicBucket(client) {
  const { data, error } = await client.storage.getBucket(BUCKET);
  if (data) {
    if (!data.public) {
      const { error: updateError } = await client.storage.updateBucket(BUCKET, { public: true });
      if (updateError) throw new Error(`Erro ao tornar o bucket público: ${updateError.message}`);
    }
    return;
  }
  if (error && !/not found/i.test(error.message)) {
    throw new Error(`Erro ao consultar o bucket ${BUCKET}: ${error.message}`);
  }
  const { error: createError } = await client.storage.createBucket(BUCKET, {
    public: true,
    allowedMimeTypes: ["audio/mpeg", "application/json"],
    fileSizeLimit: "40MB", // o Dia 15 (~79 min a 48 kbps) passa de 20 MB
  });
  if (createError) throw new Error(`Erro ao criar o bucket ${BUCKET}: ${createError.message}`);
  console.log(`Bucket público "${BUCKET}" criado.`);
}

async function loadTrackLessons(client, track, modules) {
  let query = client
    .from("track_lessons")
    .select("id, module_number, title, roteiro_audio")
    .eq("track", track)
    .not("roteiro_audio", "is", null);
  if (modules) query = query.in("module_number", modules);
  const { data, error } = await query;
  if (error) throw new Error(`Erro ao ler public.track_lessons: ${error.message}`);
  const lessons = (data ?? [])
    .map((row) => ({ id: row.id, day: row.module_number, title: row.title, script: row.roteiro_audio ?? "" }))
    .filter((l) => l.script.trim())
    .sort((a, b) => a.day - b.day);
  const found = new Set(lessons.map((l) => l.day));
  const missing = (modules ?? []).filter((m) => !found.has(m));
  if (missing.length) console.log(`[AVISO] Sem módulo com roteiro_audio: ${missing.join(", ")}.`);
  return lessons;
}

async function loadLessons(client, days) {
  let query = client
    .from("lessons")
    .select("id, roteiro_audio, ctb_chapters!inner(day_number, title)")
    .not("roteiro_audio", "is", null);
  if (days) query = query.in("ctb_chapters.day_number", days);
  const { data, error } = await query;
  if (error) throw new Error(`Erro ao ler public.lessons: ${error.message}`);

  const lessons = (data ?? [])
    .map((row) => ({
      id: row.id,
      day: row.ctb_chapters.day_number,
      title: row.ctb_chapters.title,
      script: row.roteiro_audio ?? "",
    }))
    .filter((l) => l.script.trim())
    .sort((a, b) => a.day - b.day);

  const perDay = new Map();
  for (const l of lessons) perDay.set(l.day, (perDay.get(l.day) ?? 0) + 1);
  const shared = [...perDay].filter(([, n]) => n > 1).map(([d]) => d);
  if (shared.length) {
    throw new Error(`Há mais de uma aula para o(s) dia(s) ${shared.join(", ")}; os arquivos dia-N.mp3 seriam sobrescritos.`);
  }
  const missing = (days ?? []).filter((d) => !perDay.has(d));
  if (missing.length) console.log(`[AVISO] Sem aula com roteiro_audio para o(s) dia(s): ${missing.join(", ")}.`);
  return lessons;
}

async function uploadWithRetry(client, objectPath, body, contentType) {
  let lastError;
  for (let attempt = 1; attempt <= UPLOAD_ATTEMPTS; attempt += 1) {
    try {
      const { error } = await client.storage
        .from(BUCKET)
        .upload(objectPath, body, { contentType, upsert: true, cacheControl: "3600" });
      if (!error) return;
      lastError = error;
    } catch (error) {
      lastError = error;
    }
    const message = lastError instanceof Error ? lastError.message : String(lastError?.message ?? lastError);
    console.log(`  [upload ${attempt}/${UPLOAD_ATTEMPTS}] ${objectPath}: ${message}`);
    if (attempt < UPLOAD_ATTEMPTS) await new Promise((r) => setTimeout(r, UPLOAD_RETRY_DELAY_MS * attempt));
  }
  const message = lastError instanceof Error ? lastError.message : String(lastError?.message ?? lastError);
  throw new Error(`Erro no upload de ${objectPath}: ${message}`);
}

function savedFiles(out, prefix, day) {
  const mp3 = path.join(out, `${prefix}-${day}.mp3`);
  return { mp3, cues: mp3.replace(/\.mp3$/, ".cues.json") };
}

function savePodcast(out, prefix, day, podcast) {
  fs.mkdirSync(out, { recursive: true });
  const files = savedFiles(out, prefix, day);
  fs.writeFileSync(files.mp3, podcast.mp3);
  fs.writeFileSync(files.cues, JSON.stringify(podcast.cues, null, 2));
  return files.mp3;
}

async function publish(client, track, lesson, podcast) {
  const base = `${TRACKS[track].prefix}-${lesson.day}`;
  const uploads = [
    [`${base}.mp3`, podcast.mp3, "audio/mpeg"],
    [`${base}.cues.json`, Buffer.from(JSON.stringify(podcast.cues)), "application/json"],
  ];
  for (const [objectPath, body, contentType] of uploads) {
    await uploadWithRetry(client, objectPath, body, contentType);
  }
  const { data } = client.storage.from(BUCKET).getPublicUrl(`${base}.mp3`);
  // Version query defeats the CDN/browser cache when a day is regenerated.
  const audioUrl = `${data.publicUrl}?v=${Date.now()}`;
  const table = track === "ctb" ? "lessons" : "track_lessons";
  const { error } = await client.from(table).update({ audio_url: audioUrl }).eq("id", lesson.id);
  if (error) throw new Error(`Erro ao atualizar audio_url (${TRACKS[track].unit} ${lesson.day}): ${error.message}`);
  return audioUrl;
}

async function main() {
  loadEnvFiles();
  const opts = parseArgs(process.argv.slice(2));
  const client = createAdminClient();
  const { prefix, unit } = TRACKS[opts.track];
  const lessons =
    opts.track === "ctb" ? await loadLessons(client, opts.days) : await loadTrackLessons(client, opts.track, opts.days);
  if (!lessons.length) throw new Error("Nenhuma aula com roteiro_audio encontrada.");

  if (opts.dryRun) fs.mkdirSync(opts.out, { recursive: true });
  else await ensurePublicBucket(client);

  if (opts.uploadSaved) {
    for (const lesson of lessons) {
      const files = savedFiles(opts.out, prefix, lesson.day);
      if (!fs.existsSync(files.mp3) || !fs.existsSync(files.cues)) {
        throw new Error(`${unit} ${lesson.day}: não há ${files.mp3} e ${path.basename(files.cues)} salvos por uma geração anterior.`);
      }
      const podcast = { mp3: fs.readFileSync(files.mp3), cues: JSON.parse(fs.readFileSync(files.cues, "utf8")) };
      const url = await publish(client, opts.track, lesson, podcast);
      console.log(`[OK] ${unit} ${lesson.day} (${lesson.title}) | ${(podcast.mp3.length / 1024).toFixed(0)} KB, arquivo salvo -> ${url}`);
    }
    return;
  }

  const pool = new VoicePool();
  try {
    for (const lesson of lessons) {
      const podcast = await buildPodcast(pool, lesson.script);
      const summary = `${podcast.turns} falas, ${Math.round(podcast.seconds)} s, ${(podcast.mp3.length / 1024).toFixed(0)} KB`;
      if (opts.dryRun) {
        const file = savePodcast(opts.out, prefix, lesson.day, podcast);
        console.log(`[DRY] ${unit} ${lesson.day} (${lesson.title}) | ${summary} -> ${file}`);
      } else {
        let url;
        try {
          url = await publish(client, opts.track, lesson, podcast);
        } catch (error) {
          const file = savePodcast(opts.out, prefix, lesson.day, podcast);
          const message = error instanceof Error ? error.message : String(error);
          throw new Error(
            `${message}\nO MP3 já sintetizado foi salvo em ${file}. Publique-o sem sintetizar de novo com:\n` +
              `  node scripts/generate-podcast-audio.mjs --track ${opts.track} --${opts.track === "ctb" ? "days" : "modules"} ${lesson.day} --upload-saved`,
          );
        }
        console.log(`[OK] ${unit} ${lesson.day} (${lesson.title}) | ${summary} -> ${url}`);
      }
    }
  } finally {
    pool.closeAll();
  }
}

main().catch((err) => {
  console.error(`\n[ERRO] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
