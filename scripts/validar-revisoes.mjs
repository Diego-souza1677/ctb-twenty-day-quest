// Validates the spaced-review cycle blocks of each day before they are seeded.
//
//   node scripts/validar-revisoes.mjs          -> every scripts/revisoes/dia-N.json
//   node scripts/validar-revisoes.mjs 16 17    -> only those days
//
// File format (scripts/revisoes/dia-N.json):
// { "track": "ctb", "day_number": 16, "title": "...",
//   "cycles": { "1": [item x12], "2": [item x15], "3": [item x15] } }
// item = { item_number, statement, is_correct, kind, legal_basis, detailed_explanation, exam_alert? }
// kind: literalidade | pegadinha | situacao | integracao.
//
// Cycles (stage of public.review_schedules): 1 = 24 h, Fixação; 2 = 7 dias, Pegadinhas;
// 3 = 15 dias, Nível Prova. Sizes and mixes mirror REVIEW_CYCLES in src/lib/learning.ts.
// A day FAILS (exit code 1) on any [ERRO]; [AVISO] lines do not fail it.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(ROOT, "revisoes");
const SIMULADOS = path.join(ROOT, "questoes");

const KINDS = ["literalidade", "pegadinha", "situacao", "integracao"];
const CYCLES = {
  1: { size: 12, label: "24 h", mix: (k) => between(k.literalidade, 8, 9, "literalidade") },
  2: {
    size: 15,
    label: "7 dias",
    mix: (k) => [
      ...between(k.pegadinha, 7, 8, "pegadinha"),
      ...between(k.situacao + k.integracao, 7, 8, "situacao + integracao"),
    ],
  },
  3: {
    size: 15,
    label: "15 dias",
    mix: (k) => [
      ...between(k.situacao + k.integracao, 15, 15, "situacao + integracao"),
      ...between(k.integracao, 5, 15, "integracao"),
    ],
  },
};
const DUPLICATE = 0.6; // word-bigram Jaccard at or above: near duplicate (error)
const SIMILAR = 0.45; // at or above: very similar (warning)

function between(n, min, max, what) {
  return n >= min && n <= max ? [] : [`${what}: ${n} (esperado de ${min} a ${max})`];
}
const normalize = (t) =>
  String(t ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
function bigrams(text) {
  const w = normalize(text).split(" ").filter(Boolean);
  const set = new Set();
  for (let i = 0; i < w.length - 1; i++) set.add(`${w[i]} ${w[i + 1]}`);
  return set;
}
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function validate(file) {
  const errors = [];
  const warnings = [];
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    return { day: "?", errors: [`arquivo ilegível: ${e.message}`], warnings, total: 0 };
  }
  const day = data.day_number;
  if (data.track !== "ctb" && data.track !== "contran") errors.push(`track inválida: ${data.track}`);
  if (!Number.isInteger(day) || day < 1 || day > 20) errors.push(`day_number inválido: ${day}`);
  const all = [];
  for (const [stage, rule] of Object.entries(CYCLES)) {
    const items = data.cycles?.[stage];
    const where = `ciclo ${rule.label}`;
    if (!Array.isArray(items)) {
      errors.push(`${where}: ausente`);
      continue;
    }
    if (items.length !== rule.size) errors.push(`${where}: ${items.length} itens (exigido: ${rule.size})`);
    const nums = items.map((q) => q.item_number).sort((a, b) => a - b).join();
    if (nums !== Array.from({ length: items.length }, (_, i) => i + 1).join())
      errors.push(`${where}: item_number deve ir de 1 a ${items.length}, sem repetir`);
    const right = items.filter((q) => q.is_correct === true).length;
    const wrong = items.filter((q) => q.is_correct === false).length;
    if (right + wrong !== items.length) errors.push(`${where}: is_correct precisa ser true ou false`);
    const half = items.length / 2;
    if (Math.abs(right - half) > 1)
      errors.push(`${where}: gabarito ${right} Certo / ${wrong} Errado (equilíbrio de cerca de 50%)`);
    const kinds = Object.fromEntries(KINDS.map((k) => [k, items.filter((q) => q.kind === k).length]));
    for (const q of items) {
      const id = `${where}, item ${q.item_number}`;
      if (!KINDS.includes(q.kind)) errors.push(`${id}: kind inválido (${q.kind})`);
      for (const f of ["statement", "legal_basis", "detailed_explanation"])
        if (typeof q[f] !== "string" || q[f].trim().length < 20) errors.push(`${id}: ${f} ausente ou curto`);
      if (q.exam_alert != null && (typeof q.exam_alert !== "string" || q.exam_alert.length > 160))
        errors.push(`${id}: exam_alert deve ser uma frase curta (até 160 caracteres)`);
      if (!/\bArts?\.\s*\d/.test(q.legal_basis ?? "")) errors.push(`${id}: legal_basis sem artigo`);
      if (/\b(certo|errado|gabarito)\b/i.test(q.statement ?? "")) errors.push(`${id}: enunciado dá pista do gabarito`);
      if (/^Situação hipotética:/.test(q.statement ?? "") !== ["situacao", "integracao"].includes(q.kind))
        warnings.push(`${id}: enunciado e kind divergem quanto a "Situação hipotética"`);
      all.push({ id, grams: bigrams(q.statement) });
    }
    errors.push(...rule.mix(kinds).map((m) => `${where}: ${m}`));
  }
  // No repeated statement across cycles, nor against the day's lesson quiz (scripts/questoes).
  const sim = path.join(SIMULADOS, `dia-${day}.json`);
  const others = fs.existsSync(sim)
    ? JSON.parse(fs.readFileSync(sim, "utf8")).questions.map((q) => ({
        id: `simulado, item ${q.item_number}`,
        grams: bigrams(q.statement),
      }))
    : [];
  for (let i = 0; i < all.length; i++)
    for (const other of [...all.slice(i + 1), ...others]) {
      const j = jaccard(all[i].grams, other.grams);
      if (j >= DUPLICATE) errors.push(`${all[i].id} quase igual a ${other.id} (${j.toFixed(2)})`);
      else if (j >= SIMILAR) warnings.push(`${all[i].id} parecido com ${other.id} (${j.toFixed(2)})`);
    }
  return { day, errors, warnings, total: all.length };
}

const args = process.argv.slice(2);
const files = args.length
  ? args.map((d) => path.join(DIR, `dia-${d}.json`))
  : fs
      .readdirSync(DIR)
      .filter((f) => /^dia-\d+\.json$/.test(f))
      .map((f) => path.join(DIR, f));
let failed = 0;
for (const file of files) {
  const r = validate(file);
  for (const w of r.warnings) console.log(`[AVISO] Dia ${r.day}: ${w}`);
  for (const e of r.errors) console.log(`[ERRO] Dia ${r.day}: ${e}`);
  if (r.errors.length) failed++;
  else console.log(`[OK] Dia ${r.day}: ${r.total} itens nos 3 ciclos`);
}
process.exit(failed ? 1 : 0);
