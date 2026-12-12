import { z } from "zod";

const words = (max: number, chars = max * 12) =>
  z
    .string()
    .trim()
    .min(1)
    .max(chars)
    .refine((s) => s.split(/\s+/).length <= max);
export const mapCategories = {
  concept: "CONCEITO",
  rule: "REGRA GERAL",
  exception: "EXCEÇÃO",
  condition: "CONDIÇÃO",
  deadline: "PRAZO",
  competence: "COMPETÊNCIA",
  example: "EXEMPLO PRÁTICO",
  attention: "ATENÇÃO",
  trap: "PEGADINHA CEBRASPE",
  difference: "DIFERENÇA ENTRE CONCEITOS",
} as const;
export const mapPointSchema = z.object({
  category: z.enum(["concept", "rule", "exception", "condition", "deadline", "competence", "example", "attention", "trap", "difference"]),
  text: z.string().trim().min(15).max(650),
  reference: z.string().trim().min(6).max(120),
  article_id: z.string().regex(/^\d+(?:-[A-Z]+)?$/),
  source_quote: z.string().trim().min(15).max(700),
  source_type: z.enum(["law", "lesson"]),
});
export type MapPoint = z.infer<typeof mapPointSchema>;
export const mindmapSchema = z.object({
  version: z.literal(2).optional(),
  quality: z.object({ source_hash: z.string().length(64), reviewed_at: z.string(), review: z.literal("ai-assisted") }).optional(),
  title: z.string().trim().min(3).max(120),
  article_ids: z
    .array(z.string().regex(/^\d+(?:-[A-Z]+)?$/))
    .min(1)
    .max(5)
    .optional(),
  central_node: z.object({
    label: words(12, 100),
    icon_name: z.string().max(40),
    subtitle: words(24, 180),
  }),
  branches: z
    .array(
      z.object({
        color: z.enum(["navy", "gold", "emerald", "crimson", "sky"]),
        icon: z.string().max(40),
        title: words(12, 100),
        mnemonic_hook: words(35, 250),
        leaves: z.array(z.string().trim().min(1).max(650)).max(12),
        subbranches: z.array(z.object({
          title: words(16, 140),
          points: z.array(mapPointSchema).min(1).max(12),
        })).min(1).max(12).optional(),
      }),
    )
    .min(1)
    .max(24),
}).superRefine((map, ctx) => {
  if (map.version === 2 && (!map.article_ids?.length || map.branches.some((b) => !b.subbranches?.length || b.leaves.length))) {
    ctx.addIssue({ code: "custom", message: "Deep maps require referenced subbranches, not legacy leaves." });
  }
  if (map.version !== 2 && map.branches.some((b) => b.leaves.length < 2)) {
    ctx.addIssue({ code: "custom", message: "Legacy branches require at least two leaves." });
  }
});
export type MindMap = z.infer<typeof mindmapSchema>;
export type LessonPart =
  { kind: "markdown"; text: string } | { kind: "mindmap"; map: MindMap } | { kind: "invalid" };

/** Consume invalid/unclosed directives too: raw model JSON must never reach a reader. */
export function parseLesson(text: string): LessonPart[] {
  const parts: LessonPart[] = [];
  const pattern = /^[ \t]*:::mindmap[^\n]*\n([\s\S]*?)(?:^[ \t]*:::[ \t]*(?:\n|$)|$(?![\s\S]))/gm;
  let start = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > start) parts.push({ kind: "markdown", text: text.slice(start, index) });
    try {
      const json = (match[1] ?? "")
        .trim()
        .replace(/^```(?:json)?\s*\n?/, "")
        .replace(/\n?```$/, "");
      parts.push({ kind: "mindmap", map: mindmapSchema.parse(JSON.parse(json)) });
    } catch {
      parts.push({ kind: "invalid" });
    }
    start = index + match[0].length;
  }
  if (start < text.length) parts.push({ kind: "markdown", text: text.slice(start) });
  return parts;
}
export function lessonMaps(text: string) {
  return parseLesson(text).flatMap((p) => (p.kind === "mindmap" ? [p.map] : []));
}
export function serializeMindMaps(maps: MindMap[]) {
  return maps
    .map((map) => `\n\n:::mindmap\n${JSON.stringify(mindmapSchema.parse(map))}\n:::\n`)
    .join("");
}
export function validateMapCoverage(maps: MindMap[], ids: string[]) {
  const covered = maps.flatMap((m) => m.article_ids ?? []);
  return (
    ids.length > 0 &&
    ids.every((id) => covered.includes(id)) &&
    covered.every((id) => ids.includes(id))
  );
}
export function lessonTextOnly(text: string) {
  return parseLesson(text)
    .flatMap((p) => (p.kind === "markdown" ? [p.text] : []))
    .join("\n\n");
}
/** Deterministic wrapping keeps SVG text printable without foreignObject or HTML. */
export function wrapMapText(text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = "";
    }
    // Split long tokens rather than clipping acronyms/identifiers.
    for (let i = 0; i < word.length; i += width) {
      const piece = word.slice(i, i + width);
      line = line ? `${line} ${piece}` : piece;
      if (i + width < word.length) {
        lines.push(line);
        line = "";
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Retrieve complete selected-lesson article explanations; never truncate a source silently. */
export function lessonArticleContext(text: string, ids: string[]) {
  const plain = lessonTextOnly(text);
  const sections = [...plain.matchAll(/^## Art\.\s*(\d+(?:-[A-Z]+)?)[^\n]*\n/gm)];
  return sections.flatMap((match, i) => {
    if (!ids.includes(match[1] ?? "")) return [];
    const start = match.index ?? 0;
    return [plain.slice(start, sections[i + 1]?.index ?? plain.length)];
  }).join("\n\n");
}

export function mapPoints(map: MindMap) {
  return map.branches.flatMap((b) => b.subbranches?.flatMap((s) => s.points) ?? []);
}
