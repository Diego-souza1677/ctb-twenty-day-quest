import { z } from "zod";
export const QUEST_MATERIA = "Código de Trânsito Brasileiro - CTB (Lei 9.503/1997)";
export const questFilters = z.object({
  day: z.number().int().min(1).max(20),
  materia: z.string().min(1).max(200).default(QUEST_MATERIA),
  assunto: z.string().max(200).default(""),
  prf: z.boolean().default(false),
  nextBatch: z.boolean().default(false),
});
export const officialItemSchema = z.object({
  id: z.string(),
  numero: z.union([z.string(), z.number()]).transform(String),
  enunciado: z.string(),
  textos_associados: z.array(z.string()).default([]),
  alternativas: z
    .array(
      z.object({ letra: z.string(), texto: z.string(), imagens: z.array(z.string()).default([]) }),
    )
    .default([]),
  provas: z
    .array(
      z.object({
        orgao: z.string().default(""),
        cargo: z.string().default(""),
        ano: z.union([z.string(), z.number()]).transform(String),
        banca: z.string().default(""),
        alternative_type: z.string().optional(),
      }),
    )
    .default([]),
  classificacao: z.object({ materia: z.string().default(""), assunto: z.string().default("") }),
  anexos: z.array(z.string()).default([]),
  tipo: z.string().default(""),
  anulada: z.boolean().default(false),
});
export function isTrueFalse(item: z.infer<typeof officialItemSchema>) {
  return (
    !item.anulada &&
    (item.provas.some((p) => p.alternative_type === "CERTO_ERRADO") ||
      (item.alternativas.some((a) => a.letra === "C") &&
        item.alternativas.some((a) => a.letra === "E")))
  );
}
export function safeImageUrl(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}
export function filterIdentity(
  filters: z.infer<typeof questFilters>,
  chapterId: string,
  year?: string,
) {
  return JSON.stringify([
    chapterId,
    filters.materia,
    filters.assunto,
    filters.prf,
    "CESPE CEBRASPE",
    year ?? "recent-2026-2024",
  ]);
}
export function practiceCount(official: number, generated: number) {
  return official + generated;
}

export const RECENT_EXAM_YEARS = ["2026", "2025", "2024"];
export function recentExam(item: z.infer<typeof officialItemSchema>, year: string) {
  return (
    isTrueFalse(item) &&
    RECENT_EXAM_YEARS.includes(year) &&
    item.provas.some((p) => p.ano === year && /CEBRASPE/i.test(p.banca))
  );
}
export const legislativeReviewSchema = z.object({
  legal_basis: z.string().min(10),
  commentary_lines: z.array(z.string().min(30)).min(4).max(8),
  status: z.enum(["current", "outdated", "unverified"]),
  legislative_status_note: z.string().min(30),
  source_quotes: z.array(z.string().min(20)).max(5),
});
export function validateLegislativeReview(value: unknown, source: string) {
  const review = legislativeReviewSchema.parse(value);
  if (JSON.stringify(review).includes("$")) throw new Error("Invalid commentary formatting");
  const normalize = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();
  const grounded =
    review.source_quotes.length > 0 &&
    review.source_quotes.every((q) => normalize(source).includes(normalize(q)));
  if (review.status !== "unverified" && (!grounded || !/art\.?\s*\d/i.test(review.legal_basis)))
    throw new Error("Ungrounded legislative review");
  return {
    legal_basis: review.legal_basis,
    ai_explanation: review.commentary_lines.join("\n\n"),
    is_outdated: review.status === "outdated",
    legislative_audit_status: review.status,
    legislative_status_note: review.legislative_status_note,
  };
}
export function reviewLabel(status: string, isOutdated: boolean) {
  return isOutdated
    ? "Atenção: regra possivelmente desatualizada"
    : status === "current"
      ? "Compatível com o CTB consultado · revisão por IA"
      : status === "unverified"
        ? "Vigência não confirmada"
        : "Revisão legislativa pendente";
}
export function sameLegalEdition(saved: string, consolidated: string) {
  return saved === consolidated;
}
