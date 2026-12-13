import { Children, isValidElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { normalizeLessonMarkdown } from "@/lib/study";
import { parseLesson } from "@/lib/mindmap";
import { getMindMapIllustrations } from "@/lib/mindmap.functions";
import { VisualMindMap } from "./visual-mind-map";
function plainText(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) =>
      typeof child === "string" || typeof child === "number"
        ? String(child)
        : isValidElement<{ children?: ReactNode }>(child)
          ? plainText(child.props.children)
          : "",
    )
    .join("");
}
const components: Components = Object.fromEntries(
  (["h2", "h3", "h4", "h5", "p"] as const).map((Tag) => [
    Tag,
    ({ children }: { children?: ReactNode }) => {
      const text = plainText(children).trim().toLowerCase();
      const cls = text.startsWith("exemplo prático")
        ? "callout-example"
        : text.startsWith("atenção cespe") || text.startsWith("atenção cebraspe")
          ? "callout-trap"
          : undefined;
      return <Tag className={cls}>{children}</Tag>;
    },
  ]),
);
export function LessonMarkdown({
  text,
  lessonId,
  mapsOnly = false,
  printOnly = false,
}: {
  text: string;
  lessonId?: string;
  mapsOnly?: boolean;
  printOnly?: boolean;
}) {
  const get = useServerFn(getMindMapIllustrations);
  const images = useQuery({
    queryKey: ["mindmap-illustrations", lessonId],
    queryFn: () => get({ data: { lessonId: lessonId! } }),
    enabled: !!lessonId,
    staleTime: 3_000_000,
    retry: false,
  });
  let mapIndex = 0;
  return (
    <>
      {parseLesson(text).map((part, index) => {
        if (part.kind === "invalid" || (part.kind === "mindmap" && part.map.version === 2 && !part.map.quality))
          return (
            <p key={index} className="source-notice">
              Conteúdo em preparação. Este mapa ainda não passou na conferência de conteúdo e referências. Consulte a explicação da aula.
            </p>
          );
        if (part.kind === "markdown")
          return mapsOnly ? null : (
            <ReactMarkdown key={index} remarkPlugins={[remarkGfm]} components={components}>
              {normalizeLessonMarkdown(part.text)}
            </ReactMarkdown>
          );
        const current = mapIndex++;
        const url = images.data?.find((image) => image.mapIndex === current)?.url;
        return (
          <VisualMindMap
            key={index}
            map={part.map}
            printOnly={printOnly}
            {...(url ? { illustrationUrl: url } : {})}
          />
        );
      })}
    </>
  );
}
