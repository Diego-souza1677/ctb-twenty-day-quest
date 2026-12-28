import { createFileRoute, Link } from "@tanstack/react-router";
import { Target, CheckCheck, TrendingUp, ArrowRight, BookOpen } from "lucide-react";
import { catalogOptions } from "@/lib/study.queries";
import {
  PageHeading,
  useStats,
  useChapters,
  pageMeta,
  RouteError,
  ValueSkeleton,
} from "@/components/study/shared";
import { chapterStatus, nextChapter, plural } from "@/lib/study";
import { Diagnosis } from "@/components/study/diagnosis";
import { usePerformance } from "@/components/study/use-performance";
export const Route = createFileRoute("/desempenho")({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogOptions),
  head: () => pageMeta("Desempenho", "Acompanhe sua evolução nos capítulos e simulados de CTB."),
  component: Performance,
  errorComponent: RouteError,
});
function Performance() {
  const stats = useStats();
  // Answer counts come from the same source as the diagnosis below.
  const perf = usePerformance();
  const chapters = useChapters();
  const loading = stats.loading || perf.loading;
  const next = nextChapter(chapters);
  return (
    <>
      <PageHeading
        eyebrow="CADA PASSO CONTA"
        title="Sua evolução, de perto."
        description="Acompanhe o que você já conquistou e encontre o seu próximo foco."
      />
      <div className="performance-grid">
        <div className="panel performance-stat">
          <CheckCheck size={22} />
          <strong>
            {loading ? <ValueSkeleton /> : stats.complete}
            <small>/20</small>
          </strong>
          <p>Capítulos concluídos</p>
        </div>
        <div className="panel performance-stat">
          <Target size={22} />
          <strong>{loading ? <ValueSkeleton /> : perf.answered}</strong>
          <p>Questões respondidas</p>
        </div>
        <div className="panel performance-stat">
          <TrendingUp size={22} />
          <strong>
            {loading ? <ValueSkeleton /> : perf.answered ? perf.accuracy : "—"}
            <small>%</small>
          </strong>
          <p>Taxa de acerto</p>
        </div>
      </div>
      <div className="panel progress-panel">
        <div className="section-heading">
          <h2>Seu caminho até o CTB completo</h2>
          <span className="status available">
            {loading ? <ValueSkeleton /> : `${stats.complete * 5}% CONCLUÍDO`}
          </span>
        </div>
        <div className="journey-segments">
          {chapters.map((c) => (
            <Link
              to="/aula/$dia"
              params={{ dia: String(c.day_number) }}
              key={c.id}
              aria-label={`Capítulo ${c.roman_numeral}`}
              className={
                loading
                  ? ""
                  : chapterStatus(c) === "completed"
                    ? "done"
                    : chapterStatus(c) === "in_progress"
                      ? "active"
                      : ""
              }
            >
              <span>{String(c.day_number).padStart(2, "0")}</span>
              <i />
            </Link>
          ))}
        </div>
        <div className="progress-legend">
          <span>
            <i className="legend-done" />
            Concluído
          </span>
          <span>
            <i className="legend-active" />
            Em estudo
          </span>
          <span>
            <i />A estudar
          </span>
        </div>
      </div>
      {loading ? (
        <div className="empty-state panel" role="status">
          <ValueSkeleton wide />
        </div>
      ) : perf.answered === 0 ? (
        <div className="empty-state panel">
          <Target size={35} />
          <h2>Seu primeiro resultado começa com uma questão.</h2>
          <p>
            Estude uma aula e pratique o simulado de 15 itens Certo ou Errado.
            <br />
            Seu desempenho aparece aqui, a cada resposta.
          </p>
          <Link
            to="/aula/$dia"
            params={{ dia: String(next?.day_number ?? 1) }}
            className="button primary"
          >
            {(next?.day_number ?? 1) === 1
              ? "Começar pelo capítulo I"
              : `Continuar pelo capítulo ${next?.roman_numeral}`}{" "}
            <ArrowRight size={15} />
          </Link>
        </div>
      ) : (
        <div className="panel progress-panel">
          <h2>Seu resultado nas questões</h2>
          <div className="results-row">
            <span>
              <strong>{perf.correct}</strong> {plural(perf.correct, "acerto", "acertos")}
            </span>
            <span>
              <strong>{perf.answered - perf.correct}</strong>{" "}
              {plural(perf.answered - perf.correct, "erro", "erros")}
            </span>
            <span>
              <strong>{perf.accuracy}%</strong> de aproveitamento
            </span>
          </div>
          <p className="muted">
            Revise os comentários das questões para fortalecer os pontos que precisam de atenção.
          </p>
          <Link to="/aulas" className="text-link">
            Revisar minhas aulas <BookOpen size={15} />
          </Link>
        </div>
      )}
      <Diagnosis />
    </>
  );
}
