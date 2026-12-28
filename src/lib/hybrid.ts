import { z } from "zod";
import { splitArticles } from "./study";
import { BLOCK_SIZE, type Level } from "./learning";
export type Origin = "official" | "generated";
export const originLabel = (origin: string) =>
  origin === "generated" ? "Inédita — Estilo CEBRASPE" : "Oficial — CEBRASPE";
export const missingQuestions = (official: number) =>
  Math.max(0, BLOCK_SIZE - Math.min(BLOCK_SIZE, Math.max(0, official)));
/** A block may hold fewer than 20 items when no more could be found; every item must be answered. */
export const canFinishHybrid = (total: number, answered: number) =>
  total > 0 && total <= BLOCK_SIZE && answered === total;
export const normalizeLegal = (text: string) =>
  text.normalize("NFKC").replace(/[*_`]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
export const fingerprint = (text: string) =>
  normalizeLegal(text.replace(/<[^>]*>/g, " ")).replace(/[^\p{L}\p{N}]/gu, "");
const cleanLegal = (text: string) =>
  normalizeLegal(
    text
      .replace(/\\([\\`*_{}[\]()#+\-.!])/g, "$1") // Markdown escapes such as "1\."
      .replace(/\([^)]*\)/g, "")
      .replace(/\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/[º°]/g, ""),
  );
/**
 * Keeps only the saved articles whose every paragraph appears in the same official article.
 * Divergent or unmatched articles are left out (never used as evidence); the chapter is refused
 * only when no article could be confirmed.
 */
export function verifyChapterSource(source: string, officialSource: string) {
  const officialArticles = splitArticles(officialSource);
  const saved = splitArticles(source);
  if (!saved.length) throw new Error("Nenhum artigo encontrado no capítulo salvo.");
  const verified: { saved: string; official: string }[] = [];
  const skipped: string[] = [];
  for (const article of saved) {
    const official = officialArticles.find((a) => a.id.toUpperCase() === article.id.toUpperCase());
    const reference = official ? cleanLegal(official.text) : "";
    const paragraphs = article.text
      .split(/\n\s*\n/)
      .map(cleanLegal)
      .filter((line) => line && !line.startsWith("#"));
    if (!official || paragraphs.some((line) => !reference.includes(line))) skipped.push(article.id);
    else verified.push({ saved: article.text, official: official.text });
  }
  if (!verified.length)
    throw new Error(
      "O CTB salvo diverge da fonte oficial, por isso nenhuma questão inédita foi gerada. Suas aulas e respostas foram preservadas.",
    );
  return {
    saved: verified.map((a) => a.saved).join("\n\n"),
    official: verified.map((a) => a.official).join("\n\n"),
    skipped,
  };
}
export const checkedChapterSource = (source: string, officialSource: string) =>
  verifyChapterSource(source, officialSource).official;
export const generatedSchema = z.object({
  statement: z.string().min(40).max(1600),
  is_correct: z.boolean(),
  legal_basis: z.string().min(10).max(600),
  detailed_explanation: z.string().min(250).max(6000),
  article_ids: z.array(z.string()).min(1).max(5),
  source_quotes: z.array(z.string().min(25).max(2000)).min(1).max(5),
  level: z.enum(["facil", "medio", "dificil"]),
  subject: z.string().min(1),
});
export type GeneratedItem = z.infer<typeof generatedSchema>;
/** Deterministic checks precede a separate semantic/legal model review. */
export function validateGenerated(
  value: unknown,
  source: string,
  officialSource: string,
  subject: string,
  level: Level,
  existing: string[],
) {
  const q = generatedSchema.parse(value);
  if (q.level !== level || q.subject !== subject)
    throw new Error("Questão fora do assunto ou nível solicitado.");
  if (/[<>$]/.test(q.statement + q.legal_basis + q.detailed_explanation))
    throw new Error("Formatação inválida.");
  if (q.detailed_explanation.split(/\n\s*\n/).filter(Boolean).length < 4)
    throw new Error("Comentário insuficiente.");
  const articles = splitArticles(source);
  const cited = [...q.legal_basis.matchAll(/art(?:igo)?\.?\s*(\d+(?:-[A-Z]+)?)/gi)].map((m) =>
    m[1]?.toUpperCase(),
  );
  if (
    !cited.length ||
    cited.some((id) => !id || !q.article_ids.includes(id)) ||
    q.article_ids.some((id) => !cited.includes(id))
  )
    throw new Error("Artigo citado não identificado.");
  const selected = q.article_ids.map((id) => articles.find((a) => a.id.toUpperCase() === id));
  if (selected.some((a) => !a)) throw new Error("Artigo não pertence ao capítulo.");
  const legal = normalizeLegal(officialSource);
  for (const quote of q.source_quotes) {
    const normalized = normalizeLegal(quote);
    if (
      !selected.some((a) => a && normalizeLegal(a.text).includes(normalized)) ||
      !legal.includes(normalized) ||
      /revogad[oa]|vetado/i.test(quote)
    )
      throw new Error("Fundamentação não confirmada no CTB consultado.");
  }
  const articleText = selected.map((a) => a?.text ?? "").join("\n");
  for (const paragraph of q.legal_basis.matchAll(/§\s*(\d+)/g))
    if (!new RegExp(`§\\s*${paragraph[1]}(?:[º°.]|\\s)`).test(articleText))
      throw new Error("Parágrafo não localizado.");
  if (/parágrafo único/i.test(q.legal_basis) && !/parágrafo único/i.test(articleText))
    throw new Error("Parágrafo único não localizado.");
  for (const inciso of q.legal_basis.matchAll(/inciso\s+([IVXLCDM]+)/gi))
    if (!new RegExp(`(?:^|\\n)\\s*(?:\\*\\*)?${inciso[1]}\\s*[-–—.]`, "i").test(articleText))
      throw new Error("Inciso não localizado.");
  const itemKey = fingerprint(q.statement);
  if (
    existing.some((s) => {
      if (fingerprint(s) === itemKey) return true;
      const tokens = (v: string) =>
        new Set(normalizeLegal(v.replace(/<[^>]*>/g, " ")).match(/[\p{L}\p{N}]+/gu) ?? []);
      const a = tokens(s),
        b = tokens(q.statement);
      const intersection = [...a].filter((t) => b.has(t)).length;
      return intersection / Math.max(1, new Set([...a, ...b]).size) > 0.88;
    })
  )
    throw new Error("Questão repetida.");
  return q;
}
/** No legal fields, including evidence, cross the unfinished-block boundary. */
export function hideBankKey<
  T extends {
    gabarito: string | null;
    ai_explanation: string | null;
    legal_basis: string | null;
    legislative_status_note: string | null;
    source_quotes: unknown;
    source_hash: string | null;
    source_checked_at: string | null;
  },
>(q: T) {
  return {
    ...q,
    gabarito: null,
    ai_explanation: null,
    legal_basis: null,
    legislative_status_note: null,
    source_quotes: [],
    source_hash: null,
    source_checked_at: null,
  };
}
