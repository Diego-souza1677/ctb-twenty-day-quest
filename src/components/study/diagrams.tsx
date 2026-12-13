import { ArrowRight } from "lucide-react";
import type { Diagram } from "@/lib/study";

export function Diagrams({ diagrams }: { diagrams: unknown }) {
  const safe = Array.isArray(diagrams) ? (diagrams as Diagram[]) : [];
  return (
    <>
      {safe.map((diagram, i) => (
        <div className="panel diagram-panel" key={i}>
          <h3>{diagram.title}</h3>
          <div className="diagram-nodes">
            {diagram.nodes.map((node, j) => (
              <div key={j} style={{ display: "contents" }}>
                <div className="diagram-node">{node}</div>
                {j < diagram.nodes.length - 1 && <ArrowRight size={17} className="diagram-arrow" />}
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
