import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { createClient } from "@supabase/supabase-js";
import {
  countSpokenWords,
  createSupabaseFetch,
  loadEnvFiles,
  normalizeAudioScript,
} from "./lib/podcast-shared.mjs";
import { articleCoverageProblems } from "./lib/article-coverage.mjs";

// Direito tracks of Bloco III; keep in sync with LAW_TRACKS in src/lib/tracks.ts.
const LAW_TRACKS = new Set(["igualdade_racial", "adm", "const", "leg_esp", "penal", "proc_penal", "dh"]);
const TRACKS = new Set(["ctb", "contran", ...LAW_TRACKS]);
// Every track but the CTB keeps its lessons as numbered modules in public.track_lessons.
const isModuleTrack = (track) => track !== "ctb";
// Law text of the Direito tracks comes only from these local copies of ctresb/leis.
const LAW_SOURCE_DIR = "referencia-ctresb/";

// Spoken words of roteiro_audio (without the [PROF]:/[ALUNO]: tags). Every lesson, CTB or CONTRAN,
// is a full dialogued class of about 25 to 30 minutes that explains each article in force by
// itself; short chapters sit near the floor, long ones near the ceiling.
const PODCAST_WORDS = {
  ctb: { min: 3800, max: 4800 },
  contran: { min: 3800, max: 4800 },
  law: { min: 3800, max: 4800 },
};
// Day 15 (arts. 161 to 255) has 103 articles: 4,800 words cannot give each one its own rule,
// details, PRF example and trap, so that lesson alone runs longer (about 85 to 90 minutes).
const PODCAST_WORDS_BY_DAY = { 15: { min: 3800, max: 12000 } };
// Module tracks with the same problem, keyed "<track>:<module>": adm Module 2 (Lei 8.112/1990,
// Arts. 1º to 115) has 123 articles, so its class runs about 60 minutes.
const PODCAST_WORDS_BY_MODULE = { "adm:2": { min: 3800, max: 9000 } };
const MAX_MODULES = 10;

// Minimum density of content_markdown (words outside the :::mindmap blocks). The CTB floor sits
// below the thinnest CTB lesson already published; CONTRAN modules cover whole resolutions and
// their annexes, so they need a deeper text, a longer explanation and at least one table.
const DENSITY = {
  ctb: { contentWords: 800, explanationWords: 250, tables: 0 },
  contran: { contentWords: 3000, explanationWords: 1500, tables: 2 },
  // Direito modules study whole laws article by article, as deep as a CONTRAN module.
  law: { contentWords: 3000, explanationWords: 1500, tables: 2 },
};
const ruleKey = (track) => (LAW_TRACKS.has(track) ? "law" : track);

// Vague phrases that hide what a resolution actually lists. CONTRAN lessons must enumerate.
const VAGUE_PHRASES = [
  /dentre outr[ao]s/i,
  /entre outr[ao]s/i,
  /conforme crit[ée]rios da norma/i,
  /nos termos da (norma|resolu[çc][ãa]o)(?! \d)/i,
  /\betc\.?(?=[\s,;)]|$)/i,
  /e assim por diante/i,
  /demais casos previstos/i,
];

/** "1-5" or "1,3,7" -> Set of integers, the same syntax as generate-podcast-audio.mjs --days. */
function parseUnits(spec) {
  const units = new Set();
  for (const part of spec.split(",").map((p) => p.trim()).filter(Boolean)) {
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      for (let n = Number(range[1]); n <= Number(range[2]); n += 1) units.add(n);
    } else if (/^\d+$/.test(part)) {
      units.add(Number(part));
    } else {
      throw new Error(`--days/--modules inválido: "${spec}" (use 1-5 ou 1,2,3).`);
    }
  }
  if (!units.size) throw new Error("--days/--modules precisa de pelo menos um número (ex.: --days 1-5).");
  return units;
}

function lessonLabel(item) {
  if (isModuleTrack(item.track)) return `do módulo ${item.module_number ?? "?"}`;
  return `do dia ${item.day_number ?? "?"}`;
}

function shortLabel(item) {
  return isModuleTrack(item.track) ? `Módulo ${item.module_number ?? "-"}` : `Dia ${item.day_number ?? "-"}`;
}

function countWords(text) {
  return String(text ?? "").split(/\s+/).filter(Boolean).length;
}

function validateDensity(item, contentMarkdown) {
  const rules = DENSITY[ruleKey(item.track)];
  const prose = contentMarkdown.replace(/:::mindmap[\s\S]*?:::/g, " ");
  const words = countWords(prose);
  if (words < rules.contentWords) {
    throw new Error(`Aula ${lessonLabel(item)} está rasa: content_markdown tem ${words} palavras (mínimo ${rules.contentWords}).`);
  }
  const explanation = item.explicacao_esquematizada ?? prose;
  const explanationWords = countWords(explanation);
  if (explanationWords < rules.explanationWords) {
    throw new Error(`Aula ${lessonLabel(item)}: explicacao_esquematizada tem ${explanationWords} palavras (mínimo ${rules.explanationWords}).`);
  }
  const tables = (prose.match(/^\|[ :|-]*-[ :|-]*\|\s*$/gm) ?? []).length;
  if (tables < rules.tables) {
    throw new Error(`Aula ${lessonLabel(item)}: precisa de pelo menos ${rules.tables} tabela(s) comparativa(s) em Markdown (tem ${tables}).`);
  }
  if (isModuleTrack(item.track)) {
    for (const pattern of VAGUE_PHRASES) {
      const hit = prose.match(pattern);
      if (hit) {
        throw new Error(`Aula ${lessonLabel(item)}: expressão vaga "${hit[0]}". Enumere todos os casos previstos na resolução.`);
      }
    }
  }
  return { words, explanationWords, tables };
}

function assembleContentMarkdown(item) {
  if (typeof item.content_markdown === "string" && item.content_markdown.trim().length > 0) {
    return item.content_markdown.trim();
  }

  const sections = [];
  const headerTitle =
    isModuleTrack(item.track)
      ? `# Módulo ${String(item.module_number).padStart(2, "0")} — ${item.title ?? "Resoluções CONTRAN"}`
      : item.title
        ? `# ${item.roman_numeral ? `Capítulo ${item.roman_numeral} — ` : ""}${item.title}`
        : `# Dia ${item.day_number}`;
  sections.push(headerTitle);

  if (item.alerta_banca) {
    sections.push(`## Raio-X Estratégico e Alerta da Banca (Cebraspe/CESPE)\n\n${item.alerta_banca}`);
  }
  if (item.base_legal_destacada) {
    const baseHeading = LAW_TRACKS.has(item.track)
      ? "Base Legal Destacada (Lei Seca)"
      : item.track === "contran"
        ? "Base Legal Destacada (Resoluções CONTRAN + CTB)"
        : "Base Legal Destacada (CTB + Resoluções CONTRAN)";
    sections.push(`## ${baseHeading}\n\n${item.base_legal_destacada}`);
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
      `Aula ${lessonLabel(item)} precisa ter pelo menos 1 fluxograma em "diagrams".`,
    );
  }
  for (const [idx, diag] of item.diagrams.entries()) {
    if (!diag?.title || !Array.isArray(diag.nodes) || diag.nodes.length < 2) {
      throw new Error(
        `Aula ${lessonLabel(item)}: diagrams[${idx}] precisa de "title" e pelo menos 2 "nodes".`,
      );
    }
  }

  const hasEmbeddedMindmap = /^[ \t]*:::mindmap\b/m.test(contentMarkdown);
  const mindmaps = Array.isArray(item.mindmaps) ? item.mindmaps : [];

  if (!hasEmbeddedMindmap && mindmaps.length === 0) {
    throw new Error(
      `Aula ${lessonLabel(item)} precisa de pelo menos 1 mapa mental em "mindmaps" (ou bloco :::mindmap em content_markdown).`,
    );
  }

  for (const [idx, map] of mindmaps.entries()) {
    if (!map?.title || !map?.central_node?.label || !map?.central_node?.subtitle) {
      throw new Error(
        `Aula ${lessonLabel(item)}: mindmaps[${idx}] precisa de "title" e "central_node" completo.`,
      );
    }
    if (!Array.isArray(map.branches) || map.branches.length === 0) {
      throw new Error(
        `Aula ${lessonLabel(item)}: mindmaps[${idx}] precisa de pelo menos 1 ramo em "branches".`,
      );
    }
    for (const [bIdx, branch] of map.branches.entries()) {
      if (!VALID_MAP_COLORS.has(branch.color)) {
        throw new Error(
          `Aula ${lessonLabel(item)}: mindmaps[${idx}].branches[${bIdx}].color inválido ("${branch.color}").`,
        );
      }
      if (!Array.isArray(branch.leaves) || branch.leaves.length < 2) {
        throw new Error(
          `Aula ${lessonLabel(item)}: mindmaps[${idx}].branches[${bIdx}] precisa de pelo menos 2 "leaves".`,
        );
      }
    }
    // The app silently drops maps that fail src/lib/mindmap.ts, so mirror its limits here.
    const problems = mindmapSchemaProblems(map);
    if (problems.length) {
      throw new Error(
        `Aula ${lessonLabel(item)}: mindmaps[${idx}] seria descartado pelo app: ${problems.join("; ")}.`,
      );
    }
  }
}

/** Mirror of mindmapSchema (legacy maps) in src/lib/mindmap.ts. Keep both in sync. */
function mindmapSchemaProblems(map) {
  const problems = [];
  const fits = (value, maxWords, maxChars = maxWords * 12) => {
    const s = String(value ?? "").trim();
    return s.length >= 1 && s.length <= maxChars && s.split(/\s+/).length <= maxWords;
  };
  const title = String(map.title ?? "").trim();
  if (title.length < 3 || title.length > 120) problems.push("title deve ter 3 a 120 caracteres");
  if (map.article_ids !== undefined) {
    if (!Array.isArray(map.article_ids) || map.article_ids.length < 1 || map.article_ids.length > 5)
      problems.push("article_ids deve ter de 1 a 5 itens (divida em mais mapas)");
    else if (map.article_ids.some((id) => !/^\d+(?:-[A-Z]+)?$/.test(String(id))))
      problems.push('article_ids só aceita "29" ou "25-A" (sem º, "Art." ou espaços)');
  }
  if (!fits(map.central_node?.label, 12, 100)) problems.push("central_node.label: até 12 palavras/100 caracteres");
  if (!fits(map.central_node?.subtitle, 24, 180)) problems.push("central_node.subtitle: até 24 palavras/180 caracteres");
  if (String(map.central_node?.icon_name ?? "").length > 40) problems.push("central_node.icon_name: até 40 caracteres");
  if (map.branches.length > 24) problems.push("no máximo 24 branches");
  for (const [bIdx, b] of map.branches.entries()) {
    const at = `branches[${bIdx}]`;
    if (String(b.icon ?? "").length > 40) problems.push(`${at}.icon: até 40 caracteres`);
    if (!fits(b.title, 12, 100)) problems.push(`${at}.title: até 12 palavras/100 caracteres`);
    if (!fits(b.mnemonic_hook, 35, 250)) problems.push(`${at}.mnemonic_hook: até 35 palavras/250 caracteres`);
    if (b.leaves.length > 12) problems.push(`${at}.leaves: no máximo 12`);
    if (b.leaves.some((leaf) => !String(leaf ?? "").trim() || String(leaf).trim().length > 650))
      problems.push(`${at}.leaves: cada folha com 1 a 650 caracteres`);
  }
  return problems;
}

/**
 * Zero omission: every article (and annex) listed in required_articles must be explained by
 * itself in the text and in the audio. See scripts/lib/article-coverage.mjs for the formats.
 */
function validateArticleCoverage(item, contentMarkdown, roteiroAudio) {
  // Mandatory on every track: the list names each article and annex of the norm studied.
  if (!Array.isArray(item.required_articles) || item.required_articles.length === 0) {
    throw new Error(`Aula ${lessonLabel(item)}: required_articles é obrigatório e lista todos os artigos (e anexos) da norma estudada, como ["1", "2", "165-A", "Anexo I"].`);
  }
  const { invalid, missingText, missingAudio } = articleCoverageProblems(
    item.required_articles,
    contentMarkdown,
    roteiroAudio,
  );
  if (invalid.length) {
    throw new Error(`Aula ${lessonLabel(item)}: required_articles inválido (${invalid.join(", ")}). Use "5", "165-A", "Anexo II" ou, com várias resoluções, "945:5".`);
  }
  const problems = [];
  if (missingText.length) problems.push(`fora do texto: ${missingText.join(", ")}`);
  if (missingAudio.length) problems.push(`fora do áudio: ${missingAudio.join(", ")}`);
  if (problems.length) {
    throw new Error(`Aula ${lessonLabel(item)}: artigos sem explicação própria (${problems.join(" | ")}).`);
  }
}

function validatePodcastScript(item, roteiroAudio, { keepAudio = false } = {}) {
  const lines = roteiroAudio.split("\n");
  const untagged = lines.find((line) => !/^\[(PROF|ALUNO)\]: \S/.test(line));
  if (untagged) {
    throw new Error(`Aula ${lessonLabel(item)}: toda fala de roteiro_audio deve começar com [PROF]: ou [ALUNO]: ("${untagged.slice(0, 60)}...").`);
  }
  if (!lines.some((l) => l.startsWith("[ALUNO]:"))) {
    throw new Error(`Aula ${lessonLabel(item)}: roteiro_audio precisa de falas do [ALUNO].`);
  }
  // --keep-audio republishes text only: the published roteiro (and its MP3) stays as is, so its length rule is not reapplied.
  if (keepAudio) return;
  const words = countSpokenWords(roteiroAudio);
  const { min, max } =
    (item.track === "ctb" && PODCAST_WORDS_BY_DAY[item.day_number]) ||
    (isModuleTrack(item.track) && PODCAST_WORDS_BY_MODULE[`${item.track}:${item.module_number}`]) ||
    PODCAST_WORDS[ruleKey(item.track)];
  if (words < min || words > max) {
    throw new Error(`Aula ${lessonLabel(item)}: roteiro_audio tem ${words} palavras (esperado ${min} a ${max}).`);
  }
}

/** A Direito module names the referencia-ctresb/ files its law text comes from; each must exist. */
function validateLawSources(item) {
  const sources = item.sources;
  if (!Array.isArray(sources) || sources.length === 0) {
    throw new Error(`Aula ${lessonLabel(item)}: "sources" é obrigatório e lista os arquivos de ${LAW_SOURCE_DIR} de onde a lei foi lida.`);
  }
  for (const source of sources) {
    const rel = String(source ?? "");
    if (!rel.startsWith(LAW_SOURCE_DIR) || rel.includes("..") || !fs.existsSync(path.resolve(process.cwd(), rel))) {
      throw new Error(`Aula ${lessonLabel(item)}: fonte "${rel}" não está em ${LAW_SOURCE_DIR}.`);
    }
  }
}

/** Validate one lesson without touching Supabase; returns the values to persist. */
function prepareLesson(item, { keepAudio = false } = {}) {
  const contentMarkdown = assembleContentMarkdown(item);
  const roteiroAudio = normalizeAudioScript(item.roteiro_audio ?? "");
  if (isModuleTrack(item.track)) {
    if (!Number.isInteger(item.module_number) || item.module_number < 1 || item.module_number > MAX_MODULES) {
      throw new Error(`Cada módulo precisa de module_number inteiro de 1 a ${MAX_MODULES}.`);
    }
    if (!String(item.title ?? "").trim() || !String(item.resolutions ?? "").trim()) {
      throw new Error(`Aula ${lessonLabel(item)} precisa de "title" e "resolutions" (as normas estudadas).`);
    }
    if (LAW_TRACKS.has(item.track)) validateLawSources(item);
  } else if (!Number.isInteger(item.day_number) && !item.chapter_id) {
    throw new Error("Cada aula precisa ter chapter_id ou day_number (1 a 20).");
  }
  if (!contentMarkdown) {
    throw new Error(`Aula ${lessonLabel(item)} está sem content_markdown.`);
  }
  if (!roteiroAudio) {
    throw new Error(`Aula ${lessonLabel(item)} está sem roteiro_audio.`);
  }
  validateVisualStructures(item, contentMarkdown);
  validatePodcastScript(item, roteiroAudio, { keepAudio });
  const density = validateDensity(item, contentMarkdown);
  validateArticleCoverage(item, contentMarkdown, roteiroAudio);
  return { contentMarkdown, roteiroAudio, density };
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
    // A chapter only becomes "Em estudo" when the student opens it (openChapter).
    status: "pending",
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

/**
 * CONTRAN and Direito modules live in public.track_lessons (one shared catalog row per track/module),
 * apart from the 20 CTB days in ctb_chapters/lessons, which this path never touches.
 */
async function importTrackLessons(client, lessons, prepared, { keepAudio = false } = {}) {
  const lookups = [];
  for (const item of lessons) {
    const lookup = await client
      .from("track_lessons")
      .select("id, roteiro_audio, audio_url")
      .eq("track", item.track)
      .eq("module_number", item.module_number)
      .maybeSingle();
    lookups.push(lookup);
  }
  // --keep-audio: every module must already be published with this exact roteiro and an MP3, checked before any write.
  if (keepAudio) {
    const blocked = lessons.flatMap((item, index) => {
      const { data: existing, error } = lookups[index];
      if (error) return [];
      if (!existing) return [`${shortLabel(item)}: ainda não publicado`];
      if (existing.roteiro_audio !== prepared[index].roteiroAudio) return [`${shortLabel(item)}: roteiro do lote difere do publicado`];
      if (!existing.audio_url) return [`${shortLabel(item)}: sem MP3 publicado`];
      return [];
    });
    if (blocked.length) {
      throw new Error(`--keep-audio só republica textos com o roteiro e o MP3 já publicados. Nada foi gravado:\n- ${blocked.join("\n- ")}`);
    }
  }
  let saved = 0;
  for (const [index, item] of lessons.entries()) {
    const { contentMarkdown, roteiroAudio } = prepared[index];
    const { data: existing, error: lookupError } = lookups[index];
    if (lookupError) {
      const hint = /permission denied/i.test(lookupError.message)
        ? " A tabela existe, mas faltam os GRANTs: aplique supabase/migrations/20261213120000_track_lessons.sql (npx supabase db push ou editor SQL do projeto)."
        : /track_lessons/.test(lookupError.message)
          ? " A tabela public.track_lessons ainda não existe: crie-a com supabase/migrations/20261213120000_track_lessons.sql (veja .agent/workflows/gerar-aulas.md, seção 5)."
          : "";
      throw new Error(`Erro ao consultar track_lessons (${shortLabel(item)}): ${lookupError.message}.${hint}`);
    }
    const audioUrl =
      "audio_url" in item ? item.audio_url : existing?.roteiro_audio === roteiroAudio ? (existing?.audio_url ?? null) : null;
    if (existing?.audio_url && !audioUrl) {
      console.log(`[AVISO] ${shortLabel(item)}: roteiro mudou; o MP3 antigo foi desvinculado. Gere de novo com scripts/generate-podcast-audio.mjs --track ${item.track}.`);
    }
    const payload = {
      track: item.track,
      module_number: item.module_number,
      title: item.title,
      resolutions: item.resolutions,
      content_markdown: contentMarkdown,
      diagrams: Array.isArray(item.diagrams) ? item.diagrams : [],
      roteiro_audio: roteiroAudio,
      audio_url: audioUrl ?? null,
      is_complete: typeof item.is_complete === "boolean" ? item.is_complete : true,
      generated_at: item.generated_at ?? new Date().toISOString(),
    };
    const { data, error } = await client
      .from("track_lessons")
      .upsert(payload, { onConflict: "track,module_number" })
      .select("id")
      .single();
    if (error) throw new Error(`Erro ao gravar ${shortLabel(item)} em track_lessons: ${error.message}`);
    saved += 1;
    console.log(`[OK] ${shortLabel(item)} (${item.title}) -> lesson_id=${data.id} | roteiro_audio=${countSpokenWords(roteiroAudio)} palavras`);
  }
  console.log(`\nImportação concluída com sucesso: ${saved}/${lessons.length} aula(s) salva(s) em public.track_lessons.`);
}

async function main() {
  loadEnvFiles();

  const args = process.argv.slice(2);
  const checkOnly = args.includes("--check");
  // --keep-audio (CONTRAN only): republish the text blocks and keep the published roteiro and MP3 untouched.
  const keepAudio = args.includes("--keep-audio");
  const trackFlag = args.indexOf("--track");
  const trackArg = trackFlag >= 0 ? args[trackFlag + 1] : null;
  // --days 1-5 (or --modules 1,3): validate and import only those lessons of the batch.
  const unitFlag = args.findIndex((a) => a === "--days" || a === "--modules");
  const only = unitFlag >= 0 ? parseUnits(args[unitFlag + 1] ?? "") : null;
  const valueIndexes = new Set([trackFlag, unitFlag].filter((i) => i >= 0).map((i) => i + 1));
  const batchArg =
    args.find((a, i) => !a.startsWith("--") && !valueIndexes.has(i)) || "scripts/lessons-batch.json";
  const batchPath = path.resolve(process.cwd(), batchArg);

  if (!fs.existsSync(batchPath)) {
    throw new Error(`Arquivo de lote não encontrado: ${batchPath}`);
  }

  const parsed = JSON.parse(fs.readFileSync(batchPath, "utf8"));
  const rawLessons = Array.isArray(parsed) ? parsed : parsed.lessons;
  const track = trackArg ?? (Array.isArray(parsed) ? null : parsed.track) ?? "ctb";
  if (!TRACKS.has(track)) {
    throw new Error(`Trilha inválida: "${track}" (use ${[...TRACKS].join(", ")}).`);
  }
  if (keepAudio && track !== "contran") {
    throw new Error("--keep-audio vale só para a trilha contran.");
  }

  if (!Array.isArray(rawLessons) || rawLessons.length === 0) {
    throw new Error("O arquivo JSON precisa conter um array de aulas ou { lessons: [...] }.");
  }
  const keyOf = (item) => (isModuleTrack(track) ? item.module_number : item.day_number);
  const lessons = rawLessons
    .map((item) => ({ ...item, track }))
    .filter((item) => !only || only.has(keyOf(item)));
  if (only) {
    const missing = [...only].filter((n) => !lessons.some((item) => keyOf(item) === n));
    if (missing.length) {
      throw new Error(`${isModuleTrack(track) ? "Módulo(s)" : "Dia(s)"} fora do lote: ${missing.join(", ")}.`);
    }
  }
  const keys = lessons.map(keyOf).filter((k) => k != null);
  const repeated = keys.filter((k, i) => keys.indexOf(k) !== i);
  if (repeated.length) {
    throw new Error(`Lote com ${isModuleTrack(track) ? "módulo" : "dia"} repetido: ${[...new Set(repeated)].join(", ")}.`);
  }

  // Validate the whole lot before any write, so a bad lesson never leaves a half-imported lot.
  const prepared = lessons.map((item) => prepareLesson(item, { keepAudio }));
  if (checkOnly) {
    for (const [i, item] of lessons.entries()) {
      console.log(
        `[VALIDO] ${shortLabel(item)} (${item.title ?? "-"}) | texto=${prepared[i].density.words} palavras | explicação=${prepared[i].density.explanationWords} | tabelas=${prepared[i].density.tables} | artigos=${item.required_articles?.length ?? "-"} | roteiro_audio=${countSpokenWords(prepared[i].roteiroAudio)} palavras | diagrams=${item.diagrams.length} | mindmaps=${(item.mindmaps ?? []).length}`,
      );
    }
    console.log(`\nLote válido (trilha ${track}): ${lessons.length} aula(s). Nada foi gravado (--check).`);
    return;
  }

  const { client, authUserId, mode } = await createSupabaseClient();
  console.log(`Conectado ao Supabase (modo: ${mode}). Importando ${lessons.length} aula(s) da trilha ${track}...`);

  if (isModuleTrack(track)) {
    await importTrackLessons(client, lessons, prepared, { keepAudio });
    return;
  }

  let successCount = 0;

  for (const [index, item] of lessons.entries()) {
    const userId = await resolveTargetUserId(client, authUserId, item);
    const chapterId = await resolveChapterId(client, userId, item);
    const { contentMarkdown, roteiroAudio } = prepared[index];

    const { data: existingLesson, error: lookupError } = await client
      .from("lessons")
      .select("id, roteiro_audio, audio_url")
      .eq("chapter_id", chapterId)
      .eq("user_id", userId)
      .maybeSingle();

    if (lookupError) {
      throw new Error(`Erro ao verificar aula existente (chapter_id=${chapterId}): ${lookupError.message}`);
    }

    // Keep the published MP3 while the script it was made from is unchanged; a new script
    // makes the MP3 stale (regenerate it with scripts/generate-podcast-audio.mjs).
    const audioUrl =
      "audio_url" in item
        ? item.audio_url
        : existingLesson?.roteiro_audio === roteiroAudio
          ? (existingLesson?.audio_url ?? null)
          : null;
    if (existingLesson?.audio_url && !audioUrl) {
      console.log(`[AVISO] Dia ${item.day_number ?? "-"}: roteiro mudou; o MP3 antigo foi desvinculado. Gere de novo com scripts/generate-podcast-audio.mjs.`);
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
      audio_url: audioUrl ?? null,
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
