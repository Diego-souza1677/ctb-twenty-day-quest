import { createFileRoute, Link } from "@tanstack/react-router";
import { catalogOptions } from "@/lib/study.queries";
import { PageHeading, pageMeta, RouteError, useChapters } from "@/components/study/shared";
import { SignInGate } from "@/components/study/sign-in-gate";
import { useReviews } from "@/components/study/use-reviews";
import { reviewBucket, reviewTrack, reviewUnitLabel } from "@/lib/learning";
export const Route = createFileRoute("/revisoes")({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogOptions),
  head: () => pageMeta("Revisões", "Revisões espaçadas de 24 horas, 7 dias e 15 dias."),
  component: Reviews,
  errorComponent: RouteError,
});
const STAGE = ["", "1ª revisão · 24 horas", "2ª revisão · 7 dias", "3ª revisão · 15 dias"];
function Reviews() {
  return (
    <>
      <PageHeading
        eyebrow="REVISÕES INTELIGENTES"
        title="Revise no momento certo."
        description="Ao concluir um capítulo do CTB, um módulo das Resoluções CONTRAN ou um módulo de Direito, suas revisões são agendadas para 24 horas, 7 dias e 15 dias depois."
      />
      <SignInGate text="Suas revisões são agendadas a partir dos capítulos e módulos que você concluir.">
        <List />
      </SignInGate>
    </>
  );
}
function List() {
  const chapters = useChapters();
  const { query: q, timeZone } = useReviews();
  if (q.isPending) return <p className="muted">Carregando revisões…</p>;
  if (q.isError)
    return (
      <div className="empty-state panel" role="alert">
        <p className="error-message">Não foi possível carregar suas revisões.</p>
        <button className="button secondary" onClick={() => void q.refetch()}>
          Tentar novamente
        </button>
      </div>
    );
  const now = new Date();
  const rows = (q.data ?? []).map((r) => ({
    ...r,
    bucket: reviewBucket(r.due_at, r.completed_at, now, timeZone),
  }));
  if (!rows.length)
    return (
      <div className="empty-state panel">
        <h2>Nenhuma revisão agendada ainda.</h2>
        <p>Conclua um capítulo ou um módulo para iniciar o seu ciclo de revisões.</p>
        <Link to="/aulas" className="button primary">
          Ir para minhas aulas
        </Link>{" "}
        <Link to="/resolucoes" className="button secondary">
          Resoluções CONTRAN
        </Link>{" "}
        <Link to="/trilhas" className="button secondary">
          Direito · Bloco III
        </Link>
      </div>
    );
  const section = (title: string, bucket: string) => {
    const list = rows.filter((r) => r.bucket === bucket);
    return (
      <div className="panel">
        <h2>
          {title} <span className="nav-count">{list.length}</span>
        </h2>
        {list.length === 0 ? (
          <p className="muted">Nada por aqui.</p>
        ) : (
          <ul className="block-list">
            {list.map((r) => {
              const track = reviewTrack(r.track);
              const c =
                track === "ctb" ? chapters.find((x) => x.day_number === r.day_number) : undefined;
              const label = reviewUnitLabel(track, r.day_number, c);
              return (
                <li key={r.id}>
                  {bucket === "upcoming" ? (
                    <span>{label}</span>
                  ) : (
                    <Link to="/revisao/$id" params={{ id: r.id }}>
                      {label}
                    </Link>
                  )}
                  <span className="muted">
                    {STAGE[r.stage]} ·{" "}
                    {bucket === "done"
                      ? `feita em ${new Date(r.completed_at!).toLocaleDateString("pt-BR", { timeZone })} · ${r.correct}/${r.answered}`
                      : new Date(r.due_at).toLocaleString("pt-BR", {
                          timeZone,
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };
  return (
    <div className="review-sections">
      {section("Revisões atrasadas", "overdue")}
      {section("Revisões de hoje", "today")}
      {section("Próximas revisões", "upcoming")}
      {section("Revisões realizadas", "done")}
    </div>
  );
}
