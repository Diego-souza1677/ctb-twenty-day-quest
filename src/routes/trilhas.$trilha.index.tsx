import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, ChevronRight, Clock3, Landmark } from "lucide-react";
import {
  PageHeading,
  pageMeta,
  QueryError,
  RouteError,
  ValueSkeleton,
} from "@/components/study/shared";
import { moduleLabel } from "@/lib/contran";
import { LAW_TRACK_INFO, lawTrackBySlug } from "@/lib/tracks";
import { getLawTrackAvailability } from "@/lib/tracks.functions";

export const Route = createFileRoute("/trilhas/$trilha/")({
  loader: ({ params }) => {
    const track = lawTrackBySlug(params.trilha);
    if (!track) throw notFound();
    return { track, info: LAW_TRACK_INFO[track] };
  },
  head: ({ loaderData }) =>
    pageMeta(
      loaderData?.info.title ?? "Direito · Bloco III",
      "Módulos da trilha com lei seca, pegadinhas Cebraspe e revisões espaçadas.",
    ),
  component: LawTrackModules,
  errorComponent: RouteError,
  notFoundComponent: () => (
    <div className="empty-state">
      <h2>Esta trilha não faz parte do Bloco III.</h2>
      <Link className="button secondary" to="/trilhas">
        Ver trilhas
      </Link>
    </div>
  ),
});

function LawTrackModules() {
  const { track, info } = Route.useLoaderData();
  const availability = useQuery({
    queryKey: ["law-availability", track],
    queryFn: () => getLawTrackAvailability({ data: { track } }),
    staleTime: 300000,
  });
  const ready = new Set(availability.data ?? []);
  return (
    <>
      <div className="lesson-breadcrumb">
        <Link to="/trilhas">Direito · Bloco III</Link>
        <ChevronRight size={12} />
        <span>{info.title}</span>
      </div>
      <PageHeading
        eyebrow={`BLOCO III · ${info.modules.length || "SEM"} MÓDULO${info.modules.length === 1 ? "" : "S"}`}
        title={info.title}
        description="Lei seca por módulos, com aula esquematizada, pegadinhas Cebraspe e revisões de 24 horas, 7 e 15 dias."
      />
      {!info.modules.length ? (
        <div className="panel lesson-preparation">
          <Landmark size={28} />
          <h2>Conteúdo em preparação</h2>
          <p>Os módulos desta trilha estarão disponíveis em breve no seu cronograma.</p>
        </div>
      ) : (
        <>
          {availability.isError && (
            <QueryError
              text="Não foi possível conferir quais módulos estão disponíveis."
              onRetry={() => void availability.refetch()}
            />
          )}
          <div className="all-chapters-grid">
            {info.modules.map((m) => {
              const available = ready.has(m.number);
              return (
                <Link
                  key={m.number}
                  to="/trilhas/$trilha/$modulo"
                  params={{ trilha: info.slug, modulo: String(m.number) }}
                  className="chapter-card"
                >
                  <div className="chapter-card-top">
                    <span className="day-label">{moduleLabel(m.number)}</span>
                    {/* While loading, a skeleton; never a status that might be wrong. */}
                    {availability.isPending ? (
                      <ValueSkeleton />
                    ) : availability.isError ? null : (
                      <span className={`status ${available ? "available" : ""}`}>
                        {available ? (
                          <>
                            <Check size={11} />
                            Disponível
                          </>
                        ) : (
                          <>
                            <Clock3 size={11} />
                            Em preparação
                          </>
                        )}
                      </span>
                    )}
                  </div>
                  <div className="chapter-title-row">
                    <div className="chapter-icon">
                      <Landmark size={19} />
                    </div>
                    <div>
                      <span className="chapter-roman">{info.short.toUpperCase()}</span>
                      <h3>{m.title}</h3>
                    </div>
                  </div>
                  <div className="chapter-card-bottom">
                    <span>{m.status === "pendente" ? "Conteúdo em preparação" : m.laws}</span>
                    <ArrowRight size={16} />
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
