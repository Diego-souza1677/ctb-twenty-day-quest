import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { z } from "zod";
import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LessonMarkdown } from "@/components/study/lesson-markdown";
import { LessonAudioPlayer } from "@/components/study/lesson-audio-player";
import { Diagrams } from "@/components/study/diagrams";
import { lessonMaps } from "@/lib/mindmap";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCheck,
  ChevronRight,
  Download,
  GitBranch,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { catalogOptions } from "@/lib/study.queries";
import { getLesson, completeChapter, saveAnswer } from "@/lib/study.functions";
import {
  useChapterActivity,
  useListeningTime,
  useReadingProgress,
} from "@/components/study/chapter-activity";
import { scoreAnswers, type Question } from "@/lib/study";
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
  const get = useServerFn(getLesson),
    complete = useServerFn(completeChapter);
  // Opening the lesson changes nothing: a minute of audio, an answer or a quarter of the
  // handout marks it "Em estudo".
  const markStarted = useChapterActivity(day);
  const [audioPlaying, setAudioPlaying] = useState(false);
  useListeningTime(audioPlaying, () => markStarted("audio"));
  const handout = useRef<HTMLDivElement>(null);
  useReadingProgress(handout, () => markStarted("reading"));
  const query = useQuery({
    queryKey: ["lesson", session?.user.id, day],
    queryFn: () => get({ data: { day } }),
    enabled: ready && !!session,
    retry: false,
  });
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
  if (!chapter) return null;
  const tabs = [
    { value: "lesson", label: "Apostila Esquematizada", icon: BookOpen },
    { value: "diagrams", label: "Mapas Mentais", icon: GitBranch },
    {
      value: "quiz",
      label: query.isPending
        ? "Simulado"
        : practiceCount(officialQuestions.length, questions.length)
          ? `Simulado · ${practiceCount(officialQuestions.length, questions.length)} questões`
          : "Simulado",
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
          Ao exportar, o gabarito comentado das questões oficiais é montado na apostila. Isso pode
          levar alguns minutos.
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
      {!ready || (!!session && query.isPending) ? (
        <div className="empty-state" role="status">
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
        <div className="panel lesson-preparation">
          <Sparkles size={28} />
          <h2>Conteúdo em preparação</h2>
          <p>
            {session
              ? "Esta aula estará disponível em breve no seu cronograma. Enquanto isso, revise os capítulos anteriores e pratique questões."
              : "Entre na sua conta para acessar a aula deste capítulo e acompanhar seu progresso."}
          </p>
          <div className="lesson-feature-grid">
            <div className="lesson-feature">
              <BookOpen size={20} />
              <h3>Apostila Esquematizada</h3>
              <p>Todos os parágrafos e incisos, com linguagem clara e tabelas comparativas.</p>
            </div>
            <div className="lesson-feature">
              <ShieldCheck size={20} />
              <h3>Da lei para a rodovia</h3>
              <p>Aplicação prática e atenção às pegadinhas da banca.</p>
            </div>
            <div className="lesson-feature">
              <Target size={20} />
              <h3>Questões Comentadas Cebraspe</h3>
              <p>Certo ou Errado, com base legal e explicação do gabarito.</p>
            </div>
          </div>
          {!session && (
            <div className="preparation-footer">
              <button className="button primary" onClick={signIn}>
                Entrar para estudar
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {tab === "lesson" && (
            <>
              <LessonAudioPlayer
                key={day}
                chapterTitle={chapter.title}
                dayNumber={day}
                roteiroAudio={(lesson as { roteiro_audio?: string | null }).roteiro_audio}
                audioUrl={(lesson as { audio_url?: string | null }).audio_url}
                onPlayingChange={setAudioPlaying}
              />
              <div className="panel lesson-content" ref={handout}>
                <div className="markdown">
                  <LessonMarkdown text={lesson.content_markdown} lessonId={lesson.id}>
                    <div className="source-notice">
                      <strong>Atenção à legislação vigente.</strong> Esta aula segue o texto do CTB
                      adotado na plataforma. Confira eventuais alterações legais antes da prova.
                    </div>
                  </LessonMarkdown>
                </div>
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
              {lessonMaps(lesson.content_markdown).length > 0 && (
                <LessonMarkdown text={lesson.content_markdown} lessonId={lesson.id} mapsOnly />
              )}
              <Diagrams diagrams={lesson.diagrams} />
              {lessonMaps(lesson.content_markdown).length === 0 &&
                !(Array.isArray(lesson.diagrams) && lesson.diagrams.length > 0) && (
                  <div className="empty-state">
                    <h2>Mapas Mentais em preparação</h2>
                    <p>Em breve, os esquemas deste capítulo estarão disponíveis aqui.</p>
                  </div>
                )}
            </>
          )}
          {tab === "quiz" && (
            <>
              <Quiz key={day} questions={questions} answers={answers} day={day} />
              <p className="legal-note">
                <ShieldCheck size={14} /> Questões inéditas no padrão Cebraspe, elaboradas para
                estudo. Não são itens de provas oficiais.
              </p>
            </>
          )}
        </>
      )}
      <div className="print-handout">
        <div className="print-brand">SEREI-PRF · O caminho da aprovação</div>
        <h1>
          Capítulo {chapter.roman_numeral} — {chapter.title}
        </h1>
        <p>
          {chapter.article_range} · Lei nº 9.503/1997
          <br />
          Apostila Esquematizada. Confira com a legislação vigente antes da prova.
        </p>
        <div className="markdown">
          <LessonMarkdown
            text={lesson?.content_markdown ?? ""}
            {...(lesson ? { lessonId: lesson.id } : {})}
            printOnly
          >
            <Diagrams diagrams={lesson?.diagrams ?? []} />
          </LessonMarkdown>
        </div>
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
              <small>Gabarito oficial Cebraspe. Comentário SEREI-PRF, não oficial.</small>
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
          SEREI-PRF · Questões oficiais identificadas por prova; questões inéditas e comentários
          elaborados para estudo, não oficiais.
        </div>
      </div>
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
  const markStarted = useChapterActivity(day);
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: (r) => {
      if (r.error) toast.error(r.error);
      else {
        markStarted("answer");
        void client.invalidateQueries({ queryKey: ["lesson", session?.user.id, day] });
        refresh();
      }
    },
    onError: () => toast.error("Não foi possível salvar a resposta. Tente novamente."),
  });
  const score = scoreAnswers(questions, answers);
  if (!questions.length)
    return (
      <div className="panel empty-state" role="status">
        <Target size={28} />
        <h2>Questões inéditas em preparação</h2>
        <p>
          As questões inéditas deste capítulo ainda não estão disponíveis. Enquanto isso, pratique
          com as questões oficiais acima e revise a apostila.
        </p>
      </div>
    );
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
            {score.correct === 1 ? "acerto" : "acertos"} · {score.answered}/{questions.length}{" "}
            respondidas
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
