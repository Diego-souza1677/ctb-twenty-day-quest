/**
 * Builds the "Baixar aula em PDF" document: an A4, text-based (selectable) pdfmake definition
 * made from the same lesson Markdown, mind maps and diagrams the screen shows. Pure and
 * client-safe: rendering and download happen in lesson-pdf-download.ts.
 */
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import type { PhrasingContent, RootContent, Table } from "mdast";
import { extractBankFocus, normalizeLessonMarkdown, type Diagram } from "./study";
import { mapCategories, parseLesson, type MindMap } from "./mindmap";

/** pdfmake content node (kept loose: pdfmake ships no types). */
export type PdfNode = Record<string, unknown> | string | PdfNode[];
export type PdfDocument = Record<string, unknown> & { content: PdfNode[] };

export type PdfQuestion = {
  label: string;
  statement: string;
  correct: boolean;
  legalBasis: string | null;
  explanation: string | null;
  note?: string | null;
  official?: boolean;
};
export type PdfLesson = {
  /** "CTB · Lei nº 9.503/1997", "Resoluções CONTRAN", "Direito Administrativo". */
  trackLabel: string;
  /** "Dia 02 · Capítulo II" or "Módulo 01". */
  unitLabel: string;
  title: string;
  /** Articles, resolutions or laws covered. */
  reference: string;
  markdown: string;
  diagrams: Diagram[];
  questions: PdfQuestion[];
  generatedAt: Date;
};

const COLOR = {
  primary: "#2a4597",
  text: "#1f2a3d",
  muted: "#5b6578",
  border: "#d6dbe6",
  soft: "#f2f5fb",
  example: "#e8f4ee",
  exampleText: "#155e3b",
  trap: "#fbeceb",
  trapText: "#9b1c1c",
};
const BRANCH: Record<MindMap["branches"][number]["color"], string> = {
  navy: "#1e3a8a",
  gold: "#8a5a00",
  emerald: "#047857",
  crimson: "#b91c1c",
  sky: "#0369a1",
};

/**
 * The embedded font (Roboto) has no arrows, check marks or emoji: arrows become "»"/"«",
 * check marks a bullet, and pictographs are dropped, so no character prints as a blank box.
 */
export function pdfText(text: string) {
  return text
    .replace(/[→⇒➔➜⟶⟹]/gu, "»")
    .replace(/[←⇐⟵]/gu, "«")
    .replace(/[↑↓↔⇔]/gu, "·")
    .replace(/[✓✔☑]/gu, "•")
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\u00A0/g, " ")
    .replace(/[ \t]{2,}/g, " ");
}
const plain = (text: string) =>
  pdfText(
    text
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|li|div)>/gi, "\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'"),
  ).trim();

function inline(nodes: PhrasingContent[], style: Record<string, unknown> = {}): PdfNode[] {
  return nodes.flatMap((n): PdfNode[] => {
    switch (n.type) {
      case "text":
        return [{ text: pdfText(n.value), ...style }];
      case "strong":
        return inline(n.children, { ...style, bold: true });
      case "emphasis":
        return inline(n.children, { ...style, italics: true });
      case "delete":
        return inline(n.children, { ...style, decoration: "lineThrough" });
      case "inlineCode":
        return [{ text: pdfText(n.value), ...style, background: COLOR.soft }];
      case "link":
        return inline(n.children, style);
      case "break":
        return [{ text: "\n" }];
      case "image":
        return n.alt ? [{ text: pdfText(n.alt), ...style, italics: true }] : [];
      default:
        return [];
    }
  });
}
const textOf = (nodes: PhrasingContent[]): string =>
  nodes
    .map((n) =>
      n.type === "text" || n.type === "inlineCode"
        ? n.value
        : "children" in n
          ? textOf(n.children as PhrasingContent[])
          : "",
    )
    .join("");
const calloutOf = (text: string) => {
  const t = text.trim().toLowerCase();
  if (t.startsWith("exemplo prático")) return "example" as const;
  if (t.startsWith("atenção cespe") || t.startsWith("atenção cebraspe")) return "trap" as const;
  return null;
};
function box(content: PdfNode[], fill: string, border = COLOR.border): PdfNode {
  return {
    table: { widths: ["*"], body: [[{ stack: content, margin: [8, 6, 8, 6] }]] },
    layout: {
      fillColor: () => fill,
      hLineColor: () => border,
      vLineColor: () => border,
      hLineWidth: () => 0.8,
      vLineWidth: () => 0.8,
    },
    margin: [0, 4, 0, 8],
    // Boxes never split across pages (pdfmake breaks them only if taller than a page).
    unbreakable: true,
  };
}
function table(node: Table): PdfNode {
  const rows = node.children.map((row) =>
    row.children.map((cell) => inline(cell.children as PhrasingContent[])),
  );
  const columns = Math.max(...rows.map((r) => r.length));
  const body = rows.map((row, i) =>
    Array.from({ length: columns }, (_, c) => ({
      text: row[c] ?? "",
      bold: i === 0,
      color: i === 0 ? COLOR.primary : COLOR.text,
      fillColor: i === 0 ? COLOR.soft : null,
      fontSize: 8.5,
      margin: [3, 3, 3, 3],
    })),
  );
  return {
    table: {
      widths: Array.from({ length: columns }, () => "*"),
      body,
      // Long tables repeat their header row; a row never splits and the header never sits
      // alone at the foot of a page.
      headerRows: 1,
      keepWithHeaderRows: 1,
      dontBreakRows: true,
    },
    layout: {
      hLineColor: () => COLOR.border,
      vLineColor: () => COLOR.border,
      hLineWidth: () => 0.6,
      vLineWidth: () => 0.6,
    },
    margin: [0, 4, 0, 10],
  };
}
function blocks(nodes: RootContent[], depth = 0): PdfNode[] {
  return nodes.flatMap((n): PdfNode[] => {
    switch (n.type) {
      case "heading": {
        if (n.depth === 1) return []; // The cover carries the lesson title.
        const callout = calloutOf(textOf(n.children));
        return [
          {
            text: inline(n.children),
            style: n.depth === 2 ? "h2" : n.depth === 3 ? "h3" : "h4",
            ...(callout === "example" ? { color: COLOR.exampleText } : {}),
            ...(callout === "trap" ? { color: COLOR.trapText } : {}),
            headlineLevel: n.depth,
          },
        ];
      }
      case "paragraph": {
        const callout = calloutOf(textOf(n.children));
        const paragraph = { text: inline(n.children), style: "p" };
        if (callout === "example") return [box([paragraph], COLOR.example)];
        if (callout === "trap") return [box([paragraph], COLOR.trap)];
        return [paragraph];
      }
      case "list": {
        const items = n.children.map((item) => ({ stack: blocks(item.children, depth + 1) }));
        return [
          {
            [n.ordered ? "ol" : "ul"]: items,
            margin: [depth ? 0 : 4, 0, 0, 6],
            ...(n.ordered && n.start && n.start !== 1 ? { start: n.start } : {}),
          },
        ];
      }
      case "table":
        return [table(n)];
      case "blockquote":
        return [box(blocks(n.children, depth), COLOR.soft)];
      case "code":
        return [box([{ text: pdfText(n.value), fontSize: 8.5 }], COLOR.soft)];
      case "thematicBreak":
        return [
          {
            canvas: [
              {
                type: "line",
                x1: 0,
                y1: 0,
                x2: 499,
                y2: 0,
                lineWidth: 0.6,
                lineColor: COLOR.border,
              },
            ],
            margin: [0, 6, 0, 10],
          },
        ];
      default:
        return [];
    }
  });
}
export function markdownToPdf(markdown: string): PdfNode[] {
  const tree = fromMarkdown(normalizeLessonMarkdown(markdown), {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  });
  return blocks(tree.children);
}

/** Size of a map, to choose a card grid (fits) or a hierarchical list (too long for cards). */
const mapChars = (b: MindMap["branches"][number]) =>
  b.title.length +
  b.mnemonic_hook.length +
  b.leaves.join("").length +
  (b.subbranches ?? []).reduce(
    (n, s) => n + s.title.length + s.points.reduce((m, p) => m + p.text.length + 40, 0),
    0,
  );
function branchStack(b: MindMap["branches"][number]): PdfNode[] {
  const color = BRANCH[b.color];
  return [
    { text: pdfText(b.title), bold: true, color, fontSize: 11, margin: [0, 0, 0, 2] },
    { text: pdfText(b.mnemonic_hook), italics: true, color: COLOR.muted, fontSize: 8.5 },
    ...(b.leaves.length
      ? [{ ul: b.leaves.map((l) => ({ text: pdfText(l), fontSize: 9 })), margin: [0, 4, 0, 0] }]
      : []),
    ...(b.subbranches ?? []).flatMap((s): PdfNode[] => [
      { text: pdfText(s.title), bold: true, fontSize: 9.5, margin: [0, 5, 0, 2] },
      {
        ul: s.points.map((p) => ({
          text: [
            { text: `${mapCategories[p.category]}: `, bold: true, color },
            pdfText(p.text),
            { text: ` (${pdfText(p.reference)})`, color: COLOR.muted },
          ],
          fontSize: 8.5,
        })),
      },
    ]),
  ];
}
/** A mind map on its own landscape page(s): branch cards, or a hierarchical list if long. */
function mindMap(map: MindMap, index: number): PdfNode[] {
  const header: PdfNode[] = [
    { text: `Mapa mental ${index + 1}`, style: "eyebrow" },
    { text: pdfText(map.title), style: "h2", margin: [0, 0, 0, 6] },
    box(
      [
        { text: pdfText(map.central_node.label), bold: true, fontSize: 12, color: COLOR.primary },
        { text: pdfText(map.central_node.subtitle), color: COLOR.muted, fontSize: 9 },
      ],
      COLOR.soft,
    ),
  ];
  const cardsFit = map.branches.every((b) => mapChars(b) < 1300);
  const body: PdfNode = cardsFit
    ? {
        table: {
          widths: ["*", "*", "*"],
          dontBreakRows: true,
          body: chunk(map.branches, 3).map((row) =>
            [0, 1, 2].map((i) =>
              row[i]
                ? {
                    stack: branchStack(row[i]),
                    margin: [6, 6, 6, 6],
                    fillColor: "#ffffff",
                  }
                : { text: "", border: [false, false, false, false] },
            ),
          ),
        },
        layout: {
          hLineColor: () => COLOR.border,
          vLineColor: () => COLOR.border,
          hLineWidth: () => 0.6,
          vLineWidth: () => 0.6,
          paddingTop: () => 2,
          paddingBottom: () => 2,
        },
      }
    : {
        stack: map.branches.map((b) => ({
          stack: branchStack(b),
          margin: [0, 6, 0, 6],
          unbreakable: mapChars(b) < 1800,
        })),
      };
  return [{ stack: [...header, body], pageBreak: "before", pageOrientation: "landscape" }];
}
const chunk = <T>(items: T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, i * size + size),
  );

function diagramsSection(diagrams: Diagram[]): PdfNode[] {
  if (!diagrams.length) return [];
  return [
    { text: "Fluxogramas", style: "h2", headlineLevel: 2 },
    ...diagrams.map((d) =>
      box(
        [
          { text: pdfText(d.title), bold: true, color: COLOR.primary, margin: [0, 0, 0, 4] },
          ...d.nodes.flatMap((node, i): PdfNode[] => [
            {
              table: { widths: ["*"], body: [[{ text: pdfText(node), margin: [6, 3, 6, 3] }]] },
              layout: {
                hLineColor: () => COLOR.border,
                vLineColor: () => COLOR.border,
                hLineWidth: () => 0.6,
                vLineWidth: () => 0.6,
              },
            },
            ...(i < d.nodes.length - 1
              ? [
                  {
                    // Drawn arrow: the embedded font has no arrow glyph.
                    canvas: [
                      {
                        type: "polyline",
                        closePath: true,
                        color: COLOR.primary,
                        points: [
                          { x: 0, y: 0 },
                          { x: 8, y: 0 },
                          { x: 4, y: 6 },
                        ],
                      },
                    ],
                    alignment: "center",
                    margin: [0, 2, 0, 2],
                  },
                ]
              : []),
          ]),
        ],
        "#ffffff",
      ),
    ),
  ];
}
function quizSections(questions: PdfQuestion[]): PdfNode[] {
  if (!questions.length) return [];
  const paragraphs = (text: string | null) =>
    (text ?? "")
      .split(/\n\s*\n/)
      .map(plain)
      .filter(Boolean)
      .map((t) => ({ text: t, style: "p" }));
  return [
    { text: "Simulado · Certo ou Errado", style: "h2", pageBreak: "before" },
    {
      text: "Responda antes de consultar o gabarito comentado, na página seguinte.",
      style: "muted",
      margin: [0, 0, 0, 8],
    },
    ...questions.map((q) => ({
      stack: [
        { text: q.label, bold: true, color: COLOR.primary, margin: [0, 0, 0, 2] },
        { text: plain(q.statement), style: "p" },
        { text: "(   ) Certo      (   ) Errado", color: COLOR.muted, margin: [0, 0, 0, 10] },
      ],
      unbreakable: true,
    })),
    { text: "Gabarito comentado", style: "h2", pageBreak: "before" },
    ...questions.map((q) => ({
      stack: [
        {
          text: [
            { text: `${q.label} · `, bold: true },
            {
              text: q.correct ? "CERTO" : "ERRADO",
              bold: true,
              color: q.correct ? COLOR.exampleText : COLOR.trapText,
            },
          ],
          margin: [0, 0, 0, 2],
        },
        ...(q.legalBasis
          ? [{ text: [{ text: "Base legal: ", bold: true }, plain(q.legalBasis)], style: "p" }]
          : []),
        ...(q.note ? [{ text: plain(q.note), style: "muted" }] : []),
        ...paragraphs(q.explanation),
        ...(q.official
          ? [
              {
                text: "Gabarito oficial Cebraspe. Comentário SEREI-PRF, não oficial.",
                style: "muted",
              },
            ]
          : []),
        {
          canvas: [
            { type: "line", x1: 0, y1: 0, x2: 499, y2: 0, lineWidth: 0.5, lineColor: COLOR.border },
          ],
          margin: [0, 4, 0, 8],
        },
      ],
      unbreakable: true,
    })),
  ];
}

const dateLabel = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(d);

export function buildLessonPdf(lesson: PdfLesson): PdfDocument {
  const { content: lessonText, bankFocus } = extractBankFocus(lesson.markdown);
  const body: PdfNode[] = [];
  let mapIndex = 0;
  let landscape = false;
  for (const part of parseLesson(lessonText)) {
    if (part.kind === "markdown") {
      const nodes = markdownToPdf(part.text);
      if (!nodes.length) continue;
      // Back to portrait after a landscape mind map.
      if (landscape) body.push({ text: "", pageBreak: "before", pageOrientation: "portrait" });
      landscape = false;
      body.push(...nodes);
    } else if (
      part.kind === "mindmap" &&
      !(part.map.version === 2 && !part.map.quality) // Same rule as the screen.
    ) {
      body.push(...mindMap(part.map, mapIndex++));
      landscape = true;
    }
  }
  if (landscape) body.push({ text: "", pageBreak: "before", pageOrientation: "portrait" });
  body.push(...diagramsSection(lesson.diagrams));
  if (bankFocus)
    body.push(
      { text: "O que a banca mais cobra", style: "h2", headlineLevel: 2 },
      {
        text: "Artigos e resoluções mais cobrados pelo Cebraspe. Revise antes do simulado.",
        style: "muted",
        margin: [0, 0, 0, 6],
      },
      ...markdownToPdf(bankFocus),
    );
  body.push(...quizSections(lesson.questions));

  const cover: PdfNode[] = [
    { text: "SEREI-PRF", fontSize: 30, bold: true, color: COLOR.primary, margin: [0, 150, 0, 0] },
    { text: "O CAMINHO DA APROVAÇÃO", fontSize: 9, color: COLOR.muted, characterSpacing: 2 },
    {
      canvas: [{ type: "rect", x: 0, y: 0, w: 60, h: 3, color: COLOR.primary }],
      margin: [0, 26, 0, 26],
    },
    { text: pdfText(`${lesson.trackLabel} · ${lesson.unitLabel}`).toUpperCase(), style: "eyebrow" },
    {
      text: pdfText(lesson.title),
      fontSize: 24,
      bold: true,
      color: COLOR.text,
      margin: [0, 4, 0, 10],
    },
    { text: pdfText(lesson.reference), fontSize: 12, color: COLOR.muted },
    {
      text: `Gerado em ${dateLabel(lesson.generatedAt)}`,
      fontSize: 10,
      color: COLOR.muted,
      margin: [0, 40, 0, 0],
    },
    {
      text: "Material de estudo. Confira a legislação vigente antes da prova.",
      fontSize: 9,
      color: COLOR.muted,
      margin: [0, 4, 0, 0],
      pageBreak: "after",
    },
  ];
  const footerTitle = pdfText(`${lesson.unitLabel} · ${lesson.title}`);
  return {
    pageSize: "A4",
    pageOrientation: "portrait",
    pageMargins: [48, 46, 48, 52],
    info: { title: `SEREI-PRF · ${footerTitle}`, author: "SEREI-PRF", subject: lesson.trackLabel },
    defaultStyle: { font: "Roboto", fontSize: 10, color: COLOR.text, lineHeight: 1.25 },
    styles: {
      h2: { fontSize: 15, bold: true, color: COLOR.primary, margin: [0, 14, 0, 6] },
      h3: { fontSize: 12, bold: true, color: COLOR.text, margin: [0, 10, 0, 4] },
      h4: { fontSize: 10.5, bold: true, color: COLOR.text, margin: [0, 8, 0, 3] },
      p: { margin: [0, 0, 0, 6] },
      muted: { fontSize: 8.5, color: COLOR.muted, margin: [0, 0, 0, 4] },
      eyebrow: { fontSize: 8.5, bold: true, color: COLOR.muted, characterSpacing: 1 },
    },
    // A heading is never the last thing on a page: it moves down with its content.
    pageBreakBefore: (
      current: { headlineLevel?: number },
      nodes: { getFollowingNodesOnPage: () => unknown[] },
    ) => !!current.headlineLevel && nodes.getFollowingNodesOnPage().length === 0,
    footer: (page: number, pages: number) =>
      page === 1
        ? null
        : {
            columns: [
              { text: `SEREI-PRF · ${footerTitle}`, width: "*" },
              { text: `Página ${page} de ${pages}`, width: "auto" },
            ],
            fontSize: 8,
            color: COLOR.muted,
            margin: [48, 16, 48, 0],
          },
    content: [...cover, ...body],
  };
}

const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    // Leading articles are dropped: "Do Sistema Nacional…" -> "sistema-nacional…".
    .replace(/^(?:(?:do|da|dos|das|de|o|a|os|as)-)+/, "");
const two = (n: number) => String(n).padStart(2, "0");
/** serei-prf-ctb-dia-02-sistema-nacional-de-transito.pdf, and the same pattern elsewhere. */
export function lessonPdfFileName(
  unit:
    | { kind: "ctb"; day: number; title: string }
    | { kind: "contran"; module: number; title: string }
    | { kind: "law"; trackSlug: string; module: number; title: string },
) {
  const prefix =
    unit.kind === "ctb"
      ? `ctb-dia-${two(unit.day)}`
      : unit.kind === "contran"
        ? `resolucoes-contran-modulo-${two(unit.module)}`
        : `direito-${unit.trackSlug}-modulo-${two(unit.module)}`;
  return `serei-prf-${prefix}-${slug(unit.title)}.pdf`;
}
