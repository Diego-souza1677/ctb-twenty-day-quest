import { LessonPdfButton } from "@/components/study/lesson-pdf-button";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BookOpen,
  CheckCheck,
  ChevronRight,
  Landmark,
  LoaderCircle,
  LogIn,
  ShieldCheck,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { LessonMarkdown } from "@/components/study/lesson-markdown";
import { LessonAudioPlayer } from "@/components/study/lesson-audio-player";
import { Diagrams } from "@/components/study/diagrams";
import { pageMeta, RouteError, QueryError } from "@/components/study/shared";
import { useStudy } from "@/components/study/study-provider";
import { moduleLabel } from "@/lib/contran";
import {
  LAW_PREPARING,
  LAW_TRACK_INFO,
  lawModule,
  lawTrackBySlug,
  type LawTrack,
} from "@/lib/tracks";
import { completeLawModule, getLawLesson, getLawProgress } from "@/lib/tracks.functions";

export const Route = createFileRoute("/trilhas/$trilha/$modulo")({
  loader: ({ params }) => {
    const track = lawTrackBySlug(params.trilha);
    const module = track ? lawModule(track, Number(params.modulo)) : undefined;
    if (!track || !module) throw notFound();
    return { track, info: LAW_TRACK_INFO[track], module };
  },
  head: ({ loaderData }) =>
    pageMeta(
      loaderData
        ? `${moduleLabel(loaderData.module.number)} · ${loaderData.module.title}`
        : "Direito · Bloco III",
      "Lei seca estudada por inteiro, com pegadinhas Cebraspe e revisões espaçadas.",
    ),
  component: LawLessonPage,
  errorComponent: RouteError,
  notFoundComponent: () => (
    <div className="empty-state">
      <h2>Este módulo não faz parte da trilha.</h2>
      <Link className="button secondary" to="/trilhas">
        Ver trilhas
      </Link>
    </div>
  ),
});

function LawLessonPage() {
  const { track, info, module } = Route.useLoaderData();
  const query = useQuery({
    queryKey: ["law-lesson", track, module.number],
    queryFn: () => getLawLesson({ data: { track, module: module.number } }),
    staleTime: 300000,
  });
  const lesson = query.data;
  return (
    <>
      <div className="lesson-breadcrumb">
        <Link to="/trilhas">Direito · Bloco III</Link>
        <ChevronRight size={12} />
        <Link to="/trilhas/$trilha" params={{ trilha: info.slug }}>
          {info.title}
        </Link>
        <ChevronRight size={12} />
        <span>{moduleLabel(module.number)}</span>
      </div>
      <div className="lesson-header">
        <div>
          <div className="eyebrow">
            {moduleLabel(module.number)} DE {info.modules.length} · {info.short.toUpperCase()}
          </div>
          <h1>{module.title}</h1>
          <p>{module.status === "pendente" ? "Conteúdo em preparação" : module.laws}</p>
          {lesson && <LessonPdfButton unit={{ kind: "law", track, module: module.number }} />}
        </div>
      </div>
      {query.isLoading ? (
        <div className="empty-state">
          <LoaderCircle className="spinner" size={26} />
          <h2>Preparando seu espaço de estudos...</h2>
        </div>
      ) : query.isError ? (
        <QueryError
          text="Não foi possível carregar este módulo."
          onRetry={() => void query.refetch()}
        />
      ) : !lesson ? (
        <div className="panel lesson-preparation">
          <Landmark size={28} />
          <h2>Conteúdo em preparação</h2>
          <p>{LAW_PREPARING}.</p>
          <div className="lesson-feature-grid">
            <div className="lesson-feature">
              <BookOpen size={20} />
              <h3>Lei seca por inteiro</h3>
              <p>Cada artigo do módulo, com penas, prazos e exceções em tabelas comparativas.</p>
            </div>
            <div className="lesson-feature">
              <ShieldCheck size={20} />
              <h3>Da lei para a rodovia</h3>
              <p>Como a regra aparece na atuação da PRF.</p>
            </div>
            <div className="lesson-feature">
              <Target size={20} />
              <h3>Radar Cebraspe</h3>
              <p>As trocas exatas que a banca faz em penas, verbos e exceções.</p>
            </div>
          </div>
        </div>
      ) : (
        <>
          <LessonAudioPlayer
            key={`${track}-${module.number}`}
            chapterTitle={lesson.title}
            dayNumber={module.number}
            fileLabel="modulo"
            roteiroAudio={lesson.roteiro_audio}
            audioUrl={lesson.audio_url}
          />
          <div className="panel lesson-content">
            <div className="markdown">
              <LessonMarkdown text={lesson.content_markdown} />
            </div>
          </div>
          <Diagrams diagrams={lesson.diagrams} />
          <div className="source-notice">
            <strong>Atenção à legislação vigente.</strong> Este módulo segue o texto legal adotado
            na plataforma. Confira eventuais alterações antes da prova.
          </div>
          <ModuleCompletion track={track} module={module.number} />
        </>
      )}
    </>
  );
}

/** The module text stays public; concluding it (and scheduling its reviews) needs an account. */
function ModuleCompletion({ track, module }: { track: LawTrack; module: number }) {
  const { session, ready, signIn } = useStudy();
  const client = useQueryClient();
  const progressFn = useServerFn(getLawProgress),
    completeFn = useServerFn(completeLawModule);
  const key = ["law-progress", session?.user.id, track, module];
  const progress = useQuery({
    queryKey: key,
    queryFn: () => progressFn({ data: { track, module } }),
    enabled: ready && !!session,
  });
  const completing = useMutation({
    mutationFn: completeFn,
    onSuccess: (r) => {
      if (r.error) toast.error(r.error);
      else toast.success("Módulo concluído! Suas revisões foram agendadas.");
      void client.invalidateQueries({ queryKey: key });
      void client.invalidateQueries({ queryKey: ["reviews"] });
    },
  });
  if (!ready) return null;
  if (!session)
    return (
      <div className="panel lesson-complete-row">
        <p>
          Entre na sua conta para concluir este módulo e agendar as revisões de 24 horas, 7 e 15
          dias.
        </p>
        <button className="button primary" onClick={signIn}>
          <LogIn size={15} />
          Entrar na conta
        </button>
      </div>
    );
  const completedAt = progress.data?.completedAt ?? null;
  return (
    <div className="panel lesson-complete-row">
      <p>
        {completedAt
          ? `Módulo concluído em ${new Date(completedAt).toLocaleDateString("pt-BR")}. Suas revisões estão na fila.`
          : "Leu o módulo? Conclua para agendar as revisões de 24 horas, 7 e 15 dias."}
      </p>
      <button
        className="button primary"
        disabled={progress.isPending || completing.isPending || !!completedAt}
        onClick={() =>
          completing.mutate({
            data: { track, module, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
          })
        }
      >
        <CheckCheck size={15} />
        {completedAt ? "Módulo concluído" : "Concluir módulo"}
      </button>
      {completedAt && (
        <Link to="/revisoes" className="button secondary">
          Ver revisões
        </Link>
      )}
    </div>
  );
}
