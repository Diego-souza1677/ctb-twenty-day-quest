import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ListChecks } from "lucide-react";
import { catalogOptions } from "@/lib/study.queries";
import {
  PageHeading,
  pageMeta,
  QueryError,
  RouteError,
  useChapters,
  ValueSkeleton,
} from "@/components/study/shared";
import { SignInGate } from "@/components/study/sign-in-gate";
import { useStudy } from "@/components/study/study-provider";
import { getBank, startBlock } from "@/lib/learning.functions";
import { getQuestSubjects } from "@/lib/quest.functions";
import { QUEST_MATERIA } from "@/lib/quest";
import { LEVELS, LEVEL_LABEL, type Level } from "@/lib/learning";
import { plural, subjectLabel } from "@/lib/study";
import { toast } from "sonner";
export const Route = createFileRoute("/questoes/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogOptions),
  head: () =>
    pageMeta(
      "Banco de Questões",
      "Blocos de 20 questões oficiais e inéditas, por capítulo, assunto e nível.",
    ),
  component: Bank,
  errorComponent: RouteError,
});
function Bank() {
  const chapters = useChapters();
  const { session } = useStudy();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [subjects, setSubjects] = useState<Record<number, string>>({});
  const client = useQueryClient();
  const subjectsFn = useServerFn(getQuestSubjects);
  const availableSubjects = useQuery({
    queryKey: ["bank-subjects", session?.user.id],
    queryFn: () => subjectsFn({ data: { materia: QUEST_MATERIA, q: "", page: 1 } }),
    enabled: !!session,
    staleTime: 300000,
  });
  const bankFn = useServerFn(getBank),
    startFn = useServerFn(startBlock);
  const bank = useQuery({
    queryKey: ["bank", session?.user.id],
    queryFn: () => bankFn(),
    enabled: !!session,
  });
  const start = useMutation({
    mutationFn: async (input: Parameters<typeof startFn>[0]) => {
      for (let step = 0; step < 40; step++) {
        const result = await startFn(input);
        if (!result.pending) return result;
        setMessage(`${result.count} de 20 questões prontas. Montando seu bloco…`);
      }
      return {
        id: null,
        pending: false,
        count: 0,
        note: null,
        error: "Sua montagem foi salva. Escolha o mesmo capítulo, assunto e nível para continuar.",
      };
    },
    onSuccess: (r) => {
      void client.invalidateQueries({ queryKey: ["bank"] });
      if (r.id) {
        if (r.note) toast.info(r.note);
        void navigate({ to: "/questoes/$bloco", params: { bloco: r.id } });
      } else setMessage(r.error ?? "Não foi possível abrir o bloco.");
    },
    onError: (e) => {
      console.error("startBlock request failed", e instanceof Error ? e.message : e);
      void client.invalidateQueries({ queryKey: ["bank"] });
      setMessage(
        "Não foi possível abrir o bloco agora. Toque em “Tentar de novo”: o mesmo bloco será reaproveitado.",
      );
    },
  });
  const blocks = bank.data ?? [];
  return (
    <>
      <PageHeading
        eyebrow="BANCO DE QUESTÕES"
        title="Questões oficiais e inéditas."
        description="Blocos de 20 questões por capítulo, assunto e nível: primeiro as de provas oficiais recentes (2026–2024), completadas por inéditas no padrão Cebraspe. Responda a todas antes de finalizar."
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
              <label className="bank-subject">
                Assunto
                <select
                  aria-label={`Assunto do capítulo ${c.roman_numeral}`}
                  value={subjects[c.day_number] ?? ""}
                  disabled={start.isPending}
                  onChange={(e) =>
                    setSubjects((previous) => ({ ...previous, [c.day_number]: e.target.value }))
                  }
                >
                  <option value="">Assunto principal do capítulo</option>
                  {(availableSubjects.data?.items ?? [])
                    .filter((subject) =>
                      subject
                        .toLowerCase()
                        .startsWith(`capítulo ${c.roman_numeral.toLowerCase()} -`),
                    )
                    .map((subject) => (
                      <option key={subject} value={subject}>
                        {subjectLabel(subject)}
                      </option>
                    ))}
                </select>
              </label>
              <div className="bank-levels">
                {LEVELS.map((l: Level) => {
                  const done = blocks.filter(
                    (b) =>
                      b.day_number === c.day_number && b.level === l && b.status === "finished",
                  ).length;
                  const open = blocks.some(
                    (b) =>
                      b.day_number === c.day_number &&
                      b.level === l &&
                      (b.status === "assembling" || b.status === "in_progress"),
                  );
                  return (
                    <button
                      key={l}
                      aria-busy={bank.isPending}
                      className={`button secondary level-${l}`}
                      disabled={start.isPending}
                      onClick={() => {
                        setMessage("");
                        start.mutate({
                          data: {
                            day: c.day_number,
                            level: l,
                            subject: subjects[c.day_number] ?? "",
                          },
                        });
                      }}
                    >
                      {LEVEL_LABEL[l]}
                      <small>
                        {bank.isPending ? (
                          <ValueSkeleton />
                        ) : open ? (
                          "Continuar"
                        ) : done ? (
                          `${done} feito(s)`
                        ) : (
                          "Novo bloco"
                        )}
                      </small>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {start.isPending && (
          <p className="muted" role="status">
            Montando seu bloco… Você pode retomar pelo mesmo capítulo, assunto e nível.
          </p>
        )}
        <div className="panel bank-panel">
          <h2>Seus blocos</h2>
          {bank.isPending ? (
            <p role="status">
              <ValueSkeleton wide />
            </p>
          ) : bank.isError ? (
            <QueryError
              text="Não foi possível carregar seus blocos."
              onRetry={() => void bank.refetch()}
            />
          ) : blocks.length === 0 ? (
            <p className="muted">
              <ListChecks size={15} /> Nenhum bloco ainda. Escolha um capítulo e um nível.
            </p>
          ) : (
            <ul className="block-list">
              {blocks.map((b) => (
                <li key={b.id}>
                  {b.status === "failed" ? (
                    <span>
                      Capítulo {chapters.find((c) => c.day_number === b.day_number)?.roman_numeral}{" "}
                      · {LEVEL_LABEL[b.level as Level]} · Montagem interrompida · {b.total}{" "}
                      {plural(b.total, "questão salva", "questões salvas")}{" "}
                      <button
                        type="button"
                        className="text-link"
                        disabled={start.isPending}
                        onClick={() => {
                          setMessage("");
                          start.mutate({
                            data: {
                              day: b.day_number,
                              level: b.level as Level,
                              subject: b.subject,
                            },
                          });
                        }}
                      >
                        Tentar de novo
                      </button>
                    </span>
                  ) : (
                    <Link to="/questoes/$bloco" params={{ bloco: b.id }}>
                      Capítulo {chapters.find((c) => c.day_number === b.day_number)?.roman_numeral}{" "}
                      · {LEVEL_LABEL[b.level as Level]} ·{" "}
                      {b.status === "finished"
                        ? `${b.correct}/${b.total} ${plural(b.correct, "acerto", "acertos")}`
                        : b.status === "assembling"
                          ? `Em preparação · ${b.total}/20`
                          : "Em andamento"}
                    </Link>
                  )}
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
