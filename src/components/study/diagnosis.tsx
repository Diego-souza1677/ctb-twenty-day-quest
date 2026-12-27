import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { useStudy } from "./study-provider";
import { getDiagnosisData } from "@/lib/learning.functions";
import { diagnose, trackTitle } from "@/lib/learning";
import { ROMANS } from "@/lib/study";
export function Diagnosis() {
  const { session } = useStudy();
  const fn = useServerFn(getDiagnosisData);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const q = useQuery({
    queryKey: ["diagnosis", session?.user.id],
    queryFn: () => fn(),
    enabled: !!session,
  });
  if (!session || !q.data) return null;
  const d = diagnose(q.data, timeZone);
  if (!d.total) return null;
  return (
    <>
      <div className="panel progress-panel">
        <div className="section-heading">
          <h2>Diagnóstico de conhecimento</h2>
          <span className="status available">{d.level.toUpperCase()}</span>
        </div>
        <div className="results-row">
          <span>
            <strong>{d.total}</strong> respondidas
          </span>
          <span>
            <strong>{d.correct}</strong> acertos
          </span>
          <span>
            <strong>{d.wrong}</strong> erros
          </span>
          <span>
            <strong>{d.accuracy}%</strong> de aproveitamento
          </span>
        </div>
        <p className="muted">
          Inclui aulas, questões oficiais, blocos do banco e revisões. Resultados anteriores são
          mantidos.
        </p>
      </div>
      <div className="panel origin-results">
        <h2>Aproveitamento por origem</h2>
        {d.byOrigin.map((r) => (
          <p key={r.name}>
            <strong>
              {r.name === "official" ? "Oficiais — CEBRASPE" : "Inéditas — Estilo CEBRASPE"}
            </strong>{" "}
            · {r.correct}/{r.total} acertos · {r.accuracy}%
          </p>
        ))}
        <p className="muted">
          As duas origens contribuem para o diagnóstico geral. Inéditas incluem a prática das aulas
          e revisões.
        </p>
      </div>
      <div className="panel">
        <h2>Evolução histórica</h2>
        <div className="history-chart" role="img" aria-label="Aproveitamento acumulado por dia">
          {d.history.slice(-30).map((h) => (
            <div
              key={h.name}
              title={`${h.name}: ${h.accuracy}% no dia, ${h.cumulative}% acumulado`}
            >
              <i style={{ height: `${Math.max(h.cumulative, 3)}%` }} />
              <small>
                {h.name.slice(8)}/{h.name.slice(5, 7)}
              </small>
            </div>
          ))}
        </div>
      </div>
      <div className="panel">
        <h2>Desempenho por trilha, capítulo e módulo</h2>
        <table className="diagnosis-table">
          <thead>
            <tr>
              <th>Capítulo / módulo</th>
              <th>Questões</th>
              <th>Acertos</th>
              <th>Aproveitamento</th>
            </tr>
          </thead>
          {d.byTrack.map((t) => (
            <tbody key={t.track}>
              <tr className="diagnosis-track-row">
                <th scope="rowgroup">{trackTitle(t.track)}</th>
                <th>{t.total}</th>
                <th>{t.correct}</th>
                <th>{t.accuracy}%</th>
              </tr>
              {t.units.map((c) => (
                <tr key={c.name}>
                  <td>
                    {c.track === "ctb"
                      ? `Capítulo ${ROMANS[c.number - 1] ?? c.number}`
                      : `Módulo ${String(c.number).padStart(2, "0")}`}
                  </td>
                  <td>{c.total}</td>
                  <td>{c.correct}</td>
                  <td>{c.accuracy}%</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <div className="panel">
        <h2>Desempenho por assunto</h2>
        <table className="diagnosis-table">
          <thead>
            <tr>
              <th>Assunto</th>
              <th>Questões</th>
              <th>Aproveitamento</th>
            </tr>
          </thead>
          <tbody>
            {d.bySubject.slice(0, 25).map((s) => (
              <tr key={s.name}>
                <td>{s.name}</td>
                <td>{s.total}</td>
                <td>{s.accuracy}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="panel trap-callout">
        <h2>Recomendações de estudo</h2>
        {d.weakest.length ? (
          <ul>
            {d.weakest.map((s) => (
              <li key={s.name}>
                <strong>{s.name}</strong> — {s.accuracy}% em {s.total} questão(ões). Releia a aula e
                refaça as questões deste ponto.
              </li>
            ))}
          </ul>
        ) : (
          <p>
            Nenhum assunto abaixo de 60%. Continue com as revisões e avance para os níveis mais
            difíceis.
          </p>
        )}
        <Link to="/revisoes" className="text-link">
          Ver minhas revisões
        </Link>
      </div>
    </>
  );
}
