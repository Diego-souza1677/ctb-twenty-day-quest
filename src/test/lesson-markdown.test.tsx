import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LessonMarkdown } from "@/components/study/lesson-markdown";
import { serializeMindMaps, type MindMap } from "@/lib/mindmap";

vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/mindmap.functions", () => ({ getMindMapIllustrations: vi.fn() }));
vi.mock("@/components/study/visual-mind-map", () => ({
  VisualMindMap: () => <div>Mapa mental renderizado</div>,
}));

const map: MindMap = {
  title: "Disposições preliminares",
  article_ids: ["1"],
  central_node: {
    label: "Trânsito seguro",
    icon_name: "shield",
    subtitle: "Regras essenciais para a prova",
  },
  branches: [
    {
      color: "navy",
      icon: "car",
      title: "Regra essencial",
      mnemonic_hook: "Segurança para todos",
      leaves: ["Trânsito seguro é direito de todos", "Atenção à exceção legal"],
    },
  ],
};

const lesson = [
  "# Capítulo I",
  "## Base Legal Destacada (CTB + Resoluções CONTRAN)",
  "**CTB, Art. 1º:** Regra preservada sem alteração.",
  "## Explicação Esquematizada",
  "Artigo por artigo.",
  "## Exemplo Prático — Cena Operacional PRF",
  "Exemplo prático.",
  "## Atenção CESPE — Radar de Pegadinhas",
  "Pegadinha.",
  "## Síntese Relâmpago",
  "Síntese.",
  serializeMindMaps([map]),
].join("\n\n");

function renderLesson(printOnly = false, mapsOnly = false) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <LessonMarkdown text={lesson} printOnly={printOnly} mapsOnly={mapsOnly}>
        <div>Conteúdo complementar anterior ao card</div>
      </LessonMarkdown>
    </QueryClientProvider>,
  );
}

function expectFinalBankFocus(text: string) {
  const mapPosition = text.indexOf("Mapa mental renderizado");
  const titlePosition = text.indexOf("O que a banca mais cobra");
  const legalPosition = text.indexOf("CTB, Art. 1º: Regra preservada sem alteração.");
  expect(text).not.toContain("Base Legal Destacada");
  expect(text.indexOf("Explicação Esquematizada")).toBeLessThan(mapPosition);
  expect(mapPosition).toBeLessThan(text.indexOf("Conteúdo complementar anterior ao card"));
  expect(text.indexOf("Conteúdo complementar anterior ao card")).toBeLessThan(titlePosition);
  expect(titlePosition).toBeLessThan(legalPosition);
  expect(text).toContain(
    "Artigos e resoluções mais cobrados pelo Cebraspe — revise antes do simulado",
  );
}

describe("Lesson exam-focus card", () => {
  it("moves the unchanged legal basis after the lesson and its mind map", () => {
    const { container } = renderLesson();
    expect(screen.getByRole("heading", { name: "O que a banca mais cobra" })).toBeVisible();
    expect(container.querySelector(".lesson-bank-focus-icon svg")).toBeInTheDocument();
    expectFinalBankFocus(container.textContent ?? "");
  });

  it("uses the same title and final order in the print handout", () => {
    const { container } = renderLesson(true);
    expect(screen.getByRole("heading", { name: "O que a banca mais cobra" })).toBeVisible();
    expectFinalBankFocus(container.textContent ?? "");
  });

  it("does not duplicate the legal basis in the maps-only tab", () => {
    renderLesson(false, true);
    expect(
      screen.queryByRole("heading", { name: "O que a banca mais cobra" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Mapa mental renderizado")).toBeVisible();
  });
});
