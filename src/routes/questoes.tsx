import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ListChecks } from "lucide-react";
import { catalogOptions } from "@/lib/study.queries";
import { PageHeading, pageMeta, RouteError, useChapters } from "@/components/study/shared";
import { SignInGate } from "@/components/study/sign-in-gate";
import { useStudy } from "@/components/study/study-provider";
import { getBank, startBlock } from "@/lib/learning.functions";
import { LEVELS, LEVEL_LABEL, type Level } from "@/lib/learning";
export const Route = createFileRoute("/questoes")({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogOptions),
  head: () =>
    pageMeta("Banco de Questões", "Blocos de 20 questões oficiais CEBRASPE por capítulo e nível."),
  component: Bank,
  errorComponent: RouteError,
});
function Bank() {
  const chapters = useChapters();
  const { session } = useStudy();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const bankFn = useServerFn(getBank),
    startFn = useServerFn(startBlock);
  const bank = useQuery({
    queryKey: ["bank", session?.user.id],
    queryFn: () => bankFn(),
    enabled: !!session,
  });
  const start = useMutation({
    mutationFn: startFn,
    onSuccess: (r) => {
      if (r.id) void navigate({ to: "/questoes/$bloco", params: { bloco: r.id } });
      else setMessage(r.error ?? "Não foi possível abrir o bloco.");
    },
    onError: () => setMessage("Não foi possível abrir o bloco. Tente novamente."),
  });
  const blocks = bank.data ?? [];
  return (
    <>
      <PageHeading
        eyebrow="BANCO DE QUESTÕES"
        title="Questões oficiais CEBRASPE."
        description="Blocos de 20 questões Certo ou Errado de provas de 2026 a 2024, por capítulo e nível. O gabarito só aparece ao finalizar."
      />
      <SignInGate text="Seus blocos e respostas ficam salvos na sua conta.">
        {message && (
          <p className="source-notice" role="status">
            {message}
          </p>
        )}
        <div className="bank-grid">
          {chapters.map((c) => (
            <div className="panel bank-card" key={c.id}>
              <span className="day-label">CAPÍTULO {c.roman_numeral}</span>
              <h3>{c.title}</h3>
              <div className="bank-levels">
                {LEVELS.map((l: Level) => {
                  const done = blocks.filter(
                    (b) =>
                      b.day_number === c.day_number && b.level === l && b.status === "finished",
                  ).length;
                  const open = blocks.some(
                    (b) =>
                      b.day_number === c.day_number && b.level === l && b.status === "in_progress",
                  );
                  return (
                    <button
                      key={l}
                      className={`button secondary level-${l}`}
                      disabled={start.isPending}
                      onClick={() => {
                        setMessage("");
                        start.mutate({ data: { day: c.day_number, level: l } });
                      }}
                    >
                      {LEVEL_LABEL[l]}
                      <small>{open ? "Continuar" : done ? `${done} feito(s)` : "Novo bloco"}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {start.isPending && <p className="muted">Montando seu bloco…</p>}
        <div className="panel bank-panel">
          <h2>Seus blocos</h2>
          {blocks.length === 0 ? (
            <p className="muted">
              <ListChecks size={15} /> Nenhum bloco ainda. Escolha um capítulo e um nível.
            </p>
          ) : (
            <ul className="block-list">
              {blocks.map((b) => (
                <li key={b.id}>
                  <Link to="/questoes/$bloco" params={{ bloco: b.id }}>
                    Capítulo {chapters.find((c) => c.day_number === b.day_number)?.roman_numeral} ·{" "}
                    {LEVEL_LABEL[b.level as Level]} ·{" "}
                    {b.status === "finished" ? `${b.correct}/${b.total} acertos` : "Em andamento"}
                  </Link>
                  <span className="muted">
                    {new Date(b.created_at).toLocaleDateString("pt-BR")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SignInGate>
    </>
  );
}
