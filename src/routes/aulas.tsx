import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { BookOpen, Search, ArrowRight } from "lucide-react";
import { catalogOptions } from "@/lib/study.queries";
import {
  PageHeading,
  ChapterCard,
  useChapters,
  useStats,
  pageMeta,
  RouteError,
} from "@/components/study/shared";
import { useStudy } from "@/components/study/study-provider";
export const Route = createFileRoute("/aulas")({
  validateSearch: z.object({ q: z.string().optional(), filter: z.string().optional() }),
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogOptions),
  head: () =>
    pageMeta("Minhas aulas", "Suas aulas completas do CTB, exemplos práticos e questões Cebraspe."),
  component: Lessons,
  errorComponent: RouteError,
});
function Lessons() {
  const { q = "", filter = "all" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const chapters = useChapters();
  const { study } = useStudy();
  const stats = useStats();
  const visible = chapters.filter(
    (c) =>
      (filter !== "ready" || study?.lessons.some((l) => l.chapter_id === c.id && l.is_complete)) &&
      (filter !== "completed" || c.status === "completed") &&
      `${c.title} ${c.roman_numeral}`.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow="CONHECIMENTO QUE VAI ALÉM DO RESUMO"
        title="Minhas aulas"
        description="Entenda cada artigo. Visualize a prática. Prepare-se para a banca."
      />
      <div className="list-toolbar">
        <div className="filter-tabs">
          {[
            { value: "all", label: "Todos os capítulos" },
            {
              value: "ready",
              label: stats.loading ? "Aulas disponíveis" : `Aulas disponíveis (${stats.lessons})`,
            },
            { value: "completed", label: "Concluídos" },
          ].map((f) => (
            <button
              key={f.value}
              className={filter === f.value ? "selected" : ""}
              onClick={() => navigate({ search: (prev) => ({ ...prev, filter: f.value }) })}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="search-field">
          <Search size={16} />
          <input
            aria-label="Buscar capítulo"
            placeholder="Buscar capítulo..."
            value={q}
            onChange={(e) => navigate({ search: (prev) => ({ ...prev, q: e.target.value }) })}
          />
        </div>
      </div>
      <div className="all-chapters-grid">
        {visible.map((c) => (
          <ChapterCard key={c.id} chapter={c} current={c.day_number === stats.complete + 1} />
        ))}
      </div>
      {visible.length === 0 && !stats.loading && (
        <div className="empty-state">
          <BookOpen size={32} />
          <h2>{q ? "Nenhum capítulo encontrado." : "Suas próximas aulas estão esperando."}</h2>
          <p>
            {q
              ? "Tente buscar por outro termo."
              : "Suas aulas aparecem aqui conforme ficam disponíveis no cronograma."}
          </p>
          <Link to="/aulas" search={{ filter: "all" }} className="button primary">
            Explorar capítulos <ArrowRight size={15} />
          </Link>
        </div>
      )}
    </>
  );
}
