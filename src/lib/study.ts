import type { Database } from "@/integrations/supabase/types";
/**
 * Chapter fields the study screens use. The raw CTB text (hundreds of KB per student) stays on
 * the server, read only by the functions that need it.
 */
export const CHAPTER_COLUMNS = "id,user_id,day_number,roman_numeral,title,article_range,status";
export type Chapter = Omit<
  Database["public"]["Tables"]["ctb_chapters"]["Row"],
  "raw_markdown_text"
>;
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
/**
 * lessons.roteiro_audio and lessons.audio_url exist in the database but not yet in the
 * generated src/integrations/supabase/types.ts. Use this for updates that write them; drop it
 * once Lovable regenerates the types.
 */
export type LessonUpdate = Database["public"]["Tables"]["lessons"]["Update"];
export function lessonUpdate(
  values: LessonUpdate & { roteiro_audio?: string; audio_url?: string | null },
) {
  return values as LessonUpdate;
}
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
  // "Art. 7º-A" (ordinal before the suffix) and "Art. 67-A" both yield the id "7-A" / "67-A".
  const matches = [
    ...text.matchAll(/^\s*(?:\*\*)?Art\.?\s*(\d+)[º°]?(-[A-Z]+)?[º°.]?(?:\*\*)?/gim),
  ];
  return matches.map((m, i) => ({
    id: `${m[1] ?? ""}${(m[2] ?? "").toUpperCase()}`,
    text: text.slice(m.index, matches[i + 1]?.index ?? text.length).trim(),
  }));
}
export function articleBatches(text: string) {
  const articles = splitArticles(text);
  return Array.from({ length: Math.ceil(articles.length / 5) }, (_, i) =>
    articles.slice(i * 5, i * 5 + 5),
  );
}
/** The noun agreeing with a count: plural(1, "questão", "questões") is "questão". */
export function plural(count: number, one: string, many: string) {
  return count === 1 ? one : many;
}
/** The count and its noun: countLabel(1, "acerto", "acertos") is "1 acerto". */
export function countLabel(count: number, one: string, many: string) {
  return `${count} ${plural(count, one, many)}`;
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

/** Separate the highlighted legal basis so every lesson can present it after its maps. */
export function extractBankFocus(text: string) {
  const heading =
    /^##[ \t]+(?:Base Legal Destacada[ \t]*\((?:CTB[ \t]*\+[ \t]*Resoluções CONTRAN|Resoluções CONTRAN[ \t]*\+[ \t]*CTB)\)|O que a banca mais cobra)[ \t]*$/im.exec(
      text,
    );
  if (!heading) return { content: text, bankFocus: null as string | null };
  const bodyStart = heading.index + heading[0].length;
  const remaining = text.slice(bodyStart);
  const nextSection = /^(?:##[ \t]+|[ \t]*:::mindmap\b)/m.exec(remaining);
  const bodyEnd = nextSection?.index ?? remaining.length;
  const bankFocus = remaining.slice(0, bodyEnd).trim();
  return {
    content: `${text.slice(0, heading.index)}${remaining.slice(bodyEnd)}`.trim(),
    bankFocus: bankFocus || null,
  };
}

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
    .replace(/^[ \t]+$\n?/gm, "")
    .replace(/\r?\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export type PodcastSpeaker = "prof" | "aluno";

export type PodcastTurn = {
  speaker: PodcastSpeaker;
  text: string;
};

const PODCAST_TAG_PATTERN = /\[\s*(PROF|ALUNO)\s*\]\s*:?/gi;

/** Remove [PROF]: / [ALUNO]: speaker tags so they are never read aloud or shown as captions. */
export function stripPodcastTags(text: string) {
  return text
    .replace(PODCAST_TAG_PATTERN, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Split a podcast-style audio script into speaker turns.
 * Accepts tags at line start or inline ("... [ALUNO]: ..."); text before the first tag
 * and legacy scripts without any tag are attributed to the professor.
 */
export function parsePodcastScript(text: string): PodcastTurn[] {
  const clean = sanitizeAudioScript(text);
  if (!clean) return [];
  const turns: PodcastTurn[] = [];
  const push = (speaker: PodcastSpeaker, raw: string) => {
    const body = raw.replace(/\s+/g, " ").trim();
    if (!body) return;
    const last = turns[turns.length - 1];
    if (last && last.speaker === speaker) last.text = `${last.text} ${body}`;
    else turns.push({ speaker, text: body });
  };

  let speaker: PodcastSpeaker = "prof";
  let cursor = 0;
  for (const match of clean.matchAll(PODCAST_TAG_PATTERN)) {
    push(speaker, clean.slice(cursor, match.index));
    speaker = match[1]!.toUpperCase() === "ALUNO" ? "aluno" : "prof";
    cursor = (match.index ?? 0) + match[0].length;
  }
  push(speaker, clean.slice(cursor));
  return turns;
}

/**
 * Sanitize an audio script and, when it is a podcast, rewrite it as one
 * "[PROF]: ..." / "[ALUNO]: ..." line per fala. Legacy scripts are returned sanitized.
 */
export function normalizeAudioScript(text: string) {
  const clean = sanitizeAudioScript(text);
  if (!isPodcastScript(clean)) return clean;
  return parsePodcastScript(clean)
    .map((t) => `[${t.speaker === "prof" ? "PROF" : "ALUNO"}]: ${t.text}`)
    .join("\n");
}

/** Whether a script uses the two-host podcast format. */
export function isPodcastScript(text: string) {
  return /\[\s*(PROF|ALUNO)\s*\]\s*:?/i.test(text);
}

/** Estimate spoken duration in seconds for Brazilian Portuguese (~140 wpm at 1x). */
export function estimateAudioDurationSeconds(text: string) {
  const words = stripPodcastTags(sanitizeAudioScript(text)).split(/\s+/).filter(Boolean).length;
  if (!words) return 0;
  return Math.max(15, Math.round((words / 140) * 60));
}

/** One status for a chapter everywhere (overview, schedule, lesson list, sidebar). */
export type ChapterStatus = "completed" | "in_progress" | "pending";
export const CHAPTER_STATUS_LABEL: Record<ChapterStatus, string> = {
  completed: "Concluído",
  in_progress: "Em estudo",
  pending: "A estudar",
};
export function chapterStatus(chapter: Pick<Chapter, "status">): ChapterStatus {
  return chapter.status === "completed" || chapter.status === "in_progress"
    ? chapter.status
    : "pending";
}
/** The first chapter not yet completed (the student's next step). */
export function nextChapter<T extends Pick<Chapter, "status">>(chapters: T[]): T | undefined {
  return chapters.find((c) => chapterStatus(c) !== "completed") ?? chapters[0];
}

function romanToNumber(roman: string) {
  const values: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };
  let total = 0;
  for (let i = 0; i < roman.length; i++) {
    const current = values[roman[i]!] ?? 0;
    const next = values[roman[i + 1] ?? ""] ?? 0;
    total += current < next ? -current : current;
  }
  return total;
}
/** Display label for a Quest subject; the exact value is still what is sent to the API. */
export function subjectLabel(subject: string) {
  return subject.replace(/\bDos Registro\b/g, "Do Registro");
}
/** Chapter subjects in CTB order (I, II, III, III-A, IV…), other subjects (e.g. Anexo I) last. */
export function sortSubjects(subjects: string[]) {
  const key = (subject: string) => {
    const m = /^cap[íi]tulo\s+([IVXL]+)(?:-([A-Z]))?\s*-/i.exec(subject);
    return m ? ([romanToNumber(m[1]!.toUpperCase()), (m[2] ?? "").toUpperCase()] as const) : null;
  };
  return [...subjects].sort((a, b) => {
    const ka = key(a),
      kb = key(b);
    if (ka && kb) return ka[0] - kb[0] || ka[1].localeCompare(kb[1]);
    if (ka) return -1;
    if (kb) return 1;
    return a.localeCompare(b, "pt-BR");
  });
}
