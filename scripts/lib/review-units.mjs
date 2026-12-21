// One studied unit of the spaced-review queue, shared by validar-revisoes.mjs and gerar-revisoes.mjs.
//   "16" or "dia-16"  -> CTB, Dia 16            (scripts/revisoes/dia-16.json)
//   "contran-3"       -> Resoluções CONTRAN, Módulo 3 (scripts/revisoes/contran-3.json)
// In both tracks the number goes to day_number of public.review_cycle_questions; for contran it is
// the module number, as in public.review_schedules.

export const TRACKS = {
  ctb: { prefix: "dia", max: 20, name: (n) => `Dia ${n}` },
  contran: { prefix: "contran", max: 10, name: (n) => `Módulo ${n}` },
};

/** Parses a CLI argument or file name; returns null when it is not a valid unit. */
export function parseUnit(value) {
  const m = /^(?:(dia|contran)-)?(\d+)(?:\.json)?$/.exec(String(value).trim());
  if (!m) return null;
  const track = m[1] === "contran" ? "contran" : "ctb";
  const number = Number(m[2]);
  if (!Number.isInteger(number) || number < 1 || number > TRACKS[track].max) return null;
  return unit(track, number);
}

export function unit(track, number) {
  const t = TRACKS[track];
  return { track, number, slug: `${t.prefix}-${number}`, name: t.name(number) };
}

/** Every unit file present in a directory (dia-N.json and contran-N.json). */
export function unitFiles(names) {
  return names
    .filter((f) => /^(dia|contran)-\d+\.json$/.test(f))
    .map((f) => parseUnit(f))
    .filter(Boolean);
}
