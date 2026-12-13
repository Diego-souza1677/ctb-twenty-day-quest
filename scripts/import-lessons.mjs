import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { createClient } from "@supabase/supabase-js";

function loadEnvFiles() {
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

function createSupabaseFetch(supabaseKey) {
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

function sanitizeAudioScript(text) {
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

const PODCAST_TAG = /\[\s*(PROF|ALUNO)\s*\]\s*:?/gi;

/** Mirror of normalizeAudioScript in src/lib/study.ts: one "[PROF]:"/"[ALUNO]:" fala per line. */
function normalizeAudioScript(text) {
  const clean = sanitizeAudioScript(text);
  if (!/\[\s*(PROF|ALUNO)\s*\]\s*:?/i.test(clean)) return clean;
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
  return turns.map((t) => `[${t.speaker}]: ${t.text}`).join("\n");
}

function countSpokenWords(script) {
  return script.replace(PODCAST_TAG, " ").split(/\s+/).filter(Boolean).length;
}

function assembleContentMarkdown(item) {
  if (typeof item.content_markdown === "string" && item.content_markdown.trim().length > 0) {
    return item.content_markdown.trim();
  }

  const sections = [];
  const headerTitle = item.title
    ? `# ${item.roman_numeral ? `Capítulo ${item.roman_numeral} — ` : ""}${item.title}`
    : `# Dia ${item.day_number}`;
  sections.push(headerTitle);

  if (item.alerta_banca) {
    sections.push(`## Raio-X Estratégico e Alerta da Banca (Cebraspe/CESPE)\n\n${item.alerta_banca}`);
  }
  if (item.base_legal_destacada) {
    sections.push(`## Base Legal Destacada (CTB + Resoluções CONTRAN)\n\n${item.base_legal_destacada}`);
  }
  if (item.explicacao_esquematizada) {
    sections.push(`## Explicação Esquematizada\n\n${item.explicacao_esquematizada}`);
  }
  if (item.cena_operacional) {
    sections.push(`## Exemplo Prático — Cena Operacional PRF\n\n${item.cena_operacional}`);
  }
  if (item.radar_pegadinhas) {
    const traps = Array.isArray(item.radar_pegadinhas)
      ? item.radar_pegadinhas.map((t, i) => `${i + 1}. ${t}`).join("\n\n")
      : item.radar_pegadinhas;
    sections.push(`## Atenção CESPE — Radar de Pegadinhas\n\n${traps}`);
  }
  if (item.sintese_relampago) {
    const summary = Array.isArray(item.sintese_relampago)
      ? item.sintese_relampago.map((s) => `- ${s}`).join("\n")
      : item.sintese_relampago;
    sections.push(`## Síntese Relâmpago\n\n${summary}`);
  }

  if (Array.isArray(item.mindmaps) && item.mindmaps.length > 0) {
    const serializedMaps = item.mindmaps
      .map((map) => `:::mindmap\n${JSON.stringify(map)}\n:::`)
      .join("\n\n");
    sections.push(serializedMaps);
  }

  return sections.join("\n\n").trim();
}

const VALID_MAP_COLORS = new Set(["navy", "gold", "emerald", "crimson", "sky"]);

function validateVisualStructures(item, contentMarkdown) {
  if (!Array.isArray(item.diagrams) || item.diagrams.length === 0) {
    throw new Error(
      `Aula do dia ${item.day_number ?? "?"} precisa ter pelo menos 1 fluxograma em "diagrams".`,
    );
  }
  for (const [idx, diag] of item.diagrams.entries()) {
    if (!diag?.title || !Array.isArray(diag.nodes) || diag.nodes.length < 2) {
      throw new Error(
        `Aula do dia ${item.day_number ?? "?"}: diagrams[${idx}] precisa de "title" e pelo menos 2 "nodes".`,
      );
    }
  }

  const hasEmbeddedMindmap = /^[ \t]*:::mindmap\b/m.test(contentMarkdown);
  const mindmaps = Array.isArray(item.mindmaps) ? item.mindmaps : [];

  if (!hasEmbeddedMindmap && mindmaps.length === 0) {
    throw new Error(
      `Aula do dia ${item.day_number ?? "?"} precisa de pelo menos 1 mapa mental em "mindmaps" (ou bloco :::mindmap em content_markdown).`,
    );
  }

  for (const [idx, map] of mindmaps.entries()) {
    if (!map?.title || !map?.central_node?.label || !map?.central_node?.subtitle) {
      throw new Error(
        `Aula do dia ${item.day_number ?? "?"}: mindmaps[${idx}] precisa de "title" e "central_node" completo.`,
      );
    }
    if (!Array.isArray(map.branches) || map.branches.length === 0) {
      throw new Error(
        `Aula do dia ${item.day_number ?? "?"}: mindmaps[${idx}] precisa de pelo menos 1 ramo em "branches".`,
      );
    }
    for (const [bIdx, branch] of map.branches.entries()) {
      if (!VALID_MAP_COLORS.has(branch.color)) {
        throw new Error(
          `Aula do dia ${item.day_number ?? "?"}: mindmaps[${idx}].branches[${bIdx}].color inválido ("${branch.color}").`,
        );
      }
      if (!Array.isArray(branch.leaves) || branch.leaves.length < 2) {
        throw new Error(
          `Aula do dia ${item.day_number ?? "?"}: mindmaps[${idx}].branches[${bIdx}] precisa de pelo menos 2 "leaves".`,
        );
      }
    }
  }
}

async function createSupabaseClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publishableKey =
    process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!url) {
    throw new Error("Variável SUPABASE_URL (ou VITE_SUPABASE_URL) não encontrada no .env.");
  }

  if (serviceRoleKey) {
    return {
      mode: "service_role",
      client: createClient(url, serviceRoleKey, {
        global: { fetch: createSupabaseFetch(serviceRoleKey) },
        auth: { persistSession: false, autoRefreshToken: false },
      }),
      authUserId: process.env.SUPABASE_USER_ID || null,
    };
  }

  if (!publishableKey) {
    throw new Error(
      "Nenhuma chave Supabase encontrada. Defina SUPABASE_SERVICE_ROLE_KEY (recomendado) ou SUPABASE_PUBLISHABLE_KEY no .env.",
    );
  }

  const email = process.env.SUPABASE_USER_EMAIL;
  const password = process.env.SUPABASE_USER_PASSWORD;
  if (!email || !password) {
    throw new Error(
      "Para gravar em public.lessons com RLS ativo sem SUPABASE_SERVICE_ROLE_KEY, defina SUPABASE_SERVICE_ROLE_KEY ou SUPABASE_USER_EMAIL + SUPABASE_USER_PASSWORD no .env.",
    );
  }

  const client = createClient(url, publishableKey, {
    global: { fetch: createSupabaseFetch(publishableKey) },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (authError || !authData.user) {
    throw new Error(`Falha ao autenticar usuário no Supabase: ${authError?.message ?? "desconhecido"}`);
  }

  return {
    mode: "user_auth",
    client,
    authUserId: authData.user.id,
  };
}

async function resolveTargetUserId(client, authUserId, item) {
  if (item.user_id) return item.user_id;
  if (authUserId) return authUserId;

  const { data: chapterRow, error } = await client
    .from("ctb_chapters")
    .select("user_id")
    .not("user_id", "is", null)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Erro ao buscar user_id em ctb_chapters: ${error.message}`);
  }
  if (chapterRow?.user_id) return chapterRow.user_id;

  const { data: lessonRow } = await client
    .from("lessons")
    .select("user_id")
    .limit(1)
    .maybeSingle();

  if (lessonRow?.user_id) return lessonRow.user_id;

  throw new Error(
    "Não foi possível determinar o user_id. Informe SUPABASE_USER_ID no .env ou user_id em scripts/lessons-batch.json.",
  );
}

async function resolveChapterId(client, userId, item) {
  if (item.chapter_id) return item.chapter_id;
  if (!Number.isInteger(item.day_number)) {
    throw new Error("Cada aula precisa ter chapter_id ou day_number (1 a 20).");
  }

  const { data: existingChapter, error: findError } = await client
    .from("ctb_chapters")
    .select("id, status")
    .eq("user_id", userId)
    .eq("day_number", item.day_number)
    .maybeSingle();

  if (findError) {
    throw new Error(`Erro ao consultar ctb_chapters (dia ${item.day_number}): ${findError.message}`);
  }
  if (existingChapter) return existingChapter.id;

  const { data: catalogChapter } = await client
    .from("ctb_chapters")
    .select("*")
    .is("user_id", null)
    .eq("day_number", item.day_number)
    .maybeSingle();

  const chapterInsert = {
    user_id: userId,
    day_number: item.day_number,
    roman_numeral: item.roman_numeral ?? catalogChapter?.roman_numeral ?? String(item.day_number),
    title: item.title ?? catalogChapter?.title ?? `Capítulo ${item.day_number}`,
    article_range: item.article_range ?? catalogChapter?.article_range ?? "",
    raw_markdown_text: item.raw_markdown_text ?? catalogChapter?.raw_markdown_text ?? "",
    status: "in_progress",
  };

  const { data: createdChapter, error: createError } = await client
    .from("ctb_chapters")
    .upsert(chapterInsert, { onConflict: "user_id,day_number" })
    .select("id")
    .single();

  if (createError || !createdChapter) {
    throw new Error(
      `Erro ao criar capítulo do dia ${item.day_number} em ctb_chapters: ${createError?.message ?? "desconhecido"}`,
    );
  }

  return createdChapter.id;
}

async function main() {
  loadEnvFiles();

  const batchArg = process.argv[2] || "scripts/lessons-batch.json";
  const batchPath = path.resolve(process.cwd(), batchArg);

  if (!fs.existsSync(batchPath)) {
    throw new Error(`Arquivo de lote não encontrado: ${batchPath}`);
  }

  const parsed = JSON.parse(fs.readFileSync(batchPath, "utf8"));
  const lessons = Array.isArray(parsed) ? parsed : parsed.lessons;

  if (!Array.isArray(lessons) || lessons.length === 0) {
    throw new Error("O arquivo JSON precisa conter um array de aulas ou { lessons: [...] }.");
  }

  const { client, authUserId, mode } = await createSupabaseClient();
  console.log(`Conectado ao Supabase (modo: ${mode}). Importando ${lessons.length} aula(s)...`);

  let successCount = 0;

  for (const item of lessons) {
    const userId = await resolveTargetUserId(client, authUserId, item);
    const chapterId = await resolveChapterId(client, userId, item);
    const contentMarkdown = assembleContentMarkdown(item);
    const roteiroAudio = normalizeAudioScript(item.roteiro_audio ?? "");

    if (!contentMarkdown) {
      throw new Error(`Aula do dia ${item.day_number ?? "?"} está sem content_markdown.`);
    }
    if (!roteiroAudio) {
      throw new Error(`Aula do dia ${item.day_number ?? "?"} está sem roteiro_audio.`);
    }
    validateVisualStructures(item, contentMarkdown);

    const { data: existingLesson, error: lookupError } = await client
      .from("lessons")
      .select("id")
      .eq("chapter_id", chapterId)
      .eq("user_id", userId)
      .maybeSingle();

    if (lookupError) {
      throw new Error(`Erro ao verificar aula existente (chapter_id=${chapterId}): ${lookupError.message}`);
    }

    const payload = {
      ...(existingLesson?.id ? { id: existingLesson.id } : item.id ? { id: item.id } : {}),
      user_id: userId,
      chapter_id: chapterId,
      content_markdown: contentMarkdown,
      diagrams: Array.isArray(item.diagrams) ? item.diagrams : [],
      completed_batches: Number.isInteger(item.completed_batches) ? item.completed_batches : 1,
      total_batches: Number.isInteger(item.total_batches) ? item.total_batches : 1,
      is_complete: typeof item.is_complete === "boolean" ? item.is_complete : true,
      generated_at: item.generated_at ?? new Date().toISOString(),
      roteiro_audio: roteiroAudio,
      audio_url: item.audio_url ?? null,
    };

    const { data: saved, error: upsertError } = await client
      .from("lessons")
      .upsert(payload, { onConflict: "id" })
      .select("id, chapter_id, is_complete, generated_at")
      .single();

    if (upsertError) {
      throw new Error(
        `Erro ao fazer upsert da aula (dia ${item.day_number ?? chapterId}): ${upsertError.message}`,
      );
    }

    await client
      .from("ctb_chapters")
      .update({ status: item.chapter_status ?? "in_progress" })
      .eq("id", chapterId)
      .eq("status", "pending");

    successCount += 1;
    console.log(
      `[OK] Dia ${item.day_number ?? "-"} (${item.title ?? chapterId}) -> lesson_id=${saved.id} | roteiro_audio=${countSpokenWords(roteiroAudio)} palavras`,
    );
  }

  console.log(`\nImportação concluída com sucesso: ${successCount}/${lessons.length} aula(s) salva(s) em public.lessons.`);
}

main().catch((err) => {
  console.error(`\n[ERRO] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
