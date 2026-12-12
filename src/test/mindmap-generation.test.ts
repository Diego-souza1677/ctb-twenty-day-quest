import { describe, expect, it, vi, afterEach } from "vitest";
import { generateGemini } from "@/lib/gemini.server";
const map = {
  title: "Disposições — Art. 1",
  article_ids: ["1"],
  central_node: { label: "Trânsito seguro", icon_name: "shield", subtitle: "Direito de todos" },
  branches: Array.from({ length: 3 }, () => ({
    color: "navy",
    icon: "shield",
    title: "Segurança no trânsito",
    mnemonic_hook: "Segurança para todos",
    leaves: ["Direito de todos", "Dever dos órgãos competentes"],
  })),
};
const input = {
  kind: "articles" as const,
  title: "Disposições preliminares",
  articles: [{ id: "1", text: "Art. 1º O trânsito seguro é direito de todos." }],
  references: "",
  first: true,
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("Gemini lesson maps", () => {
  it("requests maps alongside exhaustive article explanations, without changing the supplied batch", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key-only");
    const explanation = "Explicação completa do artigo. ".repeat(20);
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: "STOP",
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        articles: [{ id: "1", explanation }],
                        mindmaps: [map],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const result = await generateGemini(input);
    expect(result.articles?.[0]?.explanation).toBe(explanation);
    expect(result.mindmaps?.[0]?.article_ids).toEqual(["1"]);
    const request = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body ?? "{}");
    expect(request.contents[0].parts[0].text).toContain("CADA tema principal/grupo de artigos");
    expect(request.contents[0].parts[0].text).toContain("EXAUSTIVAMENTE");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("keeps the lesson text and drops maps with incomplete coverage", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key-only");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(
          async () =>
            new Response(
              JSON.stringify({
                candidates: [
                  {
                    finishReason: "STOP",
                    content: {
                      parts: [
                        {
                          text: JSON.stringify({
                            articles: [{ id: "1", explanation: "Conteúdo completo. ".repeat(30) }],
                            mindmaps: [{ ...map, article_ids: ["2"] }],
                          }),
                        },
                      ],
                    },
                  },
                ],
              }),
            ),
        ),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await generateGemini(input);
    expect(result.articles).toHaveLength(1);
    expect(result.mindmaps).toEqual([]);
    log.mockRestore();
  });
});
