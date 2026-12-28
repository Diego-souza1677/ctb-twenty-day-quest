import { Link } from "@tanstack/react-router";
import { trackTitle } from "@/lib/learning";
import { countLabel, plural, ROMANS } from "@/lib/study";
import { usePerformance } from "./use-performance";
export function Diagnosis() {
  const perf = usePerformance();
  if (!perf.signedIn || perf.loading || perf.error) return null;
  const d = perf.diagnosis;
  if (!d.total) return null;
  return (
    <>
      <div className="panel progress-panel">
        <div className="section-heading">
          <h2>Diagnóstico de conhecimento</h2>
          {perf.toUnlock === 0 && <span className="status available">{d.level.toUpperCase()}</span>}
        </div>
        {perf.toUnlock > 0 && (
          <p className="source-notice" role="status">
            Responda mais {countLabel(perf.toUnlock, "questão", "questões")} para liberar seu
            diagnóstico.
          </p>
        )}
        <div className="results-row">
          <span>
            <strong>{d.total}</strong> {plural(d.total, "respondida", "respondidas")}
          </span>
          <span>
            <strong>{d.correct}</strong> {plural(d.correct, "acerto", "acertos")}
          </span>
          <span>
            <strong>{d.wrong}</strong> {plural(d.wrong, "erro", "erros")}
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
            · {r.correct}/{r.total} {plural(r.correct, "acerto", "acertos")} · {r.accuracy}%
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
        {perf.toUnlock > 0 ? (
          <p>Responda mais questões para receber recomendações.</p>
        ) : d.weakest.length ? (
          <ul>
            {d.weakest.map((s) => (
              <li key={s.name}>
                <strong>{s.name}</strong> — {s.accuracy}% em{" "}
                {countLabel(s.total, "questão", "questões")}. Releia a aula e refaça as questões
                deste ponto.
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
