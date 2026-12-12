import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { z } from "zod";
import { useRef, useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LessonMarkdown } from "@/components/study/lesson-markdown";
import { LessonAudioPlayer } from "@/components/study/lesson-audio-player";
import { lessonMaps } from "@/lib/mindmap";
import { prepareLessonMaps } from "@/lib/mindmap.functions";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCheck,
  ChevronRight,
  Download,
  FileText,
  GitBranch,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { catalogOptions } from "@/lib/study.queries";
import {
  getLesson,
  syncCTB,
  generateBatch,
  completeChapter,
  saveAnswer,
  regenerateLessonAudioScript,
} from "@/lib/study.functions";
import { scoreAnswers, type Question, type Diagram } from "@/lib/study";
import {
  OfficialPractice,
  OfficialContent,
  useOfficialPractice,
} from "@/components/study/official-practice";
import { answerOfficialQuestion } from "@/lib/quest.functions";
import { practiceCount } from "@/lib/quest";
import { useStudy } from "@/components/study/study-provider";
import { useChapters, pageMeta, RouteError } from "@/components/study/shared";
export const Route = createFileRoute("/aula/$dia")({
  validateSearch: z.object({ tab: z.string().optional() }),
  loader: ({ params, context }) => {
    const day = Number(params.dia);
    if (!Number.isInteger(day) || day < 1 || day > 20) throw notFound();
    return context.queryClient.ensureQueryData(catalogOptions);
  },
  head: ({ params }) =>
    pageMeta(
      `Capítulo ${params.dia}`,
      "Estude o CTB artigo por artigo, com exemplos PRF, esquemas e simulado comentado.",
    ),
  component: LessonPage,
  errorComponent: RouteError,
  notFoundComponent: () => (
    <div className="empty-state">
      <h2>Este capítulo não faz parte do plano.</h2>
      <Link className="button secondary" to="/cronograma">
        Ver cronograma
      </Link>
    </div>
  ),
});
function LessonPage() {
  const { dia } = Route.useParams();
  const { tab = "lesson" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const day = Number(dia);
  const catalog = useChapters();
  const chapter = catalog.find((c) => c.day_number === day);
  const { session, ready, signIn, refresh } = useStudy();
  const queryClient = useQueryClient();
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 1 });
  const [error, setError] = useState("");
  const cancel = useRef(false);
  const get = useServerFn(getLesson),
    sync = useServerFn(syncCTB),
    generate = useServerFn(generateBatch),
    complete = useServerFn(completeChapter);
  const query = useQuery({
    queryKey: ["lesson", session?.user.id, day],
    queryFn: () => get({ data: { day } }),
    enabled: ready && !!session,
    retry: false,
  });
  const generation = useMutation({ mutationFn: generate });
  const prepareMaps = useServerFn(prepareLessonMaps);
  const mapGeneration = useMutation({ mutationFn: prepareMaps });
  const [mapsBusy, setMapsBusy] = useState(false);
  async function addMaps() {
    setMapsBusy(true);
    try {
      for (let i = 0; i < 100; i++) {
        if (cancel.current) break;
        const result = await mapGeneration.mutateAsync({ data: { day } });
        await queryClient.invalidateQueries({ queryKey: ["lesson", session?.user.id, day] });
        if (result.error) {
          toast.error(result.error);
          break;
        }
        if (result.done) {
          toast.success("Mapas mentais preparados!");
          break;
        }
      }
    } catch {
      toast.error("Não foi possível continuar. Os mapas preparados estão salvos.");
    } finally {
      setMapsBusy(false);
    }
  }
  const syncing = useMutation({ mutationFn: sync });
  const regenerateAudio = useServerFn(regenerateLessonAudioScript);
  const audioRegeneration = useMutation({ mutationFn: regenerateAudio });
  async function handleRegenerateAudio() {
    const result = await audioRegeneration.mutateAsync({ data: { day } });
    if (result.error) {
      toast.error(result.error);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["lesson", session?.user.id, day] });
    toast.success("Roteiro em áudio atualizado!");
  }
  const completing = useMutation({
    mutationFn: complete,
    onSuccess: (r) => {
      if (r.error) toast.error(r.error);
      else {
        toast.success("Mais um capítulo conquistado!");
        refresh();
      }
    },
    onError: () => toast.error("Não foi possível salvar seu progresso."),
  });
  useEffect(() => {
    cancel.current = false;
    return () => {
      cancel.current = true;
    };
  }, [day]);
  const lesson = query.data?.lesson;
  const official = useOfficialPractice(day);
  const officialQuestions = official.data?.questions ?? [];
  const printAnswer = useServerFn(answerOfficialQuestion);
  const printing = useMutation({ mutationFn: printAnswer });
  const [printBusy, setPrintBusy] = useState(false);
  async function exportHandout() {
    setPrintBusy(true);
    try {
      for (const q of officialQuestions) {
        if (
          !q.gabarito ||
          !q.ai_explanation ||
          !q.legal_basis ||
          q.legislative_audit_status === "pending"
        ) {
          const result = await printing.mutateAsync({ data: { id: q.id, forPrint: true } });
          if (result.error) {
            toast.error(result.error);
            return;
          }
        }
      }
      await official.refetch();
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      await Promise.all(
        Array.from(document.querySelectorAll<HTMLImageElement>(".print-handout img")).map((image) =>
          image.decode(),
        ),
      );
      window.print();
    } catch {
      toast.error("Não foi possível preparar o gabarito completo. Tente novamente.");
    } finally {
      setPrintBusy(false);
    }
  }
  const questions = query.data?.questions ?? [];
  const answers = query.data?.answers ?? [];
  async function prepare() {
    if (!session) {
      signIn();
      return;
    }
    setError("");
    setGenerating(true);
    cancel.current = false;
    try {
      if (!query.data?.chapter?.raw_markdown_text) {
        const result = await syncing.mutateAsync({ data: {} });
        if (result.error) {
          setError(result.error);
          return;
        }
        refresh();
      }
      for (let i = 0; i < 100; i++) {
        if (cancel.current) break;
        const result = await generation.mutateAsync({ data: { day } });
        if (result.error) {
          setError(result.error);
          break;
        }
        setProgress({ completed: result.completed ?? 1, total: result.total ?? 1 });
        await queryClient.invalidateQueries({ queryKey: ["lesson", session.user.id, day] });
        if (result.done) {
          toast.success("Sua aula completa está pronta. Bons estudos!");
          refresh();
          break;
        }
      }
    } catch {
      setError(
        "Não foi possível continuar agora. Seus trechos preparados estão salvos. Tente novamente.",
      );
    } finally {
      setGenerating(false);
      refresh();
    }
  }
  if (!chapter) return null;
  const tabs = [
    { value: "lesson", label: "Aula completa", icon: BookOpen },
    { value: "diagrams", label: "Esquemas visuais", icon: GitBranch },
    {
      value: "quiz",
      label: `Simulado · ${practiceCount(officialQuestions.length, questions.length || 15)} questões`,
      icon: Target,
    },
  ];
  return (
    <>
      <div className="lesson-breadcrumb">
        <Link to="/aulas">Minhas aulas</Link>
        <ChevronRight size={12} />
        <span>Capítulo {chapter.roman_numeral}</span>
      </div>
      <div className="lesson-header">
        <div>
          <div className="eyebrow">
            DIA {String(day).padStart(2, "0")} DE 20 · CAPÍTULO {chapter.roman_numeral}
          </div>
          <h1>{chapter.title}</h1>
          <p>{chapter.article_range} · CTB · Lei nº 9.503/1997</p>
        </div>
        <button
          className="button secondary"
          disabled={!lesson?.is_complete || printBusy || official.isLoading || official.isError}
          onClick={exportHandout}
        >
          <Download size={15} />{" "}
          {printBusy ? "Preparando gabarito completo..." : "Exportar Apostila PDF"}
        </button>
      </div>
      {officialQuestions.some(
        (q) =>
          !q.gabarito ||
          !q.ai_explanation ||
          !q.legal_basis ||
          q.legislative_audit_status === "pending",
      ) && (
        <p className="legal-note">
          Ao exportar, os gabaritos oficiais pendentes serão consultados na Quest API e os
          comentários preparados com IA. Isso usa sua cota e pode levar alguns minutos.
        </p>
      )}
      <div className="lesson-tabs">
        {tabs.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            className={tab === value ? "selected" : ""}
            onClick={() => navigate({ search: { tab: value } })}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>
      {tab === "quiz" && session && query.data?.chapter && (
        <OfficialPractice day={day} roman={chapter.roman_numeral} />
      )}
      {query.isLoading ? (
        <div className="empty-state">
          <LoaderCircle className="spinner" size={26} />
          <h2>Preparando seu espaço de estudos...</h2>
        </div>
      ) : query.isError ? (
        <div className="empty-state">
          <h2>Não foi possível carregar sua aula.</h2>
          <button className="button secondary" onClick={() => query.refetch()}>
            Tentar novamente
          </button>
        </div>
      ) : !lesson?.is_complete ? (
        <>
          <div className="panel lesson-preparation">
            <Sparkles size={28} />
            <h2>
              {lesson
                ? "Sua aula está tomando forma."
                : "Uma aula completa. Nenhum artigo deixado para trás."}
            </h2>
            <p>
              Prepare uma masterclass deste capítulo, com a base legal, explicações detalhadas,
              exemplos de abordagem PRF e um simulado no padrão Cebraspe.
            </p>
            <div className="lesson-feature-grid">
              <div className="lesson-feature">
                <BookOpen size={20} />
                <h3>Artigo por artigo</h3>
                <p>Todos os parágrafos e incisos, com linguagem clara e tabelas comparativas.</p>
              </div>
              <div className="lesson-feature">
                <ShieldCheck size={20} />
                <h3>Da lei para a rodovia</h3>
                <p>Aplicação prática e atenção às pegadinhas da banca.</p>
              </div>
              <div className="lesson-feature">
                <Target size={20} />
                <h3>15 questões comentadas</h3>
                <p>Certo ou Errado, com base legal e explicação do gabarito.</p>
              </div>
            </div>
            <div className="preparation-footer">
              <button className="button primary" disabled={generating} onClick={prepare}>
                {generating ? (
                  <LoaderCircle className="spinner" size={15} />
                ) : (
                  <Sparkles size={15} />
                )}{" "}
                {generating
                  ? "Preparando sua aula..."
                  : lesson
                    ? "Continuar preparação"
                    : "Gerar minha aula completa"}
              </button>
              <span>
                {session
                  ? "As referências da sua biblioteca serão consideradas."
                  : "Entre para preparar e salvar suas aulas."}
              </span>
            </div>
            {generating && (
              <div className="generation-status" role="status">
                <strong>
                  <LoaderCircle size={15} className="spinner" /> Estudando cada detalhe do capítulo
                </strong>
                <p>
                  Etapa {progress.completed} de {progress.total}. Cada trecho é salvo conforme fica
                  pronto.
                  <br />
                  Mantenha esta página aberta. A preparação pode levar alguns minutos.
                </p>
                <div className="progress-track">
                  <i style={{ width: `${(progress.completed / progress.total) * 100}%` }} />
                </div>
              </div>
            )}
            {error && (
              <div role="alert" className="error-message">
                {error}
              </div>
            )}
          </div>
          {lesson?.content_markdown && tab === "lesson" && (
            <div className="panel lesson-content" style={{ marginTop: 22 }}>
              <span className="status started">AULA EM PREPARAÇÃO</span>
              <div className="markdown">
                <LessonMarkdown text={lesson.content_markdown} lessonId={lesson.id} />
              </div>
            </div>
          )}
          <p className="legal-note">
            <ShieldCheck size={14} /> Aulas e questões geradas com IA para estudo. Confira a base
            legal com o texto vigente. As questões são inéditas, não oficiais.
          </p>
        </>
      ) : (
        <>
          {tab === "lesson" && (
            <>
              <LessonAudioPlayer
                chapterTitle={chapter.title}
                dayNumber={day}
                roteiroAudio={(lesson as { roteiro_audio?: string | null }).roteiro_audio}
                audioUrl={(lesson as { audio_url?: string | null }).audio_url}
                onRegenerate={handleRegenerateAudio}
                regenerating={audioRegeneration.isPending}
              />
              <div className="panel lesson-content">
                <div className="markdown">
                  <LessonMarkdown text={lesson.content_markdown} lessonId={lesson.id} />
                </div>
              </div>
              <div className="source-notice">
                <strong>Atenção à legislação vigente.</strong> Esta aula foi gerada com base na
                edição do CTB importada para seus estudos. Confira alterações legais antes da prova.
              </div>
              <div className="panel lesson-complete-row">
                <p>
                  {chapter.status === "completed"
                    ? "Você já conquistou este capítulo. Vamos ao próximo?"
                    : "Leu a aula? Marque seu avanço e pratique o simulado."}
                </p>
                <button
                  className="button primary"
                  disabled={completing.isPending || chapter.status === "completed"}
                  onClick={() =>
                    completing.mutate({
                      data: { day, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
                    })
                  }
                >
                  <CheckCheck size={15} />
                  {chapter.status === "completed" ? "Capítulo concluído" : "Marcar como concluído"}
                </button>
                <button
                  className="button secondary"
                  onClick={() => navigate({ search: { tab: "quiz" } })}
                >
                  Praticar questões <ArrowRight size={14} />
                </button>
              </div>
            </>
          )}
          {tab === "diagrams" && (
            <>
              <div className="section-heading">
                <div>
                  <h2>Visualize. Conecte. Memorize.</h2>
                  <p>Esquemas para consolidar os pontos-chave deste capítulo.</p>
                </div>
              </div>
              <div className="mindmap-prepare">
                <p>
                  Mapas ilustrativos por grupo de artigos, com gatilhos de memória e pegadinhas da
                  banca.
                </p>
                <button
                  type="button"
                  className="button secondary"
                  disabled={mapsBusy}
                  onClick={addMaps}
                >
                  <Sparkles size={15} />
                  {mapsBusy ? "Preparando mapas…" : "Preparar mapas mentais faltantes"}
                </button>
                <small>
                  Usa sua cota Gemini somente nos trechos ainda sem mapas. A aula e suas respostas
                  são preservadas.
                </small>
              </div>
              {lessonMaps(lesson.content_markdown).length > 0 && (
                <LessonMarkdown text={lesson.content_markdown} lessonId={lesson.id} mapsOnly />
              )}
              <Diagrams diagrams={lesson.diagrams} />
            </>
          )}
          {tab === "quiz" && (
            <>
              <Quiz questions={questions} answers={answers} day={day} />
              <p className="legal-note">
                <ShieldCheck size={14} /> Questões inéditas de estudo inspiradas no padrão
                CESPE/Cebraspe. Não são itens oficiais da PRF 2021.
              </p>
            </>
          )}
        </>
      )}
      <div className="print-handout">
        <div className="print-brand">PRF AulaGen · O caminho da aprovação</div>
        <h1>
          Capítulo {chapter.roman_numeral} — {chapter.title}
        </h1>
        <p>
          {chapter.article_range} · Lei nº 9.503/1997
          <br />
          Apostila de estudo gerada com IA. Confira com a legislação vigente antes da prova.
        </p>
        <div className="markdown">
          <LessonMarkdown
            text={lesson?.content_markdown ?? ""}
            {...(lesson ? { lessonId: lesson.id } : {})}
            printOnly
          />
        </div>
        <Diagrams diagrams={lesson?.diagrams ?? []} />
        <section className="print-questions">
          <h2>Simulado · Certo ou Errado</h2>
          {officialQuestions.map((q, i) => (
            <div className="print-question" key={q.id}>
              <strong>Questão oficial {i + 1}</strong>
              <OfficialContent question={q} />
              <p>( ) Certo &nbsp; ( ) Errado</p>
            </div>
          ))}
          {questions.map((q) => (
            <div className="print-question" key={q.id}>
              <strong>Questão {q.item_number}</strong>
              <p>{q.statement}</p>
              <p>( ) Certo &nbsp;&nbsp; ( ) Errado</p>
            </div>
          ))}
        </section>
        <section className="print-key">
          <h2>Gabarito completo e comentado</h2>
          {officialQuestions.map((q, i) => (
            <div className="print-question" key={q.id}>
              <strong>
                Oficial {i + 1}. {q.gabarito === "C" ? "CERTO" : "ERRADO"}
              </strong>
              <p>
                <b>Base legal:</b> {q.legal_basis}
              </p>
              <p>{q.legislative_status_note}</p>
              {(q.ai_explanation ?? "").split("\n\n").map((line, j) => (
                <p key={j}>{line}</p>
              ))}
              <small>Gabarito da Quest API; comentário gerado por IA, não oficial.</small>
            </div>
          ))}
          {questions.map((q) => (
            <div className="print-question" key={q.id}>
              <strong>
                {q.item_number}. {q.is_correct ? "CERTO" : "ERRADO"}
              </strong>
              <p>
                <b>Base legal:</b> {q.legal_basis}
              </p>
              <p>{q.detailed_explanation}</p>
            </div>
          ))}
        </section>
        <div className="print-footer">
          PRF AulaGen · Questões oficiais identificadas por prova; questões inéditas e comentários
          gerados por IA.
        </div>
      </div>
    </>
  );
}
function Diagrams({ diagrams }: { diagrams: unknown }) {
  const safe = Array.isArray(diagrams) ? (diagrams as Diagram[]) : [];
  return (
    <>
      {safe.map((diagram, i) => (
        <div className="panel diagram-panel" key={i}>
          <h3>{diagram.title}</h3>
          <div className="diagram-nodes">
            {diagram.nodes.map((node, j) => (
              <div key={j} style={{ display: "contents" }}>
                <div className="diagram-node">{node}</div>
                {j < diagram.nodes.length - 1 && <ArrowRight size={17} className="diagram-arrow" />}
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
function Quiz({
  questions,
  answers,
  day,
}: {
  questions: Question[];
  answers: { question_id: string; answer: boolean }[];
  day: number;
}) {
  const { session, refresh } = useStudy();
  const save = useServerFn(saveAnswer);
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: (r) => {
      if (r.error) toast.error(r.error);
      else {
        void client.invalidateQueries({ queryKey: ["lesson", session?.user.id, day] });
        refresh();
      }
    },
    onError: () => toast.error("Não foi possível salvar a resposta. Tente novamente."),
  });
  const score = scoreAnswers(questions, answers);
  return (
    <>
      <div className="panel quiz-summary">
        <div>
          <h2>Simulado padrão Cebraspe</h2>
          <p>Julgue cada item. Após responder, confira a base legal e o gabarito comentado.</p>
        </div>
        <div className="quiz-score">
          {score.correct}
          <span>
            {" "}
            / {score.answered} acertos · {score.answered}/15 respondidas
          </span>
        </div>
      </div>
      {questions.map((q) => {
        const answer = answers.find((a) => a.question_id === q.id);
        const correct = answer?.answer === q.is_correct;
        return (
          <div className="panel question-card" key={q.id} data-testid={`question-${q.item_number}`}>
            <div className="question-meta">
              <span>QUESTÃO {String(q.item_number).padStart(2, "0")}</span>
              <span>INÉDITA · ESTILO CESPE/CEBRASPE</span>
            </div>
            <p className="question-statement">{q.statement}</p>
            <div className="question-choices">
              {[true, false].map((value) => (
                <button
                  key={String(value)}
                  className={`button secondary ${answer?.answer === value ? "chosen" : ""}`}
                  disabled={!!answer || mutation.isPending}
                  onClick={() => mutation.mutate({ data: { question_id: q.id, answer: value } })}
                >
                  {value ? "Certo" : "Errado"}
                  {answer?.answer === value && <Check size={13} />}
                </button>
              ))}
            </div>
            {answer && (
              <details className={`answer-explanation ${correct ? "correct" : "incorrect"}`} open>
                <summary>Gabarito comentado</summary>
                <div className={`answer-result ${correct ? "correct" : "incorrect"}`}>
                  {correct ? <Check size={16} /> : <X size={16} />}{" "}
                  {correct ? "Você acertou!" : "Vamos revisar este ponto."} · Gabarito:{" "}
                  {q.is_correct ? "Certo" : "Errado"}
                </div>
                <h4>Base legal</h4>
                <p>{q.legal_basis}</p>
                <h4>Gabarito comentado</h4>
                <p>{q.detailed_explanation}</p>
              </details>
            )}
          </div>
        );
      })}
    </>
  );
}
