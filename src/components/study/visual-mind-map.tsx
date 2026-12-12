import { useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  Car,
  Check,
  Clock,
  FileCheck,
  GitBranch,
  Maximize2,
  RotateCcw,
  Scale,
  Shield,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import { TransformWrapper, TransformComponent } from "react-zoom-pan-pinch";
import { wrapMapText, type MindMap } from "@/lib/mindmap";
const icons: Record<string, LucideIcon> = {
  shield: Shield,
  "shield-check": Shield,
  car: Car,
  scale: Scale,
  clock: Clock,
  "file-check": FileCheck,
  "alert-triangle": AlertTriangle,
  check: Check,
  "git-branch": GitBranch,
};
function Lines({
  text,
  x,
  y,
  width,
  className,
  lineHeight = 19,
}: {
  text: string;
  x: number;
  y: number;
  width: number;
  className?: string;
  lineHeight?: number;
}) {
  return (
    <text x={x} y={y} className={className}>
      {wrapMapText(text, width).map((line, i) => (
        <tspan x={x} dy={i ? lineHeight : 0} key={i}>
          {line}
        </tspan>
      ))}
    </text>
  );
}
function MapSvg({
  map,
  collapsed,
  toggle,
  print = false,
}: {
  map: MindMap;
  collapsed: Set<number>;
  toggle: (i: number) => void;
  print?: boolean;
}) {
  const id = useId();
  const rows = Math.ceil(map.branches.length / 2);
  const heights = Array.from({ length: rows }, (_, row) =>
    Math.max(
      ...map.branches
        .slice(row * 2, row * 2 + 2)
        .map(
          (b) =>
            100 +
            wrapMapText(b.title, 25).length * 20 +
            wrapMapText(b.mnemonic_hook, 32).length * 17 +
            b.leaves.reduce((n, leaf) => n + wrapMapText(leaf, 32).length * 17 + 14, 0),
        ),
    ),
  );
  const height = heights.reduce((n, h) => n + h + 28, 28);
  const labelHeight = wrapMapText(map.central_node.label, 20).length * 22;
  const hubHeight = 84 + labelHeight + wrapMapText(map.central_node.subtitle, 28).length * 17;
  const hubY = height / 2 - hubHeight / 2;
  const CentralIcon = icons[map.central_node.icon_name] ?? Shield;
  return (
    <svg
      viewBox={`0 0 1000 ${height}`}
      role="img"
      aria-labelledby={id}
      className={`mindmap-svg ${print ? "mindmap-print-svg" : ""}`}
    >
      <title id={id}>{map.title} — mapa mental ilustrativo de memorização</title>
      {map.branches.map((branch, i) => {
        const row = Math.floor(i / 2),
          left = i % 2 === 0;
        const y = heights.slice(0, row).reduce((n, h) => n + h + 28, 28);
        const target = y + (heights[row] ?? 0) / 2;
        return (
          <path
            key={i}
            d={`M ${left ? 385 : 615} ${height / 2} C ${left ? 355 : 645} ${height / 2}, ${left ? 365 : 635} ${target}, ${left ? 350 : 650} ${target}`}
            className={`mindmap-link mindmap-${branch.color}`}
          />
        );
      })}
      <g className="mindmap-hub">
        <rect x="385" y={hubY} width="230" height={hubHeight} rx="24" />
        <CentralIcon x={484} y={hubY + 17} width={32} height={32} className="mindmap-hub-icon" />
        <Lines
          text={map.central_node.label}
          x={500}
          y={hubY + 73}
          width={20}
          lineHeight={22}
          className="mindmap-hub-title"
        />
        <Lines
          text={map.central_node.subtitle}
          x={500}
          y={hubY + 83 + labelHeight}
          width={28}
          lineHeight={17}
          className="mindmap-hub-subtitle"
        />
      </g>
      {map.branches.map((branch, i) => {
        const row = Math.floor(i / 2),
          x = i % 2 === 0 ? 20 : 650;
        const y = heights.slice(0, row).reduce((n, h) => n + h + 28, 28);
        const h = heights[row] ?? 220;
        const Icon = icons[branch.icon] ?? GitBranch;
        const titleLines = wrapMapText(branch.title, 25).length;
        const hookY = y + 43 + titleLines * 20;
        const hookHeight = wrapMapText(branch.mnemonic_hook, 32).length * 17 + 18;
        let leafY = hookY + hookHeight + 26;
        const hidden = !print && collapsed.has(i);
        return (
          <g key={i} className={`mindmap-branch mindmap-${branch.color}`}>
            <rect
              x={x}
              y={y}
              width="330"
              height={hidden ? hookY + hookHeight - y + 14 : h}
              rx="18"
              className="mindmap-card-bg"
            />
            <rect
              x={x}
              y={y + 16}
              width="4"
              height={hidden ? 65 : h - 32}
              rx="2"
              className="mindmap-color-bar"
            />
            <Icon x={x + 18} y={y + 20} width={24} height={24} className="mindmap-branch-icon" />
            <Lines
              text={branch.title}
              x={x + 52}
              y={y + 38}
              width={25}
              className="mindmap-branch-title"
            />
            <rect
              x={x + 18}
              y={hookY - 13}
              width="294"
              height={hookHeight}
              rx="9"
              className="mindmap-hook-bg"
            />
            <Lines
              text={branch.mnemonic_hook}
              x={x + 29}
              y={hookY + 3}
              width={32}
              lineHeight={17}
              className="mindmap-hook"
            />
            {!hidden &&
              branch.leaves.map((leaf, j) => {
                const currentY = leafY,
                  lines = wrapMapText(leaf, 32).length;
                leafY += lines * 17 + 14;
                return (
                  <g key={j}>
                    <rect
                      x={x + 38}
                      y={currentY - 15}
                      width="274"
                      height={lines * 17 + 8}
                      rx="7"
                      className="mindmap-leaf-bg"
                    />
                    <path
                      d={`M ${x + 23} ${hookY + hookHeight - 13} V ${currentY - 5} H ${x + 33}`}
                      className="mindmap-leaf-link"
                    />
                    <circle cx={x + 33} cy={currentY - 5} r="3" className="mindmap-color-bar" />
                    <Lines
                      text={leaf}
                      x={x + 44}
                      y={currentY}
                      width={32}
                      lineHeight={17}
                      className={`mindmap-leaf ${leaf.includes("Pegadinha") ? "mindmap-trap" : ""}`}
                    />
                  </g>
                );
              })}
            {!print && (
              <g
                role="button"
                tabIndex={0}
                aria-label={`${hidden ? "Expandir" : "Recolher"} ramo ${branch.title}`}
                aria-expanded={!hidden}
                onClick={() => toggle(i)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggle(i);
                  }
                }}
                className="mindmap-branch-toggle"
              >
                <rect x={x + 18} y={y + h - 28} width="294" height="22" rx="6" />
                <text x={x + 165} y={y + h - 12}>
                  {hidden ? "+ Expandir detalhes" : "− Recolher detalhes"}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
export function VisualMindMap({
  map,
  illustrationUrl,
  onIllustrate,
  illustrationBusy = false,
  printOnly = false,
}: {
  map: MindMap;
  illustrationUrl?: string;
  onIllustrate?: () => void;
  illustrationBusy?: boolean;
  printOnly?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(new Set<number>());
  const [large, setLarge] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (large) dialog.current?.showModal();
    else if (dialog.current?.open) dialog.current.close();
  }, [large]);
  const toggle = (i: number) =>
    setCollapsed((old) => {
      const next = new Set(old);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  const interactive = (
    <TransformWrapper
      minScale={0.75}
      maxScale={2.5}
      initialScale={1}
      wheel={{ step: 0.04 }}
      doubleClick={{ disabled: true }}
      panning={{ disabled: true }}
    >
      {({ zoomIn, zoomOut, resetTransform }) => (
        <>
          <div className="mindmap-zoom">
            <button type="button" aria-label="Ampliar mapa" onClick={() => zoomIn()}>
              <ZoomIn size={16} />
            </button>
            <button type="button" aria-label="Reduzir mapa" onClick={() => zoomOut()}>
              <ZoomOut size={16} />
            </button>
            <button type="button" aria-label="Restaurar mapa" onClick={() => resetTransform()}>
              <RotateCcw size={16} />
            </button>
            <span>Use a roda ou o gesto de pinça para ampliar.</span>
          </div>
          <TransformComponent
            wrapperClass="mindmap-transform"
            contentClass="mindmap-transform-content"
          >
            <MapSvg map={map} collapsed={collapsed} toggle={toggle} />
          </TransformComponent>
        </>
      )}
    </TransformWrapper>
  );
  return (
    <section
      className={`visual-mindmap ${printOnly ? "mindmap-print-only" : ""}`}
      aria-label={map.title}
    >
      <header className="mindmap-header">
        <div>
          <span className="mindmap-eyebrow">
            <GitBranch size={14} /> MAPA MENTAL · MEMORIZAÇÃO
          </span>
          <h3>{map.title}</h3>
        </div>
        {!printOnly && (
          <div className="mindmap-actions">
            <button
              type="button"
              onClick={() =>
                setCollapsed(collapsed.size ? new Set() : new Set(map.branches.map((_, i) => i)))
              }
            >
              {collapsed.size ? "Expandir todos" : "Recolher todos"}
            </button>
            <button type="button" onClick={() => setLarge(true)}>
              <Maximize2 size={15} /> Tela ampla
            </button>
          </div>
        )}
      </header>
      {!printOnly && <div className="mindmap-interactive">{interactive}</div>}
      <MapSvg map={map} collapsed={new Set()} toggle={() => {}} print />
      {!printOnly && onIllustrate && !illustrationUrl && (
        <footer className="mindmap-footer">
          <button type="button" disabled={illustrationBusy} onClick={onIllustrate}>
            <Sparkles size={15} />
            {illustrationBusy ? "Preparando cena…" : "Ilustrar Conceito com IA"}
          </button>
          <small>Opcional · Usa sua cota Gemini uma vez por mapa.</small>
        </footer>
      )}
      {illustrationUrl && (
        <figure className="mindmap-illustration">
          <img
            src={illustrationUrl}
            alt={`Cena visual de memorização: ${map.title}`}
            width={1024}
            height={768}
            loading={printOnly ? "eager" : "lazy"}
          />
          <figcaption>
            Cena ilustrativa gerada com IA · Confira as regras no texto legal, não na imagem.
          </figcaption>
        </figure>
      )}
      <p className="mindmap-caption">
        Conecte os ramos, recorde os gatilhos e confira a base legal. Material de memorização gerado
        com IA.
      </p>
      {!printOnly && (
        <dialog ref={dialog} className="mindmap-dialog" onClose={() => setLarge(false)}>
          <header>
            <strong>{map.title}</strong>
            <button type="button" aria-label="Fechar tela ampla" onClick={() => setLarge(false)}>
              <X size={22} />
            </button>
          </header>
          {large && interactive}
        </dialog>
      )}
    </section>
  );
}
