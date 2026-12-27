// Validates the spaced-review cycle blocks of each unit before they are seeded.
//
//   node scripts/validar-revisoes.mjs                 -> every dia-N.json and contran-N.json
//   node scripts/validar-revisoes.mjs 16 contran-3    -> Dia 16 (CTB) and Módulo 3 (CONTRAN)
//
// File format (scripts/revisoes/dia-N.json, or contran-N.json for the CONTRAN module N):
// { "track": "ctb", "day_number": 16, "title": "...",
//   "cycles": { "1": [item x12], "2": [item x15], "3": [item x15] } }
// In contran-N.json, track is "contran" and day_number holds the module number (1 to 10).
// In <direito track>-N.json (igualdade_racial-1.json, penal-2.json...), track is the Direito track,
// day_number the module number, and "sources" lists the referencia-ctresb/ files the items were
// written from: each must exist, and every "Lei nº N/AAAA" or "Decreto-Lei nº N/AAAA" a legal_basis
// cites must be one of them, since those copies are the only source of law text of these tracks.
// item = { item_number, statement, is_correct, kind, legal_basis, detailed_explanation, exam_alert? }
// kind: literalidade | pegadinha | situacao | integracao.
//
// Cycles (stage of public.review_schedules): 1 = 24 h, Fixação; 2 = 7 dias, Pegadinhas;
// 3 = 15 dias, Nível Prova. Sizes and mixes mirror REVIEW_CYCLES in src/lib/learning.ts.
// legal_basis cites an article. In CONTRAN, an item without a resolution ("Res. CONTRAN nº ...") only
// warns: modules also cover the CTB articles they regulate (e.g. arts. 80 to 90 for signalling).
// A unit FAILS (exit code 1) on any [ERRO]; [AVISO] lines do not fail it.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseUnit, TRACKS, unitFiles } from "./lib/review-units.mjs";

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

const RESOLUTION = /\bRes(?:olução|\.)\s*(?:do\s+)?(?:CONTRAN\s*)?(?:n[º°o.]\s*)?\d+/i;
const LAW_SOURCE_DIR = "referencia-ctresb/";
const REPO = path.resolve(ROOT, "..");
// "Lei nº 7.716/1989" -> "lei:7716/1989"; "Decreto-Lei nº 2.848/1940" -> "del:2848/1940".
const CITED_LAW = /\b(Decreto-Lei|Lei)\s+(?:Complementar\s+)?n?[º°o.]?\s*([\d.]+)\s*\/\s*(\d{4})/gi;
const lawKey = (kind, number, year) =>
  `${/^decreto/i.test(kind) ? "del" : "lei"}:${number.replace(/\./g, "")}/${year}`;
// referencia-ctresb/federal/leis-ordinarias/1989/lei-7716-1989-01-05.md -> "lei:7716/1989".
function sourceKey(file) {
  const m = /\/(lei|del|lcp)-(\d+)-(\d{4})-\d{2}-\d{2}\.md$/.exec(file);
  return m ? `${m[1] === "del" ? "del" : "lei"}:${m[2]}/${m[3]}` : null;
}

function validate(unit) {
  const errors = [];
  const warnings = [];
  const file = path.join(DIR, `${unit.slug}.json`);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    return { unit, errors: [`arquivo ilegível: ${e.message}`], warnings, total: 0 };
  }
  // The file name decides the unit; the JSON must agree with it.
  if (data.track !== unit.track)
    errors.push(`track "${data.track}" não confere com o arquivo (${unit.track})`);
  if (data.day_number !== unit.number)
    errors.push(`day_number ${data.day_number} não confere com o arquivo (${unit.number})`);
  const contran = unit.track === "contran";
  const law = !!TRACKS[unit.track]?.law;
  // Direito: the referencia-ctresb/ files this unit was written from, and the laws they hold.
  const allowed = new Set();
  if (law) {
    const sources = data.sources;
    if (!Array.isArray(sources) || sources.length === 0)
      errors.push(`sources ausente: liste os arquivos de ${LAW_SOURCE_DIR} usados`);
    for (const s of sources ?? []) {
      const rel = String(s ?? "");
      if (!rel.startsWith(LAW_SOURCE_DIR) || rel.includes("..") || !fs.existsSync(path.join(REPO, rel)))
        errors.push(`fonte "${rel}" não está em ${LAW_SOURCE_DIR}`);
      else if (sourceKey(rel)) allowed.add(sourceKey(rel));
    }
  }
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
      if (!(contran ? /\barts?\.\s*\d/i : /\bArts?\.\s*\d/).test(q.legal_basis ?? ""))
        errors.push(`${id}: legal_basis sem artigo`);
      if (law)
        for (const [, kind, number, year] of String(q.legal_basis ?? "").matchAll(CITED_LAW))
          if (!allowed.has(lawKey(kind, number, year)))
            errors.push(`${id}: legal_basis cita ${kind} nº ${number}/${year}, que não está em sources`);
      if (contran && !RESOLUTION.test(q.legal_basis ?? ""))
        warnings.push(`${id}: legal_basis só com o CTB, sem Resolução do CONTRAN`);
      if (/\b(certo|errado|gabarito)\b/i.test(q.statement ?? "")) errors.push(`${id}: enunciado dá pista do gabarito`);
      if (/^Situação hipotética:/.test(q.statement ?? "") !== ["situacao", "integracao"].includes(q.kind))
        warnings.push(`${id}: enunciado e kind divergem quanto a "Situação hipotética"`);
      all.push({ id, grams: bigrams(q.statement) });
    }
    errors.push(...rule.mix(kinds).map((m) => `${where}: ${m}`));
  }
  // No repeated statement across cycles, nor against the unit's lesson quiz, when it has one
  // (scripts/questoes/dia-N.json; CONTRAN modules have none yet).
  const sim = path.join(SIMULADOS, `${unit.slug}.json`);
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
  return { unit, errors, warnings, total: all.length };
}

const args = process.argv.slice(2);
const units = args.length ? args.map(parseUnit) : unitFiles(fs.readdirSync(DIR));
if (units.some((u) => !u)) {
  console.error("Uso: node scripts/validar-revisoes.mjs [dia | contran-N | <trilha de Direito>-N ...] (dia 1 a 20, módulo 1 a 10)");
  process.exit(1);
}
let failed = 0;
for (const u of units) {
  const r = validate(u);
  for (const w of r.warnings) console.log(`[AVISO] ${u.name}: ${w}`);
  for (const e of r.errors) console.log(`[ERRO] ${u.name}: ${e}`);
  if (r.errors.length) failed++;
  else console.log(`[OK] ${u.name}: ${r.total} itens nos 3 ciclos`);
}
process.exit(failed ? 1 : 0);
