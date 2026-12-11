import { z } from "zod";
export const QUEST_MATERIA = "Código de Trânsito Brasileiro - CTB (Lei 9.503/1997)";
export const questFilters = z.object({
  day: z.number().int().min(1).max(20),
  materia: z.string().min(1).max(200).default(QUEST_MATERIA),
  assunto: z.string().max(200).default(""),
  prf: z.boolean().default(false),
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
export function filterIdentity(filters: z.infer<typeof questFilters>, chapterId: string) {
  return JSON.stringify([
    chapterId,
    filters.materia,
    filters.assunto,
    filters.prf,
    "CESPE CEBRASPE",
  ]);
}
export function practiceCount(official: number, generated: number) {
  return official + generated;
}
