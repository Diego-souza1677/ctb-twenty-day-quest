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
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { catalogOptions } from "@/lib/study.queries";
import { useStudy } from "./study-provider";
import { useReviewCounts } from "./use-reviews";
import { StudyGuide } from "./study-guide";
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
/**
 * Top-bar account control. While the session is being checked it does nothing; signed out it
 * opens the sign-in dialog; signed in it opens a menu with the account and its actions.
 */
function AccountMenu({ name, onSignOut }: { name: string; onSignOut: () => Promise<void> }) {
  const { session, ready, signIn } = useStudy();
  if (!ready)
    return (
      <button
        type="button"
        className="account-control"
        disabled
        aria-busy="true"
        aria-label="Verificando sua conta"
      >
        <span className="avatar small" aria-hidden="true" />
        <ChevronDown size={14} />
      </button>
    );
  if (!session)
    return (
      <button
        type="button"
        className="account-control"
        aria-label="Entrar na conta"
        onClick={signIn}
      >
        <span className="avatar small">E</span>
        <ChevronDown size={14} />
      </button>
    );
  const fullName = (session.user.user_metadata["full_name"] as string | undefined) || name;
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className="account-control" aria-label="Abrir menu da conta">
        <span className="avatar small">{fullName.slice(0, 1).toUpperCase()}</span>
        <ChevronDown size={14} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="account-menu"
          align="end"
          sideOffset={8}
          collisionPadding={12}
        >
          <div className="account-menu-identity">
            <strong>{fullName}</strong>
            {session.user.email && <span>{session.user.email}</span>}
          </div>
          <DropdownMenu.Separator className="account-menu-separator" />
          <DropdownMenu.Item asChild className="account-menu-item">
            <Link to="/desempenho">
              <ChartNoAxesCombined size={16} /> Desempenho
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item className="account-menu-item" onSelect={() => void onSignOut()}>
            <LogOut size={16} /> Sair da conta
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
export function StudyShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { session, signIn, study, loading, ready } = useStudy();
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
  const reviews = useReviewCounts();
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
              {to === "/revisoes" && reviews.due > 0 && (
                <span
                  className="nav-count due"
                  aria-label={`${reviews.due} revisões atrasadas ou para hoje`}
                >
                  {reviews.due}
                </span>
              )}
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
          <StudyGuide onNavigate={() => setMobile(false)} />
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
              disabled={!ready}
              onClick={session ? () => void signOut() : signIn}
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
            <AccountMenu name={name} onSignOut={signOut} />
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
