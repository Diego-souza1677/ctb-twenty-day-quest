// One studied unit of the spaced-review queue, shared by validar-revisoes.mjs and gerar-revisoes.mjs.
//   "16" or "dia-16"  -> CTB, Dia 16            (scripts/revisoes/dia-16.json)
//   "contran-3"       -> Resoluções CONTRAN, Módulo 3 (scripts/revisoes/contran-3.json)
//   "penal-2"         -> Direito Penal, Módulo 2 (scripts/revisoes/penal-2.json), and so on for
//                        every Direito track of LAW_TRACKS in src/lib/tracks.ts
// In every track the number goes to day_number of public.review_cycle_questions; outside the CTB
// it is the module number, as in public.review_schedules.

// Keep in sync with LAW_TRACKS and LAW_TRACK_INFO in src/lib/tracks.ts.
export const LAW_TRACKS = {
  igualdade_racial: "Igualdade Racial",
  adm: "Direito Administrativo",
  const: "Direito Constitucional",
  leg_esp: "Legislação Especial",
  penal: "Direito Penal",
  proc_penal: "Processo Penal",
  dh: "Direitos Humanos",
};

export const TRACKS = {
  ctb: { prefix: "dia", max: 20, name: (n) => `Dia ${n}` },
  contran: { prefix: "contran", max: 10, name: (n) => `Módulo ${n}` },
  ...Object.fromEntries(
    Object.entries(LAW_TRACKS).map(([track, title]) => [
      track,
      { prefix: track, max: 10, name: (n) => `Módulo ${n} de ${title}`, law: true },
    ]),
  ),
};
const PREFIXES = Object.values(TRACKS).map((t) => t.prefix);
const trackOf = (prefix) => Object.keys(TRACKS).find((t) => TRACKS[t].prefix === prefix);

/** Parses a CLI argument or file name; returns null when it is not a valid unit. */
export function parseUnit(value) {
  const m = new RegExp(`^(?:(${PREFIXES.join("|")})-)?(\\d+)(?:\\.json)?$`).exec(
    String(value).trim(),
  );
  if (!m) return null;
  const track = m[1] ? trackOf(m[1]) : "ctb";
  const number = Number(m[2]);
  if (!Number.isInteger(number) || number < 1 || number > TRACKS[track].max) return null;
  return unit(track, number);
}

export function unit(track, number) {
  const t = TRACKS[track];
  return { track, number, slug: `${t.prefix}-${number}`, name: t.name(number) };
}

/** Every unit file present in a directory (dia-N.json, contran-N.json, <direito track>-N.json). */
export function unitFiles(names) {
  return names
    .filter((f) => new RegExp(`^(${PREFIXES.join("|")})-\\d+\\.json$`).test(f))
    .map((f) => parseUnit(f))
    .filter(Boolean);
}
