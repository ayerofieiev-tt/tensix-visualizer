import { useCallback, useEffect, useRef, useState } from "react";
import { useViewBox } from "./useViewBox";
import { Box, detailLevelFor, fitChip, fitRect, pxPerWorldUnit, tileBox, tensixBox } from "./world";
import ChipLayer from "./layers/ChipLayer";
import TileInsideLayer from "./layers/TileInsideLayer";
import TensixDeepLayer from "./layers/TensixDeepLayer";
import NocLayer from "./layers/NocLayer";
import AccentsLayer from "./layers/AccentsLayer";
import DispatchLayer from "./layers/DispatchLayer";
import DataFlowLayer from "./layers/DataFlowLayer";
import { getTileKindAt } from "@/data";
import type { CoreId, Packet, UnitId } from "./scenario";

export interface CanvasHandle {
  flyTo: (box: Box) => void;
  reset: () => void;
  zoomToTile: (x: number, y: number) => void;
  zoomToTensix: (x: number, y: number) => void;
}

export default function Canvas({
  onSelectTile,
  onLevelChange,
  selectedXY,
  registerHandle,
  showNoc,
  scenario,
}: {
  onSelectTile: (xy: [number, number] | null) => void;
  onLevelChange: (info: { level: string; pxPerUnit: number; vb: Box }) => void;
  selectedXY: [number, number] | null;
  registerHandle?: (h: CanvasHandle) => void;
  showNoc: { noc0: boolean; noc1: boolean };
  scenario?: {
    active: boolean;
    highlightTile?: [number, number] | null;
    highlightTiles?: [number, number][];
    highlightCores?: CoreId[];
    highlightUnits?: UnitId[];
    packets?: Packet[];
  };
}) {
  const { viewBox, svgRef, flyTo, setNow, zoomAt, panBy, reset } = useViewBox({
    initial: fitChip(),
    minW: 5,
    maxW: 4000,
  });
  const [hoveredXY, setHoveredXY] = useState<[number, number] | null>(null);
  const [size, setSize] = useState({ w: 1, h: 1 });

  // Track the rendered SVG size so we can compute px-per-world-unit accurately.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect();
      setSize({ w: rect.width, h: rect.height });
    });
    ro.observe(el);
    const rect = el.getBoundingClientRect();
    setSize({ w: rect.width, h: rect.height });
    return () => ro.disconnect();
  }, [svgRef]);

  const pxPerUnit = pxPerWorldUnit(viewBox.w, size.w);
  const level = detailLevelFor(pxPerUnit);

  // Bubble up the current level + viewBox so the page can render breadcrumbs.
  useEffect(() => {
    onLevelChange({ level, pxPerUnit, vb: viewBox });
  }, [level, pxPerUnit, viewBox, onLevelChange]);

  /* ---------- Mouse / wheel input ---------- */
  const dragRef = useRef<null | { startX: number; startY: number; vb: Box }>(null);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    dragRef.current = { startX: e.clientX, startY: e.clientY, vb: viewBox };
  }, [viewBox]);

  const onMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const dx = ((e.clientX - d.startX) / rect.width) * d.vb.w;
      const dy = ((e.clientY - d.startY) / rect.height) * d.vb.h;
      setNow({ x: d.vb.x - dx, y: d.vb.y - dy, w: d.vb.w, h: d.vb.h });
    },
    [setNow, svgRef]
  );

  const endDrag = useCallback(() => {
    dragRef.current = null;
  }, []);

  // Wheel zoom with delta-proportional sensitivity so trackpads don't yank
  // the viewport on every tiny scroll tick. Math.exp() gives a smooth,
  // multiplicative response: small |deltaY| → factor near 1, large → bigger.
  //
  // On macOS Chrome, pinch-to-zoom is reported as wheel events with
  // ctrlKey=true; we use a slightly stronger sensitivity there so pinches
  // still feel direct.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const handler = (ev: WheelEvent) => {
      ev.preventDefault();
      // deltaMode: 0=pixel, 1=line, 2=page. Normalize to pixel-ish.
      const pixelDelta = ev.deltaY * (ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1);
      const sensitivity = ev.ctrlKey ? 0.012 : 0.0028;
      // Clamp so a single huge fling can't teleport the user.
      const exponent = Math.max(-0.8, Math.min(0.8, -pixelDelta * sensitivity));
      const factor = Math.exp(exponent);
      zoomAt(ev.clientX, ev.clientY, factor);
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, [zoomAt, svgRef]);

  /* ---------- Click on tile → fly into it ---------- */
  const handleTileClick = useCallback(
    (xy: [number, number]) => {
      const [x, y] = xy;
      onSelectTile(xy);
      // If we're already zoomed close to a tile, advance to Tensix-deep view.
      const tb = tileBox(x, y);
      const kind = getTileKindAt(x, y);
      if (level === "chip" || level === "tileGlyph") {
        flyTo(fitRect(tb, 8));
      } else if ((level === "tileInside" || level === "tensix") && kind === "tensix") {
        flyTo(fitRect(tensixBox(x, y), 4));
      } else {
        flyTo(fitRect(tb, 4));
      }
    },
    [flyTo, level, onSelectTile]
  );

  /* ---------- Expose imperative handle to parent ---------- */
  useEffect(() => {
    if (!registerHandle) return;
    registerHandle({
      flyTo,
      reset,
      zoomToTile: (x, y) => flyTo(fitRect(tileBox(x, y), 8)),
      zoomToTensix: (x, y) => flyTo(fitRect(tensixBox(x, y), 4)),
    });
  }, [registerHandle, flyTo, reset]);

  /* ---------- Keyboard ---------- */
  const containerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      const PAN = 0.12;
      const ZOOM = 1.25;
      switch (e.key) {
        case "+":
        case "=":
          zoomAt(window.innerWidth / 2, window.innerHeight / 2, ZOOM);
          break;
        case "-":
        case "_":
          zoomAt(window.innerWidth / 2, window.innerHeight / 2, 1 / ZOOM);
          break;
        case "ArrowLeft":
          panBy(-viewBox.w * PAN, 0);
          e.preventDefault();
          break;
        case "ArrowRight":
          panBy(viewBox.w * PAN, 0);
          e.preventDefault();
          break;
        case "ArrowUp":
          panBy(0, -viewBox.h * PAN);
          e.preventDefault();
          break;
        case "ArrowDown":
          panBy(0, viewBox.h * PAN);
          e.preventDefault();
          break;
        case "Escape":
          reset();
          break;
      }
    };
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  }, [zoomAt, panBy, reset, viewBox.w, viewBox.h]);

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      className="relative w-full h-full outline-none focus:ring-1 focus:ring-amber-500/40 rounded-xl overflow-hidden bg-stone-50"
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={endDrag}
      onMouseLeave={endDrag}
      style={{ cursor: dragRef.current ? "grabbing" : "grab" }}
    >
      <svg
        ref={svgRef}
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full"
      >
        {/* Background grid — pale lines on cream */}
        <defs>
          <pattern id="circuit-grid" width={50} height={50} patternUnits="userSpaceOnUse">
            <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#d4d4d8" strokeWidth={0.25} />
          </pattern>
          <radialGradient id="chip-glow" cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="#d97706" stopOpacity={0.06} />
            <stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
          </radialGradient>
        </defs>
        <rect x={-5000} y={-5000} width={10000} height={10000} fill="#fafaf9" />
        <rect x={-5000} y={-5000} width={10000} height={10000} fill="url(#circuit-grid)" />
        <rect x={-200} y={-200} width={2100} height={1600} fill="url(#chip-glow)" />

        <ChipLayer
          level={level}
          hoveredXY={hoveredXY}
          selectedXY={selectedXY}
          onTileHover={setHoveredXY}
          onTileClick={handleTileClick}
        />
        <TileInsideLayer
          level={level}
          visibleBox={viewBox}
          highlightTile={scenario?.highlightTile ?? null}
          highlightCores={scenario?.highlightCores}
          highlightUnits={scenario?.highlightUnits}
        />
        <NocLayer
          level={level}
          visibleBox={viewBox}
          show={showNoc}
          highlightTile={scenario?.highlightTile ?? selectedXY}
        />
        <TensixDeepLayer
          level={level}
          visibleBox={viewBox}
          highlightTile={scenario?.highlightTile ?? null}
          highlightUnits={scenario?.highlightUnits}
        />
        {scenario?.active && (
          <DataFlowLayer
            level={level}
            activeTile={scenario.highlightTile ?? null}
            activeCore={scenario.highlightCores?.[0] ?? null}
            activeUnits={scenario.highlightUnits}
          />
        )}
        {scenario?.active && (
          <DispatchLayer
            level={level}
            activeTile={scenario.highlightTile ?? null}
            activeCores={scenario.highlightCores}
            activeUnits={scenario.highlightUnits}
          />
        )}
        <AccentsLayer
          active={!!scenario?.active}
          highlightTiles={scenario?.highlightTiles}
          packets={scenario?.packets}
        />
      </svg>
    </div>
  );
}
