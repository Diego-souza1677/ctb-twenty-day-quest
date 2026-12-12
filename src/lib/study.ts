import type { Database } from "@/integrations/supabase/types";
export type Chapter = Database["public"]["Tables"]["ctb_chapters"]["Row"];
export type LessonRow = {
  id: string;
  user_id: string;
  chapter_id: string;
  content_markdown: string;
  generated_at: string;
  completed_batches: number;
  total_batches: number;
  is_complete: boolean;
  diagrams: unknown;
  roteiro_audio: string;
  audio_url: string | null;
};
export type Lesson = Database["public"]["Tables"] extends { lessons: { Row: infer R } }
  ? R & { roteiro_audio?: string | null; audio_url?: string | null }
  : LessonRow;
export type Question = Database["public"]["Tables"]["cespe_questions"]["Row"];
export const CTB_URL =
  "https://raw.githubusercontent.com/ctresb/leis/main/federal/leis-ordinarias/1997/lei-9503-1997-09-23.md";
export const ROMANS = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
  "XIII",
  "XIV",
  "XV",
  "XVI",
  "XVII",
  "XVIII",
  "XIX",
  "XX",
];
export const WEEKDAYS = [
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
];
export function splitChapters(markdown: string) {
  const matches = [
    ...markdown.matchAll(/^\s*#{0,6}\s*(?:\*\*)?CAP[ÍI]TULO\s+([IVX]+)(?:-[A-Z])?\b[^\n]*/gim),
  ];
  // Supplementary chapters stay with their preceding main chapter (III-A, XI-A, XIII-A).
  const main = matches.filter((m) => !/CAP[ÍI]TULO\s+[IVX]+-[A-Z]/i.test(m[0]));
  if (main.length !== 20 || main.some((m, i) => m[1]?.toUpperCase() !== ROMANS[i]))
    throw new Error("O texto precisa conter os capítulos I a XX do CTB, na ordem correta.");
  return main.map((m, i) => ({
    day_number: i + 1,
    text: markdown.slice(m.index, main[i + 1]?.index ?? markdown.length).trim(),
  }));
}
export function splitArticles(text: string) {
  const matches = [...text.matchAll(/^\s*(?:\*\*)?Art\.?\s*(\d+(?:-[A-Z]+)?)[º°.]?(?:\*\*)?/gim)];
  return matches.map((m, i) => ({
    id: m[1] ?? "",
    text: text.slice(m.index, matches[i + 1]?.index ?? text.length).trim(),
  }));
}
export function articleBatches(text: string) {
  const articles = splitArticles(text);
  return Array.from({ length: Math.ceil(articles.length / 5) }, (_, i) =>
    articles.slice(i * 5, i * 5 + 5),
  );
}
export function scoreAnswers(
  questions: Pick<Question, "id" | "is_correct">[],
  answers: { question_id: string; answer: boolean }[],
) {
  const answered = questions.filter((q) => answers.some((a) => a.question_id === q.id));
  const correct = answered.filter(
    (q) => answers.find((a) => a.question_id === q.id)?.answer === q.is_correct,
  ).length;
  return {
    answered: answered.length,
    correct,
    accuracy: answered.length ? Math.round((correct / answered.length) * 100) : 0,
  };
}
export function studyDay(day: number) {
  return { week: Math.floor((day - 1) / 5) + 1, weekday: WEEKDAYS[(day - 1) % 5] ?? "" };
}
export type Diagram = { title: string; nodes: string[] };

/** Restore row breaks when a model flattens a Markdown table into one line. */
export function normalizeLessonMarkdown(text: string) {
  return text.replace(/^([ \t]*\|[^\n]+)$/gm, (line) =>
    /\|[ \t]+\|[ \t]*:?-{3}/.test(line) ? line.replace(/\|[ \t]+\|/g, "|\n|") : line,
  );
}

/** Strip Markdown, tables, asterisks, and currency/LaTeX delimiters for spoken TTS scripts. */
export function sanitizeAudioScript(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\|[^\n]*\|/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`~>$]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\r?\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** Estimate spoken duration in seconds for Brazilian Portuguese (~140 wpm at 1x). */
export function estimateAudioDurationSeconds(text: string) {
  const words = sanitizeAudioScript(text).split(/\s+/).filter(Boolean).length;
  if (!words) return 0;
  return Math.max(15, Math.round((words / 140) * 60));
}
