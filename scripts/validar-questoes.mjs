// Validates the original (inédita) Cebraspe-style quiz of each CTB day before it is seeded.
//
//   node scripts/validar-questoes.mjs            -> every scripts/questoes/dia-N.json
//   node scripts/validar-questoes.mjs 15 16      -> only those days
//   node scripts/validar-questoes.mjs caminho.json
//
// File format (one per day, scripts/questoes/dia-N.json):
// { "day_number": 16, "questions": [ { "item_number": 1, "statement": "...", "is_correct": true,
//   "legal_basis": "Art. 256, I, da Lei nº 9.503/1997 (CTB)", "detailed_explanation": "...",
//   "level": "facil" | "medio" | "dificil",
//   "kind": "literalidade" | "troca" | "pegadinha" | "caso_pratico" } ] }
//
// statement, is_correct, legal_basis, detailed_explanation and item_number map 1:1 to the
// columns of public.cespe_questions. level and kind exist only in this file (the table has no
// column for them). A chapter FAILS (exit code 1) on any [ERRO]; [AVISO] lines do not fail it.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _internals } from "./lib/article-coverage.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(ROOT, "questoes");
const BATCH = path.join(ROOT, "lessons-batch.json");

const SIZE = 15;
const MIN_EACH_ANSWER = 7;
const LEVELS = { facil: 5, medio: 5, dificil: 5 };
// "cerca de": checked as a warning, tolerance of one item per kind.
const KINDS = { literalidade: 5, troca: 4, pegadinha: 3, caso_pratico: 3 };
const DUPLICATE = 0.6; // word-bigram Jaccard: at or above = near duplicate (error)
const SIMILAR = 0.45; // at or above = very similar (warning)

const { writtenCitations } = _internals;

/** Allowed articles per day: the lesson's required_articles (e.g. day 16 = 256 … 268-A). */
function chapterArticles() {
  const batch = JSON.parse(fs.readFileSync(BATCH, "utf8"));
  return new Map(
    batch.lessons.map((l) => [l.day_number, { range: l.article_range, ids: new Set(l.required_articles ?? []) }]),
  );
}

const normalize = (text) =>
  String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function bigrams(text) {
  const words = normalize(text).split(" ").filter(Boolean);
  const set = new Set();
  for (let i = 0; i < words.length - 1; i++) set.add(`${words[i]} ${words[i + 1]}`);
  return set;
}
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Sentences with at least three words (abbreviations such as "art." do not split). */
function sentences(text) {
  return String(text ?? "")
    .replace(/\b(arts?|n|inc|al|par|res|p)\.\s*/gi, "$1 ")
    .replace(/\d\.\d/g, "0")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 3);
}

const CAUSE = /\b(porque|pois|ja que|uma vez que|visto que|dado que|na medida em que)\b/;
const SAYS_RIGHT = /\b(certo|certa|correto|correta)\b/;
const SAYS_WRONG = /\b(errado|errada|incorreto|incorreta)\b/;

function validateDay(file, articlesByDay, others) {
  const errors = [];
  const warnings = [];
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    return { day: "?", errors: [`arquivo ilegível: ${e.message}`], warnings };
  }
  const day = data.day_number;
  const qs = Array.isArray(data.questions) ? data.questions : [];
  const chapter = articlesByDay.get(day);
  if (!chapter) errors.push(`day_number ${day} não existe em lessons-batch.json`);

  // 1. Exactly 15, numbered 1..15.
  if (qs.length !== SIZE) errors.push(`tem ${qs.length} questões (exigido: ${SIZE})`);
  const numbers = qs.map((q) => q.item_number).sort((a, b) => a - b);
  if (numbers.join() !== Array.from({ length: qs.length }, (_, i) => i + 1).join())
    errors.push(`item_number deve ir de 1 a ${qs.length}, sem repetir: ${numbers.join(", ")}`);

  // 2. At least 7 Certo and 7 Errado.
  const right = qs.filter((q) => q.is_correct === true).length;
  const wrong = qs.filter((q) => q.is_correct === false).length;
  if (right + wrong !== qs.length) errors.push("is_correct precisa ser true ou false em todas");
  if (right < MIN_EACH_ANSWER || wrong < MIN_EACH_ANSWER)
    errors.push(`gabarito ${right} Certo / ${wrong} Errado (mínimo ${MIN_EACH_ANSWER} de cada)`);

  // 6. Levels 5/5/5; kinds about 5/4/3/3.
  for (const [level, n] of Object.entries(LEVELS)) {
    const got = qs.filter((q) => q.level === level).length;
    if (got !== n) errors.push(`nível "${level}": ${got} (exigido: ${n})`);
  }
  const badLevel = qs.filter((q) => !(q.level in LEVELS)).map((q) => q.item_number);
  if (badLevel.length) errors.push(`nível ausente ou inválido nos itens ${badLevel.join(", ")}`);
  for (const [kind, n] of Object.entries(KINDS)) {
    const got = qs.filter((q) => q.kind === kind).length;
    if (Math.abs(got - n) > 1) warnings.push(`tipo "${kind}": ${got} (esperado cerca de ${n})`);
  }
  const badKind = qs.filter((q) => !(q.kind in KINDS)).map((q) => q.item_number);
  if (badKind.length) errors.push(`tipo ausente ou inválido nos itens ${badKind.join(", ")}`);

  const grams = qs.map((q) => bigrams(q.statement));
  qs.forEach((q, i) => {
    const tag = `item ${q.item_number}`;
    // Statement: 1 to 3 sentences, affirmative.
    const n = sentences(q.statement).length;
    if (n < 1 || n > 3) errors.push(`${tag}: enunciado com ${n} frase(s) (1 a 3)`);
    if (/\?\s*$/.test(String(q.statement ?? "").trim())) errors.push(`${tag}: enunciado deve ser afirmativo, não pergunta`);
    if (/\b(sempre|nunca|jamais)\b/i.test(q.statement ?? ""))
      warnings.push(`${tag}: enunciado usa sempre/nunca/jamais; confira se não ficou óbvio`);

    // 3. Duplicates inside the chapter and against the other days.
    for (let j = 0; j < i; j++) {
      const sim = jaccard(grams[i], grams[j]);
      if (normalize(q.statement) === normalize(qs[j].statement) || sim >= DUPLICATE)
        errors.push(`${tag}: enunciado duplicado/muito parecido com o item ${qs[j].item_number} (${sim.toFixed(2)})`);
      else if (sim >= SIMILAR)
        warnings.push(`${tag}: parecido com o item ${qs[j].item_number} (${sim.toFixed(2)})`);
    }
    for (const o of others) {
      const sim = jaccard(grams[i], o.grams);
      if (sim >= DUPLICATE) errors.push(`${tag}: muito parecido com o dia ${o.day}, item ${o.item} (${sim.toFixed(2)})`);
    }

    // 4. Legal basis: cites at least one article, all inside the chapter range.
    const cited = writtenCitations(q.legal_basis).articles;
    if (!cited.length) errors.push(`${tag}: base legal sem artigo ("Art. N")`);
    if (chapter) {
      const outside = cited.filter((a) => !chapter.ids.has(a));
      if (outside.length)
        errors.push(`${tag}: base legal cita art. ${outside.join(", ")}, fora de ${chapter.range}`);
    }

    // 5. Commentary: 2+ sentences, cites the provision, says why the item is right/wrong.
    const text = normalize(q.detailed_explanation);
    if (sentences(q.detailed_explanation).length < 2) errors.push(`${tag}: comentário com menos de 2 frases`);
    if (!writtenCitations(q.detailed_explanation).articles.length)
      errors.push(`${tag}: comentário não cita o dispositivo (Art. N)`);
    if (!(q.is_correct ? SAYS_RIGHT : SAYS_WRONG).test(text))
      errors.push(`${tag}: comentário não diz que o item está ${q.is_correct ? "certo" : "errado"}`);
    if (!CAUSE.test(text)) errors.push(`${tag}: comentário não explica o porquê (porque/pois/já que…)`);
    if (/intelig[eê]ncia artificial|\bIA\b|gerad[oa] por/i.test(q.detailed_explanation ?? ""))
      errors.push(`${tag}: comentário menciona IA/geração (fora do padrão da plataforma)`);
  });
  return { day, errors, warnings };
}

function filesFromArgs(args) {
  if (!args.length)
    return fs.existsSync(DIR)
      ? fs.readdirSync(DIR).filter((f) => /^dia-\d+\.json$/.test(f)).map((f) => path.join(DIR, f))
      : [];
  return args.map((a) => (/^\d+$/.test(a) ? path.join(DIR, `dia-${a}.json`) : path.resolve(a)));
}

const files = filesFromArgs(process.argv.slice(2));
if (!files.length) {
  console.error("Nenhum arquivo de questões encontrado em scripts/questoes/.");
  process.exit(1);
}
const articlesByDay = chapterArticles();
// Every other existing day file is compared for cross-day duplicates.
const all = fs.existsSync(DIR)
  ? fs.readdirSync(DIR).filter((f) => /^dia-\d+\.json$/.test(f)).map((f) => path.join(DIR, f))
  : [];
let failed = 0;
for (const file of files) {
  const others = all
    .filter((f) => path.resolve(f) !== path.resolve(file))
    .flatMap((f) => {
      try {
        const d = JSON.parse(fs.readFileSync(f, "utf8"));
        return d.questions.map((q) => ({ day: d.day_number, item: q.item_number, grams: bigrams(q.statement) }));
      } catch {
        return [];
      }
    });
  const { day, errors, warnings } = validateDay(file, articlesByDay, others);
  for (const w of warnings) console.log(`[AVISO] Dia ${day}: ${w}`);
  for (const e of errors) console.log(`[ERRO] Dia ${day}: ${e}`);
  if (errors.length) failed++;
  console.log(`${errors.length ? "[REPROVADO]" : "[APROVADO]"} Dia ${day} (${path.basename(file)})`);
}
console.log(`\n${files.length - failed}/${files.length} capítulo(s) aprovado(s).`);
process.exit(failed ? 1 : 0);
