import { Children, isValidElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { normalizeLessonMarkdown } from "@/lib/study";
import { parseLesson } from "@/lib/mindmap";
import { getMindMapIllustrations, generateMindMapIllustration } from "@/lib/mindmap.functions";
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
  const client = useQueryClient();
  const get = useServerFn(getMindMapIllustrations),
    generate = useServerFn(generateMindMapIllustration);
  const key = ["mindmap-illustrations", lessonId];
  const images = useQuery({
    queryKey: key,
    queryFn: () => get({ data: { lessonId: lessonId! } }),
    enabled: !!lessonId,
    staleTime: 3_000_000,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: generate,
    onSuccess: (r) => {
      if (r.error) toast.error(r.error);
      else void client.invalidateQueries({ queryKey: key });
    },
    onError: () =>
      toast.error("Não foi possível consultar a cena. Reabra a aula antes de tentar novamente."),
  });
  let mapIndex = 0;
  return (
    <>
      {parseLesson(text).map((part, index) => {
        if (part.kind === "invalid")
          return mapsOnly ? null : (
            <p key={index} className="source-notice">
              Este mapa não pôde ser exibido. Consulte a explicação e a base legal deste trecho.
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
            illustrationBusy={mutation.isPending}
            {...(!printOnly && lessonId
              ? {
                  onIllustrate: () => {
                    if (
                      window.confirm(
                        "Gerar uma cena visual com sua cota Gemini? A solicitação pode gerar uma cobrança no Google. A imagem será salva e não será gerada novamente.",
                      )
                    )
                      mutation.mutate({ data: { lessonId, mapIndex: current } });
                  },
                }
              : {})}
          />
        );
      })}
    </>
  );
}
