// Builds, from scripts/questoes/dia-N.json (already approved by validar-questoes.mjs):
//   - supabase/migrations/<timestamp>_simulado_dia_N.sql: seeds the 15 questions into
//     public.cespe_questions for every student's lesson of day N (same table and format as day 1);
//   - revisao/dia-N.md: review sheet with statements, answer key and legal basis.
//
//   node scripts/gerar-simulado.mjs 15 16 17
//
// The migration is idempotent: (lesson_id, item_number) is unique, so running it again updates the
// text of an existing item in place (answers already given stay linked to the same question id).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QDIR = path.join(ROOT, "scripts", "questoes");
const MIGRATIONS = path.join(ROOT, "supabase", "migrations");
const REVIEW = path.join(ROOT, "revisao");
const LEVEL = { facil: "Fácil", medio: "Médio", dificil: "Difícil" };
const KIND = {
  literalidade: "Literalidade",
  troca: "Troca de competência/prazo/valor",
  pegadinha: "Radar de Pegadinhas",
  caso_pratico: "Caso prático PRF",
};

const sql = (text) => `'${String(text).replace(/'/g, "''")}'`;

function migrationFile(day) {
  const existing = fs
    .readdirSync(MIGRATIONS)
    .find((f) => new RegExp(`^\\d{14}_simulado_dia_${day}\\.sql$`).test(f));
  if (existing) return path.join(MIGRATIONS, existing);
  const now = new Date();
  const stamp =
    now.toISOString().slice(0, 10).replace(/-/g, "") +
    String(now.getUTCHours()).padStart(2, "0") +
    "00" +
    String(day).padStart(2, "0");
  return path.join(MIGRATIONS, `${stamp}_simulado_dia_${day}.sql`);
}

function build(day) {
  const source = path.join(QDIR, `dia-${day}.json`);
  // Never seed a chapter the validator rejects.
  execFileSync(process.execPath, [path.join(ROOT, "scripts", "validar-questoes.mjs"), String(day)], {
    stdio: "inherit",
  });
  const { day_number, questions } = JSON.parse(fs.readFileSync(source, "utf8"));
  if (day_number !== day) throw new Error(`${source}: day_number ${day_number} != ${day}`);
  const items = [...questions].sort((a, b) => a.item_number - b.item_number);

  const values = items
    .map(
      (q) =>
        `  (${q.item_number}, ${sql(q.statement)}, ${q.is_correct}, ${sql(q.legal_basis)}, ${sql(q.detailed_explanation)})`,
    )
    .join(",\n");
  const migration = `-- Simulado inédito do Dia ${day} (15 questões Certo/Errado, estilo Cespe/Cebraspe).
-- Gerado por scripts/gerar-simulado.mjs a partir de scripts/questoes/dia-${day}.json; edite o JSON
-- e gere de novo em vez de editar este arquivo. Uma cópia por aula de aluno do dia ${day}.
insert into public.cespe_questions
  (user_id, lesson_id, item_number, statement, is_correct, legal_basis, detailed_explanation)
select l.user_id, l.id, q.item_number, q.statement, q.is_correct, q.legal_basis, q.detailed_explanation
from public.lessons l
join public.ctb_chapters c on c.id = l.chapter_id
cross join (values
${values}
) as q (item_number, statement, is_correct, legal_basis, detailed_explanation)
where c.day_number = ${day}
  and c.user_id is not null
on conflict (lesson_id, item_number) do update set
  statement = excluded.statement,
  is_correct = excluded.is_correct,
  legal_basis = excluded.legal_basis,
  detailed_explanation = excluded.detailed_explanation;
`;
  const mfile = migrationFile(day);
  fs.writeFileSync(mfile, migration);

  const right = items.filter((q) => q.is_correct).length;
  const md = [
    `# Revisão do simulado: Dia ${day}`,
    "",
    `15 questões inéditas, estilo Cespe/Cebraspe. Gabarito: ${right} Certo, ${items.length - right} Errado. Fonte: \`scripts/questoes/dia-${day}.json\`.`,
    "",
    "| Nº | Gabarito | Nível | Tipo | Base legal |",
    "|---|---|---|---|---|",
    ...items.map(
      (q) =>
        `| ${q.item_number} | ${q.is_correct ? "Certo" : "Errado"} | ${LEVEL[q.level]} | ${KIND[q.kind]} | ${q.legal_basis} |`,
    ),
    "",
    ...items.flatMap((q) => [
      `## ${q.item_number}. ${q.is_correct ? "CERTO" : "ERRADO"} · ${LEVEL[q.level]} · ${KIND[q.kind]}`,
      "",
      `> ${q.statement}`,
      "",
      `**Base legal:** ${q.legal_basis}`,
      "",
      q.detailed_explanation,
      "",
    ]),
  ].join("\n");
  fs.mkdirSync(REVIEW, { recursive: true });
  fs.writeFileSync(path.join(REVIEW, `dia-${day}.md`), md);
  console.log(`[OK] Dia ${day}: ${path.relative(ROOT, mfile)} e revisao/dia-${day}.md`);
}

const days = process.argv.slice(2).map(Number);
if (!days.length || days.some((d) => !Number.isInteger(d) || d < 1 || d > 20)) {
  console.error("Uso: node scripts/gerar-simulado.mjs <dia> [dia...]");
  process.exit(1);
}
for (const day of days) build(day);
