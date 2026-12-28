import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ListChecks, Target, TriangleAlert } from "lucide-react";
import { LessonMarkdown } from "@/components/study/lesson-markdown";
import { pageMeta, QueryError, RouteError } from "@/components/study/shared";
import { SignInGate } from "@/components/study/sign-in-gate";
import { useStudy } from "@/components/study/study-provider";
import { getReview, answerReview, completeReview } from "@/lib/learning.functions";
import { extractReviewPoints, extractReviewSections } from "@/lib/learning";
import { plural } from "@/lib/study";
export const Route = createFileRoute("/revisao/$id")({
  head: () => pageMeta("Revisão", "Revisão espaçada do CTB e das Resoluções CONTRAN."),
  component: () => (
    <SignInGate text="Entre para fazer sua revisão.">
      <ReviewPage />
    </SignInGate>
  ),
  errorComponent: RouteError,
});
function ReviewPage() {
  const { id } = Route.useParams();
  const { session } = useStudy();
  const client = useQueryClient();
  const [message, setMessage] = useState("");
  const getFn = useServerFn(getReview),
    answerFn = useServerFn(answerReview),
    doneFn = useServerFn(completeReview);
  const key = ["review", session?.user.id, id];
  const q = useQuery({ queryKey: key, queryFn: () => getFn({ data: { id } }) });
  const after = (r: { error: string | null }) => {
    setMessage(r.error ?? "");
    void client.invalidateQueries({ queryKey: key });
    void client.invalidateQueries({ queryKey: ["reviews"] });
    void client.invalidateQueries({ queryKey: ["diagnosis"] });
  };
  const answer = useMutation({ mutationFn: answerFn, onSuccess: after });
  const done = useMutation({ mutationFn: doneFn, onSuccess: after });
  if (q.isPending) return <p className="muted">Carregando revisão…</p>;
  if (q.isError)
    return (
      <QueryError text="Não foi possível carregar esta revisão." onRetry={() => void q.refetch()} />
    );
  if (!q.data)
    return (
      <div className="empty-state panel">
        <h2>Revisão não encontrada.</h2>
        <Link to="/revisoes" className="button primary">
          Voltar às revisões
        </Link>
      </div>
    );
  const { review, unit, lesson, questions, bucket, cycle } = q.data;
  // The lesson's own summary sections; older lessons without them fall back to extracted lines.
  const sections = extractReviewSections(lesson);
  const points = sections.summary && sections.traps ? null : extractReviewPoints(lesson);
  const asList = (lines: string[]) => lines.map((line) => `- ${line}`).join("\n");
  const summary = sections.summary || asList(points?.rules ?? []);
  const traps = sections.traps || asList(points?.traps ?? []);
  const locked = bucket === "upcoming";
  const completed = !!review.completed_at;
  return (
    <div className="review-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            {review.stage}ª REVISÃO · {unit.eyebrow}
          </div>
          <h1>{unit.title}</h1>
          {unit.subtitle && <p>{unit.subtitle}</p>}
        </div>
        <Link to="/revisoes" className="button secondary">
          Revisões
        </Link>
      </div>
      {message && (
        <p className="error-message" role="alert">
          {message}
        </p>
      )}
      {locked && (
        <p className="source-notice">
          Esta revisão será liberada em {new Date(review.due_at).toLocaleString("pt-BR")}.
        </p>
      )}
      {sections.overview && (
        <section className="panel review-block review-overview">
          <h2>
            <Target aria-hidden size={18} />O que a banca cobra
          </h2>
          <div className="markdown">
            <LessonMarkdown text={sections.overview} />
          </div>
        </section>
      )}
      <section className="panel review-block review-summary">
        <h2>
          <ListChecks aria-hidden size={18} />
          Resumo rápido
        </h2>
        {summary ? (
          <div className="markdown">
            <LessonMarkdown text={summary} />
          </div>
        ) : (
          <p className="muted">Consulte a aula completa abaixo.</p>
        )}
      </section>
      <section className="panel trap-callout review-block review-traps">
        <h2>
          <TriangleAlert aria-hidden size={18} />
          Pegadinhas Cebraspe
        </h2>
        {traps ? (
          <div className="markdown">
            <LessonMarkdown text={traps} />
          </div>
        ) : (
          <p className="muted">
            Nenhuma pegadinha destacada {unit.track === "contran" ? "neste módulo" : "nesta aula"}.
          </p>
        )}
      </section>
      <details className="panel review-full">
        <summary>Aula completa</summary>
        <div className="markdown">
          <LessonMarkdown text={lesson} />
        </div>
      </details>
      <h2 className="review-questions-title">Questões Certo ou Errado</h2>
      {cycle && (
        <p className="source-notice">
          Ciclo de {cycle.label} · {cycle.level} · {questions.length} itens. Questão inédita no
          padrão Cebraspe.
        </p>
      )}
      {questions.length === 0 &&
        (unit.track !== "ctb" ? (
          <p className="muted">
            Conteúdo em preparação. As questões de revisão deste módulo estarão disponíveis em
            breve.
          </p>
        ) : (
          <p className="muted">
            As questões de revisão deste capítulo estarão disponíveis em breve.
          </p>
        ))}
      {questions.map((item, n) => (
        <div className="panel question-card" key={item.id}>
          <div className="question-meta">
            <span>Item {n + 1}</span>
            {item.previouslyWrong && <span className="status started">Recuperação de erro</span>}
          </div>
          <p className="question-statement">{item.statement}</p>
          <div className="question-choices">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                className={`button secondary ${item.answer === v ? "chosen" : ""}`}
                disabled={locked || completed || item.answer !== null || answer.isPending}
                onClick={() => answer.mutate({ data: { id, questionId: item.id, answer: v } })}
              >
                {v ? "Certo" : "Errado"}
              </button>
            ))}
          </div>
          {item.answer !== null && (
            <div className={`answer-explanation ${item.is_correct ? "correct" : "incorrect"}`}>
              <strong>
                {item.is_correct ? "Você acertou!" : "Vamos revisar este ponto."} · Gabarito:{" "}
                {item.key ? "Certo" : "Errado"}
              </strong>
              <h4>Base legal</h4>
              <p>{item.legal_basis}</p>
              <p>{item.detailed_explanation}</p>
              {item.exam_alert && (
                <p>
                  <strong>Alerta de prova:</strong> {item.exam_alert}
                </p>
              )}
              {cycle && <small>Comentário SEREI-PRF, não oficial. Confira a lei vigente.</small>}
            </div>
          )}
        </div>
      ))}
      {completed ? (
        <p className="source-notice">
          Revisão registrada em {new Date(review.completed_at!).toLocaleString("pt-BR")} ·{" "}
          {review.correct}/{review.answered} {plural(review.correct, "acerto", "acertos")}.
        </p>
      ) : (
        !locked && (
          <button
            className="button primary"
            disabled={done.isPending}
            onClick={() => done.mutate({ data: { id } })}
          >
            Registrar revisão
          </button>
        )
      )}
    </div>
  );
}
