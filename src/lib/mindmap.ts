import { z } from "zod";

const words = (max: number, chars = max * 12) =>
  z
    .string()
    .trim()
    .min(1)
    .max(chars)
    .refine((s) => s.split(/\s+/).length <= max);
export const mindmapSchema = z.object({
  title: z.string().trim().min(3).max(120),
  article_ids: z
    .array(z.string().regex(/^\d+(?:-[A-Z]+)?$/))
    .min(1)
    .max(5)
    .optional(),
  central_node: z.object({
    label: words(7, 60),
    icon_name: z.string().max(40),
    subtitle: words(12, 90),
  }),
  branches: z
    .array(
      z.object({
        color: z.enum(["navy", "gold", "emerald", "crimson", "sky"]),
        icon: z.string().max(40),
        title: words(4),
        mnemonic_hook: words(14, 100),
        leaves: z.array(words(8)).min(2).max(4),
      }),
    )
    .min(3)
    .max(6),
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
