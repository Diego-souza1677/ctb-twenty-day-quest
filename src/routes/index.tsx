import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarDays,
  BookOpen,
  Target,
  CheckCheck,
  ArrowUpRight,
  Sparkles,
  Clock3,
  ChevronRight,
  Flag,
  Repeat,
} from "lucide-react";
import { catalogOptions } from "@/lib/study.queries";
import { useStudy } from "@/components/study/study-provider";
import {
  ChapterCard,
  WeeklyPlan,
  StudyMethod,
  useChapters,
  useStats,
  pageMeta,
  RouteError,
  ValueSkeleton,
} from "@/components/study/shared";
import { chapterStatus, nextChapter } from "@/lib/study";
import { usePerformance } from "@/components/study/use-performance";
import { useReviewCounts } from "@/components/study/use-reviews";
export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogOptions),
  head: () =>
    pageMeta(
      "Visão geral",
      "Sua preparação completa para a PRF. Domine o CTB, artigo por artigo, com aulas e questões Cebraspe.",
    ),
  component: Dashboard,
  errorComponent: RouteError,
});
function Dashboard() {
  const { session } = useStudy();
  const chapters = useChapters();
  const stats = useStats();
  // Same source as the performance page and its diagnosis.
  const perf = usePerformance();
  const reviews = useReviewCounts();
  const next = nextChapter(chapters);
  const loading = stats.loading;
  const name = (session?.user.user_metadata["full_name"] as string | undefined)?.split(" ")[0];
  return (
    <>
      <div className="page-heading dashboard-heading">
        <div>
          <div className="eyebrow greeting">
            <span className="greeting-dot" /> FOCO NO CAMINHO, OLHOS NA APROVAÇÃO
          </div>
          <h1>
            {name ? `Bons estudos, ${name}.` : "Sua aprovação começa aqui."}
            <span className="heading-period" />
          </h1>
          <p>Um plano claro. Um capítulo por dia. Você cada vez mais perto da PRF.</p>
        </div>
        <Link to="/cronograma" className="button secondary">
          <CalendarDays size={15} /> Meu cronograma
        </Link>
      </div>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">
            Capítulos concluídos{" "}
            <span className="stat-icon">
              <CheckCheck size={17} />
            </span>
          </div>
          <div className="stat-number">
            {loading ? <ValueSkeleton /> : stats.complete}
            <span>/ 20</span>
          </div>
          <div className="stat-bottom">
            <span className="stat-mini-track">
              <i style={{ width: `${loading ? 0 : stats.complete * 5}%` }} />
            </span>
            <span>{loading ? <ValueSkeleton /> : `${stats.complete * 5}% do CTB`}</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">
            Questões respondidas{" "}
            <span className="stat-icon">
              <Target size={17} />
            </span>
          </div>
          <div className="stat-number">
            {loading || perf.loading ? <ValueSkeleton /> : perf.answered}
            <span>questões</span>
          </div>
          <div className="stat-bottom">Cada questão é um passo à frente</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">
            Taxa de acerto{" "}
            <span className="stat-icon">
              <ChartIcon />
            </span>
          </div>
          <div className="stat-number">
            {loading || perf.loading ? <ValueSkeleton /> : perf.answered ? perf.accuracy : "—"}
            <span>%</span>
          </div>
          <div className="stat-bottom">
            {loading || perf.loading ? (
              <ValueSkeleton wide />
            ) : perf.answered ? (
              "Aulas, questões, blocos e revisões"
            ) : (
              "Seu desempenho começa na prática"
            )}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">
            Seu plano de estudos{" "}
            <span className="stat-icon">
              <CalendarDays size={17} />
            </span>
          </div>
          <div className="stat-number">
            20<span>dias de estudo</span>
          </div>
          <div className="stat-bottom">
            <span className="blue-dot" /> Segunda a sexta, no seu ritmo
          </div>
        </div>
      </div>
      {reviews.due > 0 && <ReviewAlert overdue={reviews.overdue} today={reviews.today} />}
      {next && (
        <div className="next-lesson">
          <div className="next-content">
            <div className="next-eyebrow">
              <span className="pulse-dot" /> SEU PRÓXIMO PASSO{" "}
              <span className="next-day">
                {loading ? (
                  <ValueSkeleton />
                ) : (
                  `DIA ${String(next.day_number).padStart(2, "0")} DE 20`
                )}
              </span>
            </div>
            <h2>{loading ? <ValueSkeleton wide /> : next.title}</h2>
            <p>
              {loading ? (
                <ValueSkeleton wide />
              ) : next.day_number === 1 ? (
                <>
                  Comece pela base. Construa uma preparação sólida,
                  <br className="desktop-break" /> artigo por artigo, sem deixar nenhum detalhe para
                  trás.
                </>
              ) : (
                <>
                  Continue de onde parou. Mais um capítulo rumo à aprovação,
                  <br className="desktop-break" /> artigo por artigo, sem deixar nenhum detalhe para
                  trás.
                </>
              )}
            </p>
            <div className="lesson-details">
              <span>
                <BookOpen size={14} /> Capítulo {next.roman_numeral}
              </span>
              <i />
              <span>{loading ? <ValueSkeleton /> : next.article_range}</span>
              <i />
              <span>
                <Target size={14} /> 15 questões comentadas
              </span>
            </div>
            <Link
              to="/aula/$dia"
              params={{ dia: String(next.day_number) }}
              className="button primary"
            >
              {chapterStatus(next) === "in_progress" || next.day_number > 1
                ? "Continuar meus estudos"
                : "Começar a estudar"}{" "}
              <ArrowRight size={16} />
            </Link>
            <span className="next-note">
              <Sparkles size={12} /> Sua aula completa, com foco na Cebraspe
            </span>
          </div>
          <div className="road-art" aria-hidden="true">
            <div className="road-orbit one" />
            <div className="road-orbit two" />
            <svg viewBox="0 0 330 270">
              <defs>
                <linearGradient id="road-fade" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--primary)" stopOpacity=".02" />
                  <stop offset="1" stopColor="var(--primary)" stopOpacity=".13" />
                </linearGradient>
              </defs>
              <path d="M138 30 L188 30 L310 266 L18 266 Z" fill="url(#road-fade)" />
              <path d="M140 30L31 266M186 30L297 266" stroke="var(--primary)" opacity=".5" />
              <path
                d="M161 49L161 62 M161 83L161 102 M162 128L162 159 M162 194L162 237"
                stroke="var(--primary)"
                strokeWidth="3"
                opacity=".7"
              />
              <path
                d="M105 114L218 114 M83 161L243 161 M58 216L270 216"
                stroke="var(--primary)"
                opacity=".08"
              />
              <circle cx="163" cy="33" r="15" fill="var(--card)" stroke="var(--primary)" />
              <path d="M156 33L161 38L170 28" fill="none" stroke="var(--primary)" strokeWidth="2" />
            </svg>
            <div className="road-destination">
              <Flag size={12} /> DESTINO: APROVAÇÃO
            </div>
            <div className="road-caption">CONSTÂNCIA É O SEU COMBUSTÍVEL.</div>
          </div>
        </div>
      )}
      <div className="dashboard-columns">
        <div className="dashboard-left">
          <section className="weekly-section">
            <div className="section-heading">
              <div>
                <h2>Seu plano nesta semana</h2>
                <p>Pequenos passos. Grandes resultados.</p>
              </div>
              <span className="week-tag">
                SEMANA 01 <span>/ 04</span>
              </span>
            </div>
            <WeeklyPlan />
            <div className="weekly-bottom">
              <span>
                <Clock3 size={13} /> Reserve um momento do seu dia para estudar.
              </span>
              <Link to="/cronograma">
                Ver cronograma completo <ArrowRight size={13} />
              </Link>
            </div>
          </section>
          <section className="chapters-section">
            <div className="section-heading">
              <div>
                <h2>Explore os capítulos</h2>
                <p>Todo o Código de Trânsito Brasileiro, organizado para você.</p>
              </div>
              <Link to="/cronograma" className="text-link">
                Ver todos <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="chapter-grid">
              {chapters.slice(0, 4).map((c) => (
                <ChapterCard key={c.id} chapter={c} current={c.day_number === next?.day_number} />
              ))}
            </div>
          </section>
        </div>
        <div className="dashboard-right">
          <StudyMethod />
          <div className="quote-card">
            <span className="quote-mark">“</span>
            <p>
              A disciplina leva você aonde
              <br />a motivação não consegue.
            </p>
            <div>UM DIA DE CADA VEZ.</div>
          </div>
        </div>
      </div>
      <div className="bottom-banner">
        <span className="bottom-banner-icon">
          <BookOpen size={19} />
        </span>
        <div>
          <strong>Da letra da lei à prática na rodovia.</strong>
          <p>Aulas aprofundadas, esquemas visuais e questões comentadas. Tudo em um só lugar.</p>
        </div>
        <Link to="/aulas">
          Conhecer minhas aulas <ChevronRight size={15} />
        </Link>
      </div>
    </>
  );
}
/** Shown only when reviews are overdue or due today; hidden at zero. */
function ReviewAlert({ overdue, today }: { overdue: number; today: number }) {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return (
    <div className="panel review-alert" role="status">
      <span className="review-alert-icon">
        <Repeat size={18} />
      </span>
      <div>
        <strong>
          {overdue > 0
            ? `Você tem ${plural(overdue, "revisão atrasada", "revisões atrasadas")}`
            : `Você tem ${plural(today, "revisão para hoje", "revisões para hoje")}`}
        </strong>
        <p>
          {overdue > 0 && today > 0
            ? `E mais ${plural(today, "revisão", "revisões")} para hoje. Revise agora para fixar o conteúdo.`
            : "Revise agora para fixar o conteúdo no momento certo."}
        </p>
      </div>
      <Link to="/revisoes" className="button primary">
        Ir para revisões <ArrowRight size={15} />
      </Link>
    </div>
  );
}
function ChartIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
    >
      <path d="M3 15V10M8 15V7M13 15V3M2 17H17" />
      <path d="M3 6L8 3L13 1" />
    </svg>
  );
}
