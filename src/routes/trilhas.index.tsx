import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Clock3, Landmark } from "lucide-react";
import { PageHeading, pageMeta, RouteError } from "@/components/study/shared";
import { LAW_TRACK_INFO, LAW_TRACKS } from "@/lib/tracks";

export const Route = createFileRoute("/trilhas/")({
  head: () =>
    pageMeta(
      "Direito · Bloco III",
      "As disciplinas de Direito do Bloco III da PRF, com lei seca, pegadinhas Cebraspe e revisões de 24 horas, 7 e 15 dias.",
    ),
  component: LawTracks,
  errorComponent: RouteError,
});

function LawTracks() {
  return (
    <>
      <PageHeading
        eyebrow={`BLOCO III · ${LAW_TRACKS.length} TRILHAS`}
        title="Direito · Bloco III"
        description="Cada trilha estuda a lei seca por módulos, com aula esquematizada, pegadinhas Cebraspe e a mesma fila de revisões do CTB."
      />
      <div className="all-chapters-grid">
        {LAW_TRACKS.map((track) => {
          const info = LAW_TRACK_INFO[track];
          return (
            <Link
              key={track}
              to="/trilhas/$trilha"
              params={{ trilha: info.slug }}
              className="chapter-card"
            >
              <div className="chapter-card-top">
                <span className="day-label">
                  {info.modules.length
                    ? `${info.modules.length} MÓDULO${info.modules.length > 1 ? "S" : ""}`
                    : "TRILHA"}
                </span>
                {!info.modules.length && (
                  <span className="status">
                    <Clock3 size={11} />
                    Em preparação
                  </span>
                )}
              </div>
              <div className="chapter-title-row">
                <div className="chapter-icon">
                  <Landmark size={19} />
                </div>
                <div>
                  <span className="chapter-roman">BLOCO III</span>
                  <h3>{info.title}</h3>
                </div>
              </div>
              <div className="chapter-card-bottom">
                <span>Ver módulos</span>
                <ArrowRight size={16} />
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
