import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  BookOpen,
  CheckCheck,
  Headphones,
  LifeBuoy,
  Network,
  Repeat,
  Target,
  X,
} from "lucide-react";

const STEPS = [
  {
    icon: BookOpen,
    title: "Leia a apostila",
    text: "Abra a aula do dia e leia a teoria esquematizada, com a base legal e o radar de pegadinhas.",
  },
  {
    icon: Headphones,
    title: "Ouça o áudio",
    text: "Escute o resumo em áudio da aula para fixar os pontos principais, no seu ritmo.",
  },
  {
    icon: Network,
    title: "Veja o mapa mental",
    text: "Na aba de mapas mentais, revise a estrutura do capítulo e os ganchos de memorização.",
  },
  {
    icon: Target,
    title: "Faça o simulado",
    text: "Responda às questões Certo ou Errado e leia o comentário de cada uma.",
  },
  {
    icon: CheckCheck,
    title: "Conclua a aula",
    text: "Toque em concluir quando terminar: é isso que marca o capítulo como concluído.",
  },
  {
    icon: Repeat,
    title: "Revise em 24 horas, 7 e 15 dias",
    text: "Ao concluir, suas revisões são agendadas. Faça cada uma no dia em que ela vencer.",
  },
] as const;

/** Sidebar "Guia de estudos": a panel with the study routine, step by step. */
export function StudyGuide({ onNavigate }: { onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button">
          <LifeBuoy size={17} /> Guia de estudos <ArrowUpRight size={14} />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content className="modal-content study-guide">
          <Dialog.Close className="modal-close" aria-label="Fechar">
            <X size={19} />
          </Dialog.Close>
          <Dialog.Title>Guia de estudos</Dialog.Title>
          <Dialog.Description>
            O passo a passo de cada capítulo, do primeiro contato com a lei até a revisão.
          </Dialog.Description>
          <ol className="study-guide-steps">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title}>
                <span className="study-guide-icon" aria-hidden="true">
                  <Icon size={17} />
                </span>
                <div>
                  <strong>
                    {i + 1}. {title}
                  </strong>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="study-guide-actions">
            <Link
              to="/aula/$dia"
              params={{ dia: "1" }}
              className="button primary"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
            >
              Começar pelo capítulo I
            </Link>
            <Link
              to="/revisoes"
              className="button secondary"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
            >
              Ver minhas revisões
            </Link>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
