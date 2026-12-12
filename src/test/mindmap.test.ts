import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  mindmapSchema,
  parseLesson,
  lessonTextOnly,
  serializeMindMaps,
  validateMapCoverage,
  wrapMapText,
  type MindMap,
} from "@/lib/mindmap";
import { extractReviewPoints } from "@/lib/learning";
const map: MindMap = {
  title: "Sistema Nacional — Arts. 1–2",
  article_ids: ["1", "2"],
  central_node: {
    label: "Trânsito seguro",
    icon_name: "shield",
    subtitle: "Segurança é direito de todos",
  },
  branches: ["navy", "gold", "emerald"].map((color) => ({
    color: color as "navy" | "gold" | "emerald",
    icon: "car",
    title: "Regra essencial",
    mnemonic_hook: "Segurança para todos",
    leaves: ["Trânsito seguro é direito de todos", "⚠️ Pegadinha: não é favor"],
  })),
};
describe("Lesson memory maps", () => {
  it("consumes structured blocks while preserving legal explanation order", () => {
    const parts = parseLesson(
      "## Art. 1\nRegra" + serializeMindMaps([map]) + "\n## Art. 2\nExceção",
    );
    expect(parts.map((p) => p.kind)).toEqual(["markdown", "mindmap", "markdown"]);
    expect(lessonTextOnly("Regra" + serializeMindMaps([map]))).not.toContain("central_node");
  });
  it("does not expose malformed or unfinished JSON as lesson text", () => {
    for (const text of [
      "Regra\n:::mindmap\n{invalid}\n:::\nFinal",
      'Regra\n:::mindmap\n{"central_node":',
    ]) {
      expect(parseLesson(text).some((p) => p.kind === "invalid")).toBe(true);
      expect(lessonTextOnly(text)).not.toContain("central_node");
      expect(lessonTextOnly(text)).not.toContain("invalid");
    }
  });
  it("requires coverage of every batch article and rejects unrelated IDs", () => {
    expect(validateMapCoverage([map], ["1", "2"])).toBe(true);
    expect(validateMapCoverage([map], ["1", "2", "3"])).toBe(false);
    expect(validateMapCoverage([map], ["1"])).toBe(false);
  });
  it("enforces 3–6 branches, 2–4 leaves, four-word titles and eight-word leaves", () => {
    expect(mindmapSchema.safeParse(map).success).toBe(true);
    expect(mindmapSchema.safeParse({ ...map, branches: map.branches.slice(0, 2) }).success).toBe(
      false,
    );
    expect(
      mindmapSchema.safeParse({
        ...map,
        branches: [...map.branches, ...map.branches, map.branches[0]],
      }).success,
    ).toBe(false);
    for (const changes of [
      { leaves: ["Uma"] },
      { leaves: ["a", "b", "c", "d", "e"] },
      { title: "um dois três quatro cinco" },
      { leaves: ["um dois três quatro cinco seis sete oito nove", "regra"] },
      { color: "inventada" },
    ]) {
      expect(
        mindmapSchema.safeParse({
          ...map,
          branches: map.branches.map((b) => ({ ...b, ...changes })),
        }).success,
      ).toBe(false);
    }
  });
  it("keeps map JSON out of review summaries", () => {
    const points = extractReviewPoints(
      "## Base legal\n- Trânsito seguro é direito." + serializeMindMaps([map]),
    );
    expect(JSON.stringify(points)).not.toContain("central_node");
  });
  it("wraps complete words and splits long tokens without losing characters", () => {
    expect(wrapMapText("CONTRAN normatiza PRF patrulha", 15)).toEqual([
      "CONTRAN",
      "normatiza PRF",
      "patrulha",
    ]);
    expect(wrapMapText("ABCDEFGHIJKLM", 6).join("")).toBe("ABCDEFGHIJKLM");
  });
});
const mocks = vi.hoisted(() => ({
  single: vi.fn(),
  list: vi.fn(),
  upload: vi.fn(),
  signed: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => {
  const q = { select: () => q, eq: () => q, single: mocks.single };
  return {
    supabaseAdmin: {
      from: () => q,
      storage: {
        from: () => ({ list: mocks.list, upload: mocks.upload, createSignedUrl: mocks.signed }),
      },
    },
  };
});
import { createIllustration } from "@/lib/mindmap.server";
describe("Private illustration cache", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("GEMINI_API_KEY", "test-key-only");
    mocks.single.mockResolvedValue({
      data: { content_markdown: serializeMindMaps([map]) },
      error: null,
    });
    mocks.list.mockResolvedValue({ data: [], error: null });
    mocks.upload.mockResolvedValue({ error: null });
    mocks.signed.mockResolvedValue({
      data: { signedUrl: "https://example.test/cached.png" },
      error: null,
    });
    vi.stubGlobal("fetch", vi.fn());
  });
  it("serves a cached image without calling Gemini again", async () => {
    mocks.list.mockImplementation(async (_folder: string, opts: { search: string }) => ({
      data: [{ name: `${opts.search}.png` }],
      error: null,
    }));
    expect((await createIllustration("student", "lesson", 0)).url).toBe(
      "https://example.test/cached.png",
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
  it("does not generate again when another request owns the persistent claim", async () => {
    mocks.upload.mockResolvedValue({ error: { message: "Already exists" } });
    expect((await createIllustration("student", "lesson", 0)).error).toContain("segunda cobrança");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("never calls Gemini for another student's missing lesson or an invalid map", async () => {
    mocks.single.mockResolvedValue({ data: null, error: {} });
    expect((await createIllustration("student", "other-lesson", 0)).url).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("makes one request, stores the image and returns a signed URL", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ inlineData: { mimeType: "image/png", data: "aW1hZ2U=" } }] } },
          ],
        }),
        { status: 200 },
      ),
    );
    expect((await createIllustration("student", "lesson", 0)).url).toBe(
      "https://example.test/cached.png",
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(mocks.upload).toHaveBeenCalledTimes(2);
  });
  it("never retries an uncertain image-provider failure", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error("Disconnected"));
    expect((await createIllustration("student", "lesson", 0)).url).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(mocks.upload).toHaveBeenCalledTimes(1);
  });
});
