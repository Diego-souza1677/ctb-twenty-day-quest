import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Check, Circle, Clock3, Sparkles } from "lucide-react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { catalogOptions } from "@/lib/study.queries";
import { useStudy } from "./study-provider";
import {
  scoreAnswers,
  studyDay,
  chapterStatus,
  CHAPTER_STATUS_LABEL,
  type Chapter,
} from "@/lib/study";
export function useChapters() {
  const { data: catalog } = useSuspenseQuery(catalogOptions);
  const { study } = useStudy();
  return catalog.map((c) => study?.chapters.find((p) => p.day_number === c.day_number) ?? c);
}
export function useStats() {
  const { study, loading } = useStudy();
  const complete = study?.chapters.filter((c) => c.status === "completed").length ?? 0;
  const score = scoreAnswers(study?.questions ?? [], study?.answers ?? []);
  return {
    loading,
    complete,
    lessons: study?.lessons.filter((l) => l.is_complete).length ?? 0,
    ...score,
  };
}
/** A failed read: says so plainly and lets the student retry, never a content status. */
export function QueryError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="empty-state panel" role="alert">
      <p className="error-message">{text}</p>
      <button className="button secondary" onClick={onRetry}>
        Tentar novamente
      </button>
    </div>
  );
}
/** Shown in place of a number while the student's progress is still loading. */
export function ValueSkeleton({ wide = false }: { wide?: boolean }) {
  return <span className={`value-skeleton ${wide ? "wide" : ""}`} aria-label="Carregando" />;
}
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function ChapterCard({
  chapter,
  compact = false,
  current = false,
}: {
  chapter: Chapter;
  compact?: boolean;
  current?: boolean;
}) {
  const { loading } = useStudy();
  const status = chapterStatus(chapter);
  const done = !loading && status === "completed";
  const started = !loading && status === "in_progress";
  return (
    <Link
      to="/aula/$dia"
      params={{ dia: String(chapter.day_number) }}
      className={`chapter-card ${current ? "current" : ""} ${compact ? "compact" : ""}`}
    >
      <div className="chapter-card-top">
        <span className="day-label">DIA {String(chapter.day_number).padStart(2, "0")}</span>
        <span
          className={`status ${done ? "done" : started ? "started" : current ? "available" : ""}`}
        >
          {loading ? (
            <ValueSkeleton />
          ) : (
            <>
              {done && <Check size={11} />}
              {started && <Clock3 size={11} />}
              {CHAPTER_STATUS_LABEL[status]}
            </>
          )}
        </span>
      </div>
      <div className="chapter-title-row">
        <div className="chapter-icon">
          <BookOpen size={19} />
        </div>
        <div>
          <span className="chapter-roman">CAPÍTULO {chapter.roman_numeral}</span>
          <h3>{chapter.title}</h3>
        </div>
      </div>
      <div className="chapter-card-bottom">
        <span>{chapter.article_range}</span>
        <ArrowRight size={16} />
      </div>
    </Link>
  );
}
export function WeeklyPlan({ week = 1 }: { week?: number }) {
  const chapters = useChapters().slice((week - 1) * 5, week * 5);
  const stats = useStats();
  const short = ["SEG", "TER", "QUA", "QUI", "SEX"];
  return (
    <div className="weekly-days">
      {chapters.map((c, i) => {
        const status = chapterStatus(c);
        const done = !stats.loading && status === "completed";
        const active = !stats.loading && c.day_number === stats.complete + 1;
        return (
          <Link
            to="/aula/$dia"
            params={{ dia: String(c.day_number) }}
            key={c.id}
            className={`week-day ${active ? "active" : ""} ${done ? "done" : ""}`}
          >
            <span>{short[i]}</span>
            <div className="week-day-circle">
              {done ? <Check size={17} /> : active ? <BookOpen size={17} /> : <Circle size={15} />}
            </div>
            <strong>Cap. {c.roman_numeral}</strong>
            <small>{stats.loading ? <ValueSkeleton /> : CHAPTER_STATUS_LABEL[status]}</small>
          </Link>
        );
      })}
    </div>
  );
}
export function StudyMethod() {
  return (
    <div className="method-card">
      <div className="method-heading">
        <span className="blue-icon">
          <Sparkles size={17} />
        </span>
        <h3>Estude com estratégia</h3>
      </div>
      <p>
        Mais do que ler a lei.
        <br />
        Entenda como a banca pensa.
      </p>
      <div className="method-item">
        <span>01</span>
        <div>
          <strong>Domine cada artigo</strong>
          <p>Explicações completas, inciso por inciso.</p>
        </div>
      </div>
      <div className="method-item">
        <span>02</span>
        <div>
          <strong>Leve para a rodovia</strong>
          <p>Casos práticos da atuação da PRF.</p>
        </div>
      </div>
      <div className="method-item">
        <span>03</span>
        <div>
          <strong>Pense como a Cebraspe</strong>
          <p>Questões Certo ou Errado comentadas.</p>
        </div>
      </div>
      <div className="method-footer">
        <ShieldLabel /> Uma preparação. Todos os detalhes.
      </div>
    </div>
  );
}
function ShieldLabel() {
  return <Check size={13} />;
}
export function RouteError() {
  return (
    <div className="empty-state">
      <BookOpen size={30} />
      <h2>Seus estudos já vão voltar.</h2>
      <p>Não foi possível carregar esta página. Tente novamente.</p>
      <button className="button secondary" onClick={() => window.location.reload()}>
        Tentar novamente
      </button>
    </div>
  );
}
export const pageMeta = (title: string, description: string) => ({
  meta: [
    { title: `${title} | SEREI-PRF` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} | SEREI-PRF` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ],
});
