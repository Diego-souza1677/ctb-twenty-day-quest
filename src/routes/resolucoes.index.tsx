import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Clock3, Check, Scale } from "lucide-react";
import {
  PageHeading,
  pageMeta,
  QueryError,
  RouteError,
  ValueSkeleton,
} from "@/components/study/shared";
import { CONTRAN_MODULES, moduleLabel } from "@/lib/contran";
import { getContranAvailability } from "@/lib/contran.functions";

const contranAvailabilityOptions = {
  queryKey: ["contran-availability"],
  queryFn: () => getContranAvailability(),
  staleTime: 300000,
} as const;

export const Route = createFileRoute("/resolucoes/")({
  head: () =>
    pageMeta(
      "Resoluções CONTRAN",
      "Os 10 módulos de Resoluções do CONTRAN cobrados na PRF, com fiscalização na pista e pegadinhas Cebraspe.",
    ),
  component: ContranModules,
  errorComponent: RouteError,
});

function ContranModules() {
  const availability = useQuery(contranAvailabilityOptions);
  const ready = new Set(availability.data ?? []);
  return (
    <>
      <PageHeading
        eyebrow="TRILHA COMPLEMENTAR · 10 MÓDULOS"
        title="Resoluções CONTRAN"
        description="Cada resolução por inteiro: dispositivos, exceções, anexos, prazos e valores, com a fiscalização da PRF na pista."
      />
      {availability.isError && (
        <QueryError
          text="Não foi possível conferir quais módulos estão disponíveis."
          onRetry={() => void availability.refetch()}
        />
      )}
      <div className="all-chapters-grid">
        {CONTRAN_MODULES.map((m) => {
          const available = ready.has(m.number);
          return (
            <Link
              key={m.number}
              to="/resolucoes/$modulo"
              params={{ modulo: String(m.number) }}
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
                  <Scale size={19} />
                </div>
                <div>
                  <span className="chapter-roman">RESOLUÇÕES CONTRAN</span>
                  <h3>{m.title}</h3>
                </div>
              </div>
              <div className="chapter-card-bottom">
                <span>{m.resolutions}</span>
                <ArrowRight size={16} />
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
