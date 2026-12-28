import { lessonTextOnly } from "./mindmap";
import { contranModule } from "./contran";
import { isLawTrack, LAW_TRACK_INFO, LAW_TRACKS, lawModule } from "./tracks";
import { ROMANS } from "./study";
/** Client-safe rules for the question bank, diagnosis and spaced reviews. */
export const LEVELS = ["facil", "medio", "dificil"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = {
  facil: "Fácil",
  medio: "Médio",
  dificil: "Difícil",
};
/** Quest API v2 reports `dificuldade` from 1 to 5. */
export const LEVEL_DIFFICULTIES: Record<Level, number[]> = {
  facil: [1, 2],
  medio: [3],
  dificil: [4, 5],
};
export const BLOCK_SIZE = 20;
export function levelFromDifficulty(value: number | null | undefined): Level | null {
  if (!value) return null;
  return (LEVELS.find((l) => LEVEL_DIFFICULTIES[l].includes(value)) ?? null) as Level | null;
}
export function classify(accuracy: number) {
  if (accuracy >= 90) return "Excelente";
  if (accuracy >= 80) return "Avançado";
  if (accuracy >= 60) return "Intermediário";
  if (accuracy >= 40) return "Em desenvolvimento";
  return "Iniciante";
}
/** A classification ("Excelente" etc.) is shown only from this many answers on. */
export const DIAGNOSIS_MIN_ANSWERS = 20;
export const answersToUnlockDiagnosis = (total: number) =>
  Math.max(0, DIAGNOSIS_MIN_ANSWERS - total);
export const REVIEW_OFFSETS_HOURS = [24, 24 * 7, 24 * 15];
/** Own question block of each review stage (sizes mirror scripts/validar-revisoes.mjs). */
export const REVIEW_CYCLES: Record<number, { label: string; level: string; size: number }> = {
  1: { label: "24 horas", level: "Fixação", size: 12 },
  2: { label: "7 dias", level: "Pegadinhas", size: 15 },
  3: { label: "15 dias", level: "Nível Prova", size: 15 },
};
/**
 * Every track shares one review queue. Outside the CTB a review's day_number holds the module
 * number, as in review_cycle_questions. The order here is the order of the diagnosis.
 */
export const REVIEW_TRACKS = ["ctb", "contran", ...LAW_TRACKS] as const;
export type ReviewTrack = (typeof REVIEW_TRACKS)[number];
/** Legacy rows without a track are CTB. */
export function reviewTrack(value: string | null | undefined): ReviewTrack {
  return (REVIEW_TRACKS as readonly string[]).includes(value ?? "")
    ? (value as ReviewTrack)
    : "ctb";
}
/** Track name shown above its rows in the diagnosis. */
export function trackTitle(track: ReviewTrack) {
  if (track === "ctb") return "CTB · Lei nº 9.503/1997";
  if (track === "contran") return "Resoluções CONTRAN";
  return LAW_TRACK_INFO[track].title;
}
/** "Capítulo IV · Título" or "Módulo 01 · Título" for the review list. */
export function reviewUnitLabel(
  track: ReviewTrack,
  number: number,
  chapter?: { roman_numeral?: string | null; title?: string | null },
) {
  const mod = `Módulo ${String(number).padStart(2, "0")}`;
  if (track === "contran")
    return `${mod} · ${contranModule(number)?.title ?? "Resoluções CONTRAN"}`;
  if (isLawTrack(track))
    return `${LAW_TRACK_INFO[track].short} · ${mod} · ${lawModule(track, number)?.title ?? LAW_TRACK_INFO[track].title}`;
  return `Capítulo ${chapter?.roman_numeral ?? ROMANS[number - 1] ?? number} · ${chapter?.title ?? ""}`;
}
/** Short unit tag for diagnosis subjects: "Cap. 4", "Mód. 1" or "Penal · Mód. 1". */
export function unitTag(track: ReviewTrack, number: number) {
  if (track === "ctb") return `Cap. ${number}`;
  if (track === "contran") return `Mód. ${number}`;
  return `${LAW_TRACK_INFO[track].short} · Mód. ${number}`;
}
export function scheduleReviews(studiedAt: Date) {
  return REVIEW_OFFSETS_HOURS.map((h, i) => ({
    stage: i + 1,
    due_at: new Date(studiedAt.getTime() + h * 3600_000).toISOString(),
  }));
}
/** Calendar day key (YYYY-MM-DD) in the student's own time zone. */
export function dayKey(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
export function reviewBucket(
  dueAt: string,
  completedAt: string | null,
  now: Date,
  timeZone: string,
) {
  if (completedAt) return "done" as const;
  const due = dayKey(new Date(dueAt), timeZone),
    today = dayKey(now, timeZone);
  return due < today
    ? ("overdue" as const)
    : due === today
      ? ("today" as const)
      : ("upcoming" as const);
}
export type AnswerRecord = {
  /** CTB chapter, or the module number in any other track. */
  chapter: number;
  track?: ReviewTrack;
  origin?: "official" | "generated";
  subject: string;
  correct: boolean;
  at: string;
};
const pct = (c: number, t: number) => (t ? Math.round((c / t) * 100) : 0);
export function diagnose(records: AnswerRecord[], timeZone = "America/Sao_Paulo") {
  const correct = records.filter((r) => r.correct).length;
  const group = (key: (r: AnswerRecord) => string) => {
    const map = new Map<string, { total: number; correct: number }>();
    for (const r of records) {
      const k = key(r),
        g = map.get(k) ?? { total: 0, correct: 0 };
      g.total++;
      if (r.correct) g.correct++;
      map.set(k, g);
    }
    return [...map].map(([name, g]) => ({ name, ...g, accuracy: pct(g.correct, g.total) }));
  };
  // CTB chapters keep their plain number as key; every other unit is "<track>:N", so module N of
  // one track never merges with chapter N or with module N of another track.
  const byChapter = group((r) =>
    !r.track || r.track === "ctb" ? String(r.chapter) : `${r.track}:${r.chapter}`,
  )
    .map((g) => {
      const [t, n] = g.name.includes(":") ? g.name.split(":") : ["ctb", g.name];
      return { ...g, track: reviewTrack(t), number: Number(n) };
    })
    .sort(
      (a, b) =>
        REVIEW_TRACKS.indexOf(a.track) - REVIEW_TRACKS.indexOf(b.track) || a.number - b.number,
    );
  // One subtotal per track, in the same order, for the diagnosis headers.
  const byTrack = REVIEW_TRACKS.flatMap((track) => {
    const rows = byChapter.filter((c) => c.track === track);
    if (!rows.length) return [];
    const total = rows.reduce((n, c) => n + c.total, 0),
      right = rows.reduce((n, c) => n + c.correct, 0);
    return [{ track, total, correct: right, accuracy: pct(right, total), units: rows }];
  });
  const bySubject = group((r) => r.subject || "Assunto não informado").sort(
    (a, b) => a.accuracy - b.accuracy || b.total - a.total,
  );
  let runC = 0,
    runT = 0;
  const history = group((r) => dayKey(new Date(r.at), timeZone))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((d) => {
      runC += d.correct;
      runT += d.total;
      return { ...d, cumulative: pct(runC, runT) };
    });
  const weakest = bySubject.filter((s) => s.accuracy < 60).slice(0, 5);
  const accuracy = pct(correct, records.length);
  return {
    total: records.length,
    correct,
    wrong: records.length - correct,
    accuracy,
    level: classify(accuracy),
    byOrigin: group((r) => r.origin ?? "generated"),
    byChapter,
    byTrack,
    bySubject,
    history,
    weakest,
  };
}
/**
 * The review is the lesson's own quick summary: its "##" sections for the exam overview
 * (Raio-X / Alerta da Banca), the Síntese Relâmpago and the Radar de Pegadinhas, kept as Markdown.
 * Any part the lesson lacks comes back as "".
 */
export function extractReviewSections(markdown: string) {
  const parts = lessonTextOnly(markdown)
    .split(/^(?=##\s)/m)
    .map((part) => {
      const [heading = "", ...body] = part.split("\n");
      return { heading: heading.replace(/^##\s+/, "").trim(), body: body.join("\n").trim() };
    })
    .filter((part) => part.body);
  const find = (re: RegExp) => parts.find((part) => re.test(part.heading))?.body ?? "";
  return {
    overview: find(/raio-x|alerta da banca/i),
    summary: find(/s[ií]ntese|resumo/i),
    traps: find(/pegadinha|aten[çc][ãa]o\s+ce(bra)?spe/i),
  };
}
/** Pulls "Atenção CESPE" traps and key-rule lines out of a generated lesson. */
export function extractReviewPoints(markdown: string) {
  markdown = lessonTextOnly(markdown);
  const traps: string[] = [],
    rules: string[] = [];
  let mode: "trap" | "rule" | null = null;
  for (const raw of markdown.split("\n")) {
    const line = raw.trim();
    if (/^#{1,6}\s/.test(line) || /^\*\*[^*]+\*\*:?$/.test(line)) {
      mode = /aten[çc][ãa]o\s+ces?pe|pegadinha/i.test(line)
        ? "trap"
        : /regra traduzida|base legal|resumo|pontos/i.test(line)
          ? "rule"
          : null;
      continue;
    }
    const inline = line.match(/^(?:[-*]\s*)?\*\*(Atenção CESPE|Pegadinha)[^*]*\*\*:?\s*(.+)/i);
    if (inline?.[2]) {
      traps.push(inline[2]);
      continue;
    }
    // A list marker needs a following space, so "**CTB, Art. 1º:**" keeps both asterisks of its bold.
    const text = line.replace(/^(?:[-*>]\s+|\d+\.\s+)/, "").trim();
    if (!text || text.startsWith("|")) continue;
    if (mode === "trap") traps.push(text);
    else if (mode === "rule") rules.push(text);
  }
  return { traps: traps.slice(0, 12), rules: rules.slice(0, 12) };
}
