// Builds, from scripts/revisoes/<unit>.json (approved by validar-revisoes.mjs first), where <unit>
// is dia-N (CTB, Dia N) or contran-N (Resoluções CONTRAN, Módulo N):
//   - supabase/migrations/<timestamp>_revisao_ciclos_<dia|contran>_N.sql: upserts the 42 items of
//     the three spaced-review cycles into public.review_cycle_questions (one shared copy, not one
//     per student);
//   - revisao/ciclos-<unit>.md: the three blocks in the study format (questions, quick key,
//     commented key with legal basis).
//
//   node scripts/gerar-revisoes.mjs 16 17 contran-1
//
// The migration is idempotent: (track, day_number, stage, item_number) is unique, so running it again
// updates an item in place and answers already given stay linked to the same id.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseUnit, TRACKS } from "./lib/review-units.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "scripts", "revisoes");
const MIGRATIONS = path.join(ROOT, "supabase", "migrations");
const REVIEW = path.join(ROOT, "revisao");
const CYCLE = {
  1: { label: "24h", level: "Fixação" },
  2: { label: "7 dias", level: "Pegadinhas" },
  3: { label: "15 dias", level: "Nível Prova" },
};

const sql = (t) => (t == null ? "null" : `'${String(t).replace(/'/g, "''")}'`);

// Same file name on every run, so a regenerated unit overwrites its own migration.
function migrationFile(unit) {
  const name = `revisao_ciclos_${unit.slug.replace("-", "_")}`;
  const existing = fs
    .readdirSync(MIGRATIONS)
    .find((f) => new RegExp(`^\\d{14}_${name}\\.sql$`).test(f));
  if (existing) return path.join(MIGRATIONS, existing);
  const now = new Date();
  const stamp =
    now.toISOString().slice(0, 10).replace(/-/g, "") +
    String(now.getUTCHours()).padStart(2, "0") +
    // 01 CTB, 02 CONTRAN, 03 onward one code per Direito track, so two tracks never share a version.
    String(Object.keys(TRACKS).indexOf(unit.track) + 1).padStart(2, "0") +
    String(unit.number).padStart(2, "0");
  return path.join(MIGRATIONS, `${stamp}_${name}.sql`);
}

function build(unit) {
  execFileSync(process.execPath, [path.join(ROOT, "scripts", "validar-revisoes.mjs"), unit.slug], {
    stdio: "inherit",
  });
  const data = JSON.parse(fs.readFileSync(path.join(DIR, `${unit.slug}.json`), "utf8"));
  const day = unit.number;
  const stages = Object.keys(CYCLE).map(Number);
  const rows = stages.flatMap((stage) =>
    [...data.cycles[stage]]
      .sort((a, b) => a.item_number - b.item_number)
      .map((q) => ({ stage, ...q })),
  );
  const values = rows
    .map(
      (q) =>
        `  (${sql(data.track)}, ${day}, ${q.stage}, ${q.item_number}, ${sql(q.statement)}, ${q.is_correct}, ${sql(q.kind)}, ${sql(q.legal_basis)}, ${sql(q.detailed_explanation)}, ${sql(q.exam_alert)})`,
    )
    .join(",\n");
  const contranNote =
    unit.track === "ctb"
      ? ""
      : `\n-- Trilha ${unit.track}: day_number guarda o número do módulo.${
          data.sources?.length ? `\n-- Fontes da lei: ${data.sources.join(", ")}.` : ""
        }`;
  const migration = `-- Revisão espaçada do ${unit.name} (${data.title}): blocos próprios dos ciclos de 24 h, 7 e 15 dias.
-- Gerado por scripts/gerar-revisoes.mjs a partir de scripts/revisoes/${unit.slug}.json; edite o JSON
-- e gere de novo em vez de editar este arquivo.${contranNote}
insert into public.review_cycle_questions
  (track, day_number, stage, item_number, statement, is_correct, kind, legal_basis, detailed_explanation, exam_alert)
values
${values}
on conflict (track, day_number, stage, item_number) do update set
  statement = excluded.statement,
  is_correct = excluded.is_correct,
  kind = excluded.kind,
  legal_basis = excluded.legal_basis,
  detailed_explanation = excluded.detailed_explanation,
  exam_alert = excluded.exam_alert,
  updated_at = now();
`;
  const mfile = migrationFile(unit);
  fs.writeFileSync(mfile, migration);

  const md = [`# Revisão espaçada: ${unit.name}, ${data.title}`, ""];
  for (const stage of stages) {
    const items = rows.filter((q) => q.stage === stage);
    const { label, level } = CYCLE[stage];
    md.push(
      `## ${data.title} | Ciclo: ${label} | Nível: ${level}`,
      "",
      "### Parte 1: Bloco de questões",
      "",
      ...items.map((q) => `${q.item_number}. ${q.statement}`),
      "",
      "### Parte 2: Gabarito rápido",
      "",
      items.map((q) => `${q.item_number}-${q.is_correct ? "C" : "E"}`).join(" | "),
      "",
      "### Parte 3: Gabarito comentado",
      "",
      ...items.flatMap((q) => [
        `**Item ${q.item_number}: Gabarito ${q.is_correct ? "CERTO" : "ERRADO"}**`,
        "",
        `- **Explicação:** ${q.detailed_explanation}`,
        `- **Fundamento legal:** ${q.legal_basis}`,
        ...(q.exam_alert ? [`- **Alerta de prova:** ${q.exam_alert}`] : []),
        "",
      ]),
    );
  }
  fs.mkdirSync(REVIEW, { recursive: true });
  fs.writeFileSync(path.join(REVIEW, `ciclos-${unit.slug}.md`), md.join("\n"));
  console.log(
    `[OK] ${unit.name}: ${path.relative(ROOT, mfile)} e revisao/ciclos-${unit.slug}.md (${rows.length} itens)`,
  );
}

const units = process.argv.slice(2).map(parseUnit);
if (!units.length || units.some((u) => !u)) {
  console.error("Uso: node scripts/gerar-revisoes.mjs <dia | contran-N | <trilha de Direito>-N> [...] (dia 1 a 20, módulo 1 a 10)");
  process.exit(1);
}
for (const unit of units) build(unit);
