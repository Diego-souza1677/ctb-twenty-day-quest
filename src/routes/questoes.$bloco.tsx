import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { pageMeta, RouteError } from "@/components/study/shared";
import { SignInGate } from "@/components/study/sign-in-gate";
import { useStudy } from "@/components/study/study-provider";
import { OfficialContent } from "@/components/study/official-practice";
import { getBlock, answerBlockItem, finishBlock } from "@/lib/learning.functions";
import { answerOfficialQuestion } from "@/lib/quest.functions";
import { originLabel } from "@/lib/hybrid";
import { LEVEL_LABEL, type Level } from "@/lib/learning";
import { countLabel, plural, subjectLabel } from "@/lib/study";
export const Route = createFileRoute("/questoes/$bloco")({
  head: () =>
    pageMeta(
      "Bloco de questões",
      "Resolva um bloco de questões oficiais e inéditas no estilo CEBRASPE.",
    ),
  component: BlockPage,
  errorComponent: RouteError,
});
function BlockPage() {
  return (
    <SignInGate text="Entre para resolver este bloco.">
      <Runner />
    </SignInGate>
  );
}
function Runner() {
  const { bloco } = Route.useParams();
  const { session } = useStudy();
  const client = useQueryClient();
  const [index, setIndex] = useState(0);
  const [message, setMessage] = useState("");
  const getFn = useServerFn(getBlock),
    answerFn = useServerFn(answerBlockItem),
    finishFn = useServerFn(finishBlock),
    commentFn = useServerFn(answerOfficialQuestion);
  const key = ["block", session?.user.id, bloco];
  const query = useQuery({ queryKey: key, queryFn: () => getFn({ data: { id: bloco } }) });
  const refresh = () => client.invalidateQueries({ queryKey: key });
  const answer = useMutation({
    mutationFn: answerFn,
    onSuccess: (r) => (r.error ? setMessage(r.error) : refresh()),
  });
  const finish = useMutation({
    mutationFn: finishFn,
    onSuccess: (r) => {
      setMessage(r.error ?? "");
      void refresh();
      void client.invalidateQueries({ queryKey: ["bank"] });
      void client.invalidateQueries({ queryKey: ["diagnosis"] });
    },
  });
  const comment = useMutation({
    mutationFn: commentFn,
    onSuccess: (r) => (r.error ? setMessage(r.error) : refresh()),
  });
  if (query.isPending) return <p className="muted">Carregando bloco…</p>;
  if (!query.data)
    return (
      <div className="empty-state panel">
        <h2>Bloco não encontrado.</h2>
        <Link to="/questoes" className="button primary">
          Voltar ao banco
        </Link>
      </div>
    );
  const { block, items } = query.data;
  if (block.status === "failed")
    return (
      <div className="panel empty-state">
        <h1>A montagem deste bloco falhou.</h1>
        <p>
          {block.total === 1
            ? "1 questão já foi salva."
            : `${block.total} questões já foram salvas.`}{" "}
          Volte ao banco e toque em “Tentar de novo” para retomar este mesmo bloco de onde parou.
        </p>
        <Link to="/questoes" className="button primary">
          Voltar ao banco
        </Link>
      </div>
    );
  if (block.status === "assembling")
    return (
      <div className="panel empty-state">
        <h1>Seu bloco está em preparação.</h1>
        <p>
          {block.total} de 20 questões preparadas. Volte ao banco e escolha o mesmo capítulo,
          assunto e nível para retomar.
        </p>
        <Link to="/questoes" className="button primary">
          Continuar montagem no banco
        </Link>
      </div>
    );
  const finished = block.status === "finished";
  const byOrigin = ["official", "generated"].map((origin) => {
    const subset = items.filter((i) => (i.question?.origin ?? "official") === origin);
    return { origin, total: subset.length, correct: subset.filter((i) => i.is_correct).length };
  });
  const answered = items.filter((i) => i.answer !== null).length;
  const head = (
    <div className="page-heading">
      <div>
        <div className="eyebrow">
          CAPÍTULO {block.day_number} · {LEVEL_LABEL[block.level as Level].toUpperCase()}
        </div>
        <h1>{finished ? "Resultado do bloco" : `Questão ${index + 1}/${items.length}`}</h1>
        <p>
          {finished
            ? `${countLabel(block.correct, "acerto", "acertos")} em ${countLabel(block.total, "questão", "questões")} (${Math.round((block.correct / Math.max(block.total, 1)) * 100)}%).`
            : `${answered} de ${items.length} ${plural(answered, "respondida", "respondidas")}. O gabarito aparece ao finalizar.`}
        </p>
      </div>
      <Link to="/questoes" className="button secondary">
        Banco de questões
      </Link>
    </div>
  );
  if (finished)
    return (
      <>
        {head}
        <div className="panel origin-results">
          <h2>Resultado por origem</h2>
          {byOrigin.map((r) => (
            <p key={r.origin}>
              <strong>{originLabel(r.origin)}</strong> · {r.correct}/{r.total}{" "}
              {plural(r.correct, "acerto", "acertos")} ·{" "}
              {r.total ? Math.round((r.correct / r.total) * 100) : 0}%
            </p>
          ))}
        </div>
        {message && (
          <p className="error-message" role="alert">
            {message}
          </p>
        )}
        {items.map((i) => {
          const q = i.question;
          if (!q) return null;
          return (
            <div className="panel question-card" key={i.position}>
              <div className="question-meta">
                <span>Questão {i.position}</span>
              </div>
              <BankContent question={q} />
              <div
                className={`answer-explanation ${i.is_correct ? "correct" : i.answer === null ? "" : "incorrect"}`}
              >
                <strong>
                  {i.answer === null
                    ? "Não respondida"
                    : i.is_correct
                      ? "Você acertou!"
                      : "Vamos revisar este ponto."}{" "}
                  · Sua resposta: {i.answer === null ? "—" : i.answer ? "Certo" : "Errado"} ·
                  {q.origin === "generated" ? "Gabarito da inédita" : "Gabarito oficial"}:{" "}
                  {q.gabarito === "C" ? "Certo" : q.gabarito === "E" ? "Errado" : "—"}
                </strong>
                <h4>Base legal</h4>
                <p>{q.legal_basis ?? "Fundamento em revisão."}</p>
                <h4>Comentário</h4>
                {q.ai_explanation ? (
                  q.ai_explanation.split("\n\n").map((line, n) => <p key={n}>{line}</p>)
                ) : (
                  <button
                    className="button secondary"
                    disabled={comment.isPending}
                    onClick={() => comment.mutate({ data: { id: q.id } })}
                  >
                    {comment.isPending ? "Carregando comentário…" : "Ver comentário do gabarito"}
                  </button>
                )}
                <small>Comentário SEREI-PRF, não oficial. Confira a lei vigente.</small>
              </div>
            </div>
          );
        })}
      </>
    );
  const item = items[index];
  const q = item?.question;
  return (
    <>
      {head}
      <div className="progress-track" aria-label={`Progresso ${index + 1} de ${items.length}`}>
        <i style={{ width: `${((index + 1) / items.length) * 100}%` }} />
      </div>
      {message && (
        <p className="error-message" role="alert">
          {message}
        </p>
      )}
      {item && q && (
        <div className="panel question-card">
          <BankContent question={q} />
          <div className="question-choices">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                className={`button secondary ${item.answer === v ? "chosen" : ""}`}
                disabled={answer.isPending}
                onClick={() =>
                  answer.mutate({ data: { id: bloco, position: item.position, answer: v } })
                }
              >
                {v ? "Certo" : "Errado"}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="block-nav">
        <button
          className="button secondary"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          <ArrowLeft size={15} /> Anterior
        </button>
        <div className="block-dots">
          {items.map((i, n) => (
            <button
              key={i.position}
              aria-label={`Ir para a questão ${n + 1}`}
              className={`${n === index ? "current" : ""} ${i.answer !== null ? "answered" : ""}`}
              onClick={() => setIndex(n)}
            >
              {n + 1}
            </button>
          ))}
        </div>
        {index < items.length - 1 ? (
          <button className="button secondary" onClick={() => setIndex(index + 1)}>
            Próxima <ArrowRight size={15} />
          </button>
        ) : (
          <button
            className="button primary"
            disabled={
              finish.isPending || answer.isPending || (block.hybrid && answered !== items.length)
            }
            onClick={() => finish.mutate({ data: { id: bloco } })}
          >
            {finish.isPending ? "Conferindo gabaritos…" : "Finalizar bloco"}
          </button>
        )}
      </div>
    </>
  );
}

function BankContent({
  question,
}: {
  question: NonNullable<
    NonNullable<Awaited<ReturnType<typeof getBlock>>>["items"][number]["question"]
  >;
}) {
  if (question.origin !== "generated")
    return (
      <>
        <span className="origin-badge official">{originLabel("official")}</span>
        <OfficialContent question={question} />
      </>
    );
  return (
    <>
      <div className="question-meta">
        <span className="origin-badge generated">{originLabel("generated")}</span>
      </div>
      <p className="muted">
        {subjectLabel(question.assunto)} · {LEVEL_LABEL[question.nivel as Level]} · Questão inédita
        no padrão Cebraspe, não aplicada em prova oficial.
      </p>
      <p className="question-statement">{question.enunciado_html}</p>
    </>
  );
}
