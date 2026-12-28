import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  getOfficialPractice,
  getQuestSubjects,
  fetchOfficialQuestions,
  answerOfficialQuestion,
} from "@/lib/quest.functions";
import { QUEST_MATERIA, reviewLabel } from "@/lib/quest";
import { countLabel, sortSubjects, subjectLabel } from "@/lib/study";
import { useStudy } from "./study-provider";
import { useChapterActivity } from "./chapter-activity";
export function useOfficialPractice(day: number) {
  const { session, ready } = useStudy();
  const get = useServerFn(getOfficialPractice);
  return useQuery({
    queryKey: ["official", session?.user.id, day],
    queryFn: () => get({ data: { day } }),
    enabled: ready && !!session,
    retry: false,
  });
}
type Official = Awaited<ReturnType<typeof getOfficialPractice>>["questions"][number];
export function OfficialContent({ question }: { question: Official }) {
  return (
    <>
      <div className="question-meta">
        <span>
          Prova Oficial CEBRASPE • {question.prova_orgao || "Órgão não informado"} •{" "}
          {question.prova_ano}
        </span>
      </div>
      <div
        className={question.is_outdated ? "error-message" : "source-notice"}
        role={question.is_outdated ? "alert" : "status"}
      >
        {reviewLabel(question.legislative_audit_status, question.is_outdated)}
        {question.legislative_status_note && <p>{question.legislative_status_note}</p>}
      </div>
      <p>
        {question.prova_cargo} · {question.materia} · {subjectLabel(question.assunto)}
      </p>
      {question.textos_associados.map((text, i) => (
        <div className="markdown" key={i} dangerouslySetInnerHTML={{ __html: text }} />
      ))}
      <div
        className="markdown question-statement"
        dangerouslySetInnerHTML={{ __html: question.enunciado_html }}
      />
      {question.alternativas.map((a, i) => (
        <div key={i} className="markdown">
          <b>{a.letra}. </b>
          <span dangerouslySetInnerHTML={{ __html: a.texto }} />
        </div>
      ))}
      {question.anexos.map((url, i) => (
        <img
          key={url}
          src={url}
          alt={`Anexo ${i + 1} da questão ${question.numero}`}
          width={640}
          height={360}
          loading="lazy"
          style={{ maxWidth: "100%", height: "auto", objectFit: "contain" }}
        />
      ))}
    </>
  );
}
export function OfficialPractice({ day, roman }: { day: number; roman: string }) {
  const markStarted = useChapterActivity(day);
  const query = useOfficialPractice(day);
  const { session, refresh } = useStudy();
  const client = useQueryClient();
  const [materia, setMateria] = useState(QUEST_MATERIA),
    [assunto, setAssunto] = useState<string | null>(null),
    [prf, setPrf] = useState(false),
    [message, setMessage] = useState("");
  const subjectsFn = useServerFn(getQuestSubjects);
  const subjects = useQuery({
    queryKey: ["quest-subjects", session?.user.id, materia],
    queryFn: () => subjectsFn({ data: { materia, q: "", page: 1 } }),
    enabled: !!session,
    retry: false,
    staleTime: 300000,
  });
  const exactChapter =
    subjects.data?.items.find((s) =>
      s.toLowerCase().startsWith(`capítulo ${roman.toLowerCase()} -`),
    ) ?? "";
  const selected = assunto ?? exactChapter;
  const fetchFn = useServerFn(fetchOfficialQuestions),
    answerFn = useServerFn(answerOfficialQuestion);
  const fetching = useMutation({
    mutationFn: fetchFn,
    onSuccess: (r) => {
      setMessage(
        r.error ??
          ("cached" in r && r.cached
            ? "Você já tem as questões recentes. Carregue novamente para ver mais."
            : r.added
              ? r.added === 1
                ? "1 nova questão oficial salva."
                : `${r.added} novas questões oficiais salvas.`
              : r.hasMore
                ? "Nenhuma questão nova desta vez. Carregue novamente para ver mais."
                : "Não há questões recentes disponíveis para estes filtros (2026–2024). As inéditas continuam disponíveis."),
      );
      void client.invalidateQueries({ queryKey: ["official", session?.user.id, day] });
    },
    onError: () => setMessage("Não foi possível consultar as questões oficiais."),
  });
  const answering = useMutation({
    mutationFn: answerFn,
    onSuccess: (r) => {
      if (r.error) toast.error(r.error);
      else markStarted("answer");
      void client.invalidateQueries({ queryKey: ["official", session?.user.id, day] });
      refresh();
    },
    onError: () => toast.error("Não foi possível conferir a questão oficial."),
  });
  const questions = query.data?.questions ?? [],
    answers = query.data?.answers ?? [];
  return (
    <>
      <div className="panel question-card">
        <h2>Questões oficiais Cebraspe</h2>
        <p>
          Selecione o assunto deste capítulo. “Todo o CTB” amplia a prática para outros capítulos. O
          gabarito aparece depois que você responde ou abre o comentário. São exibidas somente
          provas de 2026, 2025 e 2024, nessa ordem. Os comentários não garantem a vigência da norma;
          confira o texto oficial.
        </p>
        <div className="quest-filters">
          <label>
            Matéria
            <select
              aria-label="Matéria das questões oficiais"
              value={materia}
              onChange={(e) => {
                setMateria(e.target.value);
                setAssunto(null);
              }}
            >
              <option>{QUEST_MATERIA}</option>
              <option>Legislação de Trânsito e CTB</option>
            </select>
          </label>
          <label>
            Assunto
            <select
              aria-label="Assunto das questões oficiais"
              value={selected}
              onChange={(e) => setAssunto(e.target.value)}
            >
              <option value="">Todo o CTB</option>
              {sortSubjects(subjects.data?.items ?? []).map((s) => (
                <option key={s} value={s}>
                  {subjectLabel(s)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" checked={prf} onChange={(e) => setPrf(e.target.checked)} />{" "}
            Somente provas PRF
          </label>
        </div>
        {subjects.isError && (
          <p role="alert">Não foi possível carregar os assuntos. Tente novamente.</p>
        )}
        <button
          className="button primary"
          disabled={fetching.isPending || subjects.isLoading}
          onClick={() => fetching.mutate({ data: { day, materia, assunto: selected, prf } })}
        >
          {fetching.isPending
            ? "Buscando questões..."
            : "Carregar Questões Oficiais Atualizadas (CEBRASPE)"}
        </button>
        <button
          className="button secondary"
          disabled={fetching.isPending || subjects.isLoading}
          onClick={() =>
            fetching.mutate({ data: { day, materia, assunto: selected, prf, nextBatch: true } })
          }
        >
          Carregar mais questões recentes
        </button>
        {message && <p role="status">{message}</p>}
        <p>
          {countLabel(questions.length, "questão oficial", "questões oficiais")} ·{" "}
          {countLabel(answers.length, "resposta salva", "respostas salvas")}. Questões inéditas
          complementam o simulado abaixo.
        </p>
      </div>
      {query.isError && (
        <div role="alert">
          Não foi possível carregar suas questões oficiais.{" "}
          <button onClick={() => query.refetch()}>Tentar novamente</button>
        </div>
      )}
      {questions.map((q) => {
        const answer = answers.find((a) => a.question_id === q.id);
        return (
          <div
            key={q.id}
            className="panel question-card"
            data-testid={`official-${q.quest_api_id}`}
          >
            <OfficialContent question={q} />
            <div className="question-choices">
              {[true, false].map((value) => (
                <button
                  key={String(value)}
                  className={`button secondary ${answer?.answer === value ? "chosen" : ""}`}
                  disabled={!!answer || answering.isPending}
                  onClick={() => answering.mutate({ data: { id: q.id, answer: value } })}
                >
                  {value ? "Certo" : "Errado"}
                </button>
              ))}
            </div>
            <button
              className="button secondary"
              disabled={answering.isPending}
              onClick={() => answering.mutate({ data: { id: q.id } })}
            >
              Revelar Gabarito Comentado
            </button>
            {(answer || (q.gabarito && q.ai_explanation)) && (
              <details
                className={`answer-explanation ${answer && q.gabarito ? (answer.answer === (q.gabarito === "C") ? "correct" : "incorrect") : ""}`}
                open
              >
                <summary>Gabarito Comentado</summary>
                {q.gabarito ? (
                  <strong>
                    {!answer
                      ? "Gabarito revelado"
                      : answer.answer === (q.gabarito === "C")
                        ? "Você acertou!"
                        : "Vamos revisar este ponto."}{" "}
                    · Gabarito oficial: {q.gabarito === "C" ? "Certo" : "Errado"}
                  </strong>
                ) : (
                  <p>
                    Sua resposta está salva. Confira o gabarito quando a consulta estiver
                    disponível.
                  </p>
                )}
                <h4>Base legal</h4>
                <p>{q.legal_basis ?? "Fundamento ainda não revisado."}</p>
                <h4>Gabarito Comentado</h4>
                {(q.ai_explanation ?? "Comentário ainda não disponível.")
                  .split("\n\n")
                  .map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                <small>
                  Comentário SEREI-PRF, não oficial. Confira a lei vigente e as normas aplicáveis à
                  data da prova.
                </small>
                {(!q.gabarito || !q.ai_explanation) && (
                  <button
                    className="button secondary"
                    disabled={answering.isPending}
                    onClick={() =>
                      answering.mutate({
                        data: { id: q.id, ...(answer ? { answer: answer.answer } : {}) },
                      })
                    }
                  >
                    Conferir gabarito e comentário
                  </button>
                )}
              </details>
            )}
          </div>
        );
      })}
    </>
  );
}
