import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, CheckCheck } from "lucide-react";
import { useState } from "react";
import { catalogOptions } from "@/lib/study.queries";
import {
  PageHeading,
  WeeklyPlan,
  ChapterCard,
  useChapters,
  useStats,
  pageMeta,
  RouteError,
  ValueSkeleton,
} from "@/components/study/shared";
export const Route = createFileRoute("/cronograma")({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogOptions),
  head: () => pageMeta("Cronograma", "Seu plano de 20 capítulos do CTB, de segunda a sexta-feira."),
  component: Schedule,
  errorComponent: RouteError,
});
function Schedule() {
  const chapters = useChapters();
  const stats = useStats();
  return (
    <>
      <PageHeading
        eyebrow="SUA MISSÃO, ORGANIZADA"
        title="Um plano para chegar lá."
        description="20 capítulos. 4 semanas. De segunda a sexta, um novo passo rumo à PRF."
      />
      <div className="schedule-summary">
        <CalendarDays size={24} />
        <div>
          <strong>Seu caminho pelo CTB</strong>
          <p>Estude no seu ritmo. Os fins de semana ficam livres para revisar.</p>
        </div>
        <span>
          <CheckCheck size={17} />
          {stats.loading ? <ValueSkeleton /> : `${stats.complete} de 20 concluídos`}
        </span>
      </div>
      {[1, 2, 3, 4].map((week) => (
        <section className="schedule-week" key={week}>
          <div className="section-heading">
            <div>
              <h2>Semana {String(week).padStart(2, "0")}</h2>
              <p>
                Dias {(week - 1) * 5 + 1} a {week * 5} · Segunda a sexta-feira
              </p>
            </div>
            <span className="week-tag">
              {stats.loading ? (
                <ValueSkeleton />
              ) : (
                `${chapters.slice((week - 1) * 5, week * 5).filter((c) => c.status === "completed").length}/5 CONCLUÍDOS`
              )}
            </span>
          </div>
          <WeeklyPlan week={week} />
          <div className="schedule-chapters">
            {chapters.slice((week - 1) * 5, week * 5).map((c) => (
              <ChapterCard
                key={c.id}
                chapter={c}
                compact
                current={c.day_number === stats.complete + 1}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
