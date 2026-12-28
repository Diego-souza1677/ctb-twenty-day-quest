import { LessonPdfButton } from "@/components/study/lesson-pdf-button";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BookOpen,
  CheckCheck,
  ChevronRight,
  LoaderCircle,
  LogIn,
  Scale,
  ShieldCheck,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { LessonMarkdown } from "@/components/study/lesson-markdown";
import { LessonAudioPlayer } from "@/components/study/lesson-audio-player";
import { Diagrams } from "@/components/study/diagrams";
import { pageMeta, RouteError, QueryError } from "@/components/study/shared";
import { CONTRAN_MODULES, CONTRAN_PREPARING, contranModule, moduleLabel } from "@/lib/contran";
import { useStudy } from "@/components/study/study-provider";
import {
  completeContranModule,
  getContranLesson,
  getContranProgress,
} from "@/lib/contran.functions";

export const Route = createFileRoute("/resolucoes/$modulo")({
  loader: ({ params }) => {
    const module = contranModule(Number(params.modulo));
    if (!module) throw notFound();
    return module;
  },
  head: ({ loaderData }) =>
    pageMeta(
      loaderData ? `${moduleLabel(loaderData.number)} · ${loaderData.title}` : "Resoluções CONTRAN",
      "Resolução do CONTRAN estudada por inteiro, com fiscalização PRF e pegadinhas Cebraspe.",
    ),
  component: ContranLessonPage,
  errorComponent: RouteError,
  notFoundComponent: () => (
    <div className="empty-state">
      <h2>Este módulo não faz parte da trilha.</h2>
      <Link className="button secondary" to="/resolucoes">
        Ver módulos
      </Link>
    </div>
  ),
});

function ContranLessonPage() {
  const module = Route.useLoaderData();
  const query = useQuery({
    queryKey: ["contran-lesson", module.number],
    queryFn: () => getContranLesson({ data: { module: module.number } }),
    staleTime: 300000,
  });
  const lesson = query.data;
  return (
    <>
      <div className="lesson-breadcrumb">
        <Link to="/resolucoes">Resoluções CONTRAN</Link>
        <ChevronRight size={12} />
        <span>{moduleLabel(module.number)}</span>
      </div>
      <div className="lesson-header">
        <div>
          <div className="eyebrow">
            {moduleLabel(module.number)} DE {CONTRAN_MODULES.length} · RESOLUÇÕES CONTRAN
          </div>
          <h1>{module.title}</h1>
          <p>{module.resolutions}</p>
          {lesson && <LessonPdfButton unit={{ kind: "contran", module: module.number }} />}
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
          <Scale size={28} />
          <h2>Conteúdo em preparação</h2>
          <p>{CONTRAN_PREPARING}.</p>
          <div className="lesson-feature-grid">
            <div className="lesson-feature">
              <BookOpen size={20} />
              <h3>Resolução por inteiro</h3>
              <p>Dispositivos, exceções, anexos, prazos e valores, com tabelas comparativas.</p>
            </div>
            <div className="lesson-feature">
              <ShieldCheck size={20} />
              <h3>Da norma para a rodovia</h3>
              <p>Como a PRF fiscaliza cada regra na abordagem.</p>
            </div>
            <div className="lesson-feature">
              <Target size={20} />
              <h3>Radar Cebraspe</h3>
              <p>As trocas exatas que a banca faz em números, faixas e exceções.</p>
            </div>
          </div>
        </div>
      ) : (
        <>
          <LessonAudioPlayer
            key={module.number}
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
            <strong>Atenção à legislação vigente.</strong> Este módulo segue o texto das resoluções
            adotado na plataforma. Confira eventuais alterações antes da prova.
          </div>
          <ModuleCompletion module={module.number} />
        </>
      )}
    </>
  );
}

/** The module text stays public; concluding it (and scheduling its reviews) needs an account. */
function ModuleCompletion({ module }: { module: number }) {
  const { session, ready, signIn } = useStudy();
  const client = useQueryClient();
  const progressFn = useServerFn(getContranProgress),
    completeFn = useServerFn(completeContranModule);
  const key = ["contran-progress", session?.user.id, module];
  const progress = useQuery({
    queryKey: key,
    queryFn: () => progressFn({ data: { module } }),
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
            data: { module, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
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
