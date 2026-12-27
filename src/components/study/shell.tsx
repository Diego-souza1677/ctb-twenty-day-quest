import { Link, useLocation } from "@tanstack/react-router";
import {
  LayoutDashboard,
  CalendarDays,
  BookOpen,
  ChartNoAxesCombined,
  ChevronRight,
  ChevronDown,
  ArrowUpRight,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  LifeBuoy,
  Shield,
  ListChecks,
  Repeat,
  Scale,
  Headphones,
  AudioLines,
  Landmark,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { catalogOptions } from "@/lib/study.queries";
import { useStudy } from "./study-provider";
import { ValueSkeleton } from "./shared";
import { chapterStatus, CHAPTER_STATUS_LABEL } from "@/lib/study";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
const navigation = [
  { to: "/", label: "Visão geral", icon: LayoutDashboard },
  { to: "/cronograma", label: "Cronograma", icon: CalendarDays },
  { to: "/aulas", label: "Minhas aulas", icon: BookOpen },
  { to: "/resolucoes", label: "Resoluções CONTRAN", icon: Scale },
  { to: "/trilhas", label: "Direito · Bloco III", icon: Landmark },
  { to: "/audios/ctb", label: "CTB em Áudio", icon: Headphones },
  { to: "/audios/resolucoes", label: "Resoluções em Áudio", icon: AudioLines },
  { to: "/questoes", label: "Questões", icon: ListChecks },
  { to: "/revisoes", label: "Revisões", icon: Repeat },
  { to: "/desempenho", label: "Desempenho", icon: ChartNoAxesCombined },
] as const;
export function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark">
        <Shield size={21} strokeWidth={1.9} />
      </div>
      <span>
        SEREI-<strong>PRF</strong>
        <small>O CAMINHO DA APROVAÇÃO</small>
      </span>
    </div>
  );
}
export function StudyShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { session, signIn, study, loading } = useStudy();
  const [mobile, setMobile] = useState(false);
  const client = useQueryClient();
  const { data: catalog } = useSuspenseQuery(catalogOptions);
  const chapters = catalog.map(
    (chapter) =>
      study?.chapters.find((saved) => saved.day_number === chapter.day_number) ?? chapter,
  );
  const name =
    (session?.user.user_metadata["full_name"] as string | undefined)?.split(" ")[0] || "Estudante";
  const completed = study?.chapters.filter((c) => c.status === "completed").length ?? 0;
  async function signOut() {
    await client.cancelQueries();
    client.clear();
    await supabase.auth.signOut();
    toast.success("Você saiu da sua conta.");
  }
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? "mobile-open" : ""}`}>
        <Link to="/" className="brand-link">
          <Brand />
        </Link>
        <button
          className="mobile-close icon-button"
          aria-label="Fechar menu"
          onClick={() => setMobile(false)}
        >
          <X size={20} />
        </button>
        <div className="workspace-label">ÁREA DE ESTUDOS</div>
        <nav aria-label="Navegação principal">
          {navigation.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setMobile(false)}
              className={`nav-link ${pathname === to || (to === "/aulas" && pathname.startsWith("/aula/")) || (to === "/questoes" && pathname.startsWith("/questoes/")) || (to === "/revisoes" && pathname.startsWith("/revisao/")) || (to === "/resolucoes" && pathname.startsWith("/resolucoes")) || (to === "/trilhas" && pathname.startsWith("/trilhas")) || pathname === `${to}/` ? "active" : ""}`}
            >
              <Icon size={18} />
              <span>{label}</span>
              {to === "/cronograma" && <span className="nav-count">20</span>}
            </Link>
          ))}
        </nav>
        <div className="sidebar-study-scroll">
          <div className="sidebar-course">
            <div className="sidebar-course-top">
              <ShieldCheck size={16} />
              <span>MISSÃO PRF</span>
              <span className="tiny-dot" />
            </div>
            <h3>SONHAR · ESTUDAR · PERTENCER</h3>
            <p>Se a vida não ficar mais fácil, trate de ficar mais forte.</p>
            <div className="sidebar-progress">
              <span>Progresso do Edital CTB</span>
              <strong>{loading ? <ValueSkeleton /> : `${completed}/20`}</strong>
            </div>
            <div className="progress-track">
              <i style={{ width: `${completed * 5}%` }} />
            </div>
            <Link to="/cronograma">
              Ver meu plano <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="sidebar-days-heading">SEU PLANO DE 20 DIAS</div>
          <nav className="sidebar-days" aria-label="Capítulos do CTB">
            {chapters.map((chapter) => (
              <Link
                key={chapter.id}
                to="/aula/$dia"
                params={{ dia: String(chapter.day_number) }}
                onClick={() => setMobile(false)}
                className={`sidebar-day ${pathname === `/aula/${chapter.day_number}` ? "active" : ""}`}
                aria-current={pathname === `/aula/${chapter.day_number}` ? "page" : undefined}
              >
                <span className="sidebar-day-title">
                  Dia {String(chapter.day_number).padStart(2, "0")}{" "}
                  <span>• Capítulo {chapter.roman_numeral}</span>
                </span>
                {loading ? (
                  <ValueSkeleton />
                ) : (
                  <span
                    className={`status ${chapterStatus(chapter) === "completed" ? "done" : chapterStatus(chapter) === "in_progress" ? "started" : ""}`}
                  >
                    {CHAPTER_STATUS_LABEL[chapterStatus(chapter)]}
                  </span>
                )}
              </Link>
            ))}
          </nav>
        </div>
        <div className="sidebar-bottom">
          <button
            onClick={() =>
              toast.info(
                "Comece pelo capítulo I: estude a apostila, ouça o resumo em áudio e pratique as questões.",
              )
            }
          >
            <LifeBuoy size={17} /> Guia de estudos <ArrowUpRight size={14} />
          </button>
          <div className="student-account">
            <div className="avatar">{name.slice(0, 1)}</div>
            <div>
              <strong>{session ? name : "Seu espaço de estudos"}</strong>
              <span>
                {session ? "Futuro policial rodoviário" : "Entre para salvar seu progresso"}
              </span>
            </div>
            <button
              className="icon-button"
              aria-label={session ? "Sair da conta" : "Entrar na conta"}
              onClick={session ? signOut : signIn}
            >
              {session ? <LogOut size={16} /> : <ChevronRight size={17} />}
            </button>
          </div>
        </div>
      </aside>
      <div className="main-wrapper">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button menu-toggle"
              aria-label="Abrir menu"
              onClick={() => setMobile(true)}
            >
              <Menu size={20} />
            </button>
            <span>Área de estudos</span>
            <ChevronRight size={13} />
            <strong>
              {navigation.find((n) => n.to === pathname)?.label ||
                (pathname.startsWith("/resolucoes")
                  ? "Resoluções CONTRAN"
                  : pathname.startsWith("/trilhas")
                    ? "Direito · Bloco III"
                    : "Minha aula")}
            </strong>
          </div>
          <div className="topbar-right">
            <span className="exam-label">
              <span className="tiny-dot" /> Preparação PRF
            </span>
            <span className="topbar-divider" />
            <button className="account-control" onClick={signIn}>
              <span className="avatar small">{name.slice(0, 1)}</span>
              <ChevronDown size={14} />
            </button>
          </div>
        </header>
        <main className="main-content">{children}</main>
        <footer className="footer">
          <span>Feito para quem tem a aprovação como destino.</span>
          <span>
            SEREI-PRF <span className="footer-dot">•</span> CTB · Lei nº 9.503/1997
          </span>
        </footer>
      </div>
    </div>
  );
}
