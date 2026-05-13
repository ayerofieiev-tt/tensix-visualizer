import { useEffect, useState } from "react";
import { TILE, TTILE_LAYOUT, TENSIX_LAYOUT, DetailLevel } from "../world";
import type { CoreId, UnitId } from "../scenario";

/**
 * Draws animated *data flows* between physical regions of a T-tile during a
 * scenario step:
 *
 *   external  ──→ SRAM      (NOC read arriving / fly-in step)
 *   SRAM      ──→ SrcA/SrcB  (UNPACK pipe filling operand banks)
 *   SrcA      ──→ FPU        ┐
 *   SrcB      ──→ FPU        ├ MATH (matrix path)
 *   FPU       ──→ Dst        ┘
 *   Dst       ──→ SFPU       ┐ MATH (vector path)
 *   SFPU      ──→ LRegs      ┘
 *   Dst       ──→ SRAM       (PACK pipe draining accumulator)
 *
 * Each flow is shown as a faint guide line with a stream of small "data
 * dots" continuously traveling source → destination. This makes it clear
 * that the TRISC cores are dispatching instructions, while the *data* is
 * moving between memory regions.
 */
export default function DataFlowLayer({
  level,
  activeTile,
  activeCore,
  activeUnits,
}: {
  level: DetailLevel;
  activeTile: [number, number] | null;
  activeCore?: CoreId | null;
  activeUnits?: UnitId[];
}) {
  if (level !== "tileInside" && level !== "tensix" && level !== "tensixDeep") return null;
  if (!activeTile) return null;

  const flows = inferFlows(activeCore ?? null, activeUnits ?? []);
  if (flows.length === 0) return null;

  return (
    <g style={{ pointerEvents: "none" }}>
      {flows.map((f, i) => (
        <Flow key={i} flow={f} tile={activeTile} />
      ))}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Geometry: world-space center / edge anchors for each unit          */
/* ------------------------------------------------------------------ */

type Anchor = { x: number; y: number };

function anchor(unit: FlowEnd): Anchor {
  // All values are in tile-local coords; caller adds tile origin.
  const tx = TTILE_LAYOUT.tensix.x;
  const ty = TTILE_LAYOUT.tensix.y;
  const tw = TTILE_LAYOUT.tensix.w;
  const th = TTILE_LAYOUT.tensix.h;
  const subCenter = (k: keyof typeof TENSIX_LAYOUT): Anchor => {
    const L = TENSIX_LAYOUT[k];
    return { x: tx + (L.x + L.w / 2) * tw, y: ty + (L.y + L.h / 2) * th };
  };
  switch (unit) {
    case "sram":
      return { x: TTILE_LAYOUT.sram.x + TTILE_LAYOUT.sram.w / 2, y: TTILE_LAYOUT.sram.y + TTILE_LAYOUT.sram.h / 2 };
    case "srca":
      return subCenter("srcA");
    case "srcb":
      return subCenter("srcB");
    case "fpu":
      return subCenter("fpu");
    case "dst":
      return subCenter("dst");
    case "sfpu":
      return subCenter("sfpu");
    case "lregs":
      return subCenter("lregs");
    case "niu":
      return { x: 79, y: 3.25 };
    case "external":
      // Anchor just outside the top edge of the tile so an arrow appears to
      // arrive from off-tile (i.e. from the NOC).
      return { x: 79, y: -3 };
    default:
      return { x: 50, y: 50 };
  }
}

type FlowEnd = UnitId | "external";

interface FlowDef {
  from: FlowEnd;
  to: FlowEnd;
  color: string;
  /** Number of dots staggered along the path simultaneously. */
  dots?: number;
  /** Animation duration in milliseconds for a single dot traversal. */
  durationMs?: number;
}

function inferFlows(core: CoreId | null, units: UnitId[]): FlowDef[] {
  const has = (u: UnitId) => units.includes(u);
  const out: FlowDef[] = [];

  // UNPACK: SRAM → SrcA / SrcB
  if (has("unpack")) {
    if (has("srca")) out.push({ from: "sram", to: "srca", color: "#5eead4", dots: 3 });
    if (has("srcb")) out.push({ from: "sram", to: "srcb", color: "#22d3ee", dots: 3 });
  }

  // MATH path through the FPU
  if (has("fpu")) {
    out.push({ from: "srca", to: "fpu", color: "#5eead4", dots: 2 });
    out.push({ from: "srcb", to: "fpu", color: "#22d3ee", dots: 2 });
    if (has("dst")) out.push({ from: "fpu", to: "dst", color: "#fbbf24", dots: 3 });
  }

  // MATH path through the SFPU (vector)
  if (has("sfpu")) {
    if (has("dst")) out.push({ from: "dst", to: "sfpu", color: "#c084fc", dots: 2 });
    if (has("dst")) out.push({ from: "sfpu", to: "dst", color: "#fbbf24", dots: 2 });
    if (has("lregs")) out.push({ from: "lregs", to: "sfpu", color: "#a78bfa", dots: 2 });
    if (has("lregs")) out.push({ from: "sfpu", to: "lregs", color: "#a78bfa", dots: 2 });
  }

  // PACK: Dst → SRAM
  if (has("pack") && has("dst") && has("sram")) {
    out.push({ from: "dst", to: "sram", color: "#fbbf24", dots: 3 });
  }

  // NCRISC delivering NOC data into L1 SRAM (handles the "fly-in" step
  // where the only highlighted unit is the SRAM band).
  if (core === "NCRISC" && has("sram") && !has("pack")) {
    out.push({ from: "external", to: "sram", color: "#38bdf8", dots: 2 });
  }

  return out;
}

/* ------------------------------------------------------------------ */
/* Rendering: a path + N dots traveling from source to dest          */
/* ------------------------------------------------------------------ */

function Flow({ flow, tile }: { flow: FlowDef; tile: [number, number] }) {
  const [tx, ty] = tile;
  const a0 = anchor(flow.from);
  const a1 = anchor(flow.to);
  const start = { x: tx * TILE + a0.x, y: ty * TILE + a0.y };
  const end = { x: tx * TILE + a1.x, y: ty * TILE + a1.y };

  // Curve control points: ease perpendicular to the dominant axis so the
  // line doesn't pass right through other regions. We pick a midpoint and
  // bias it toward one side.
  const mx = (start.x + end.x) / 2;
  const my = (start.y + end.y) / 2;
  const isVertical = Math.abs(end.y - start.y) > Math.abs(end.x - start.x);
  const offset = isVertical ? 6 : 4;
  const cx = isVertical ? mx + offset : mx;
  const cy = isVertical ? my : my - offset;
  // Quadratic bezier
  const d = `M ${start.x} ${start.y} Q ${cx} ${cy}, ${end.x} ${end.y}`;

  const dots = flow.dots ?? 3;
  const duration = flow.durationMs ?? 1200;

  return (
    <g>
      {/* Guide path */}
      <path
        d={d}
        fill="none"
        stroke={flow.color}
        strokeWidth={0.45}
        opacity={0.35}
        strokeDasharray="0.8 1.4"
        strokeLinecap="round"
      />
      {/* Arrowhead at endpoint */}
      <ArrowHead from={{ x: cx, y: cy }} to={end} color={flow.color} />
      {/* Animated dots */}
      {Array.from({ length: dots }).map((_, i) => (
        <FlowDot
          key={i}
          start={start}
          c={{ x: cx, y: cy }}
          end={end}
          color={flow.color}
          phaseOffset={i / dots}
          duration={duration}
        />
      ))}
    </g>
  );
}

function FlowDot({
  start,
  c,
  end,
  color,
  phaseOffset,
  duration,
}: {
  start: { x: number; y: number };
  c: { x: number; y: number };
  end: { x: number; y: number };
  color: string;
  phaseOffset: number;
  duration: number;
}) {
  const [t, setT] = useState(phaseOffset);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      setT(((now - t0) / duration + phaseOffset) % 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [duration, phaseOffset]);
  const u = 1 - t;
  const px = u * u * start.x + 2 * u * t * c.x + t * t * end.x;
  const py = u * u * start.y + 2 * u * t * c.y + t * t * end.y;
  // Fade in at start, fade out at end, so the dots don't pop at the seam.
  const fade = t < 0.08 ? t / 0.08 : t > 0.92 ? (1 - t) / 0.08 : 1;
  return (
    <g>
      <circle cx={px} cy={py} r={1.4} fill={color} opacity={0.18 * fade} />
      <circle cx={px} cy={py} r={0.85} fill={color} opacity={0.45 * fade} />
      <circle cx={px} cy={py} r={0.45} fill={color} opacity={0.95 * fade} />
    </g>
  );
}

function ArrowHead({
  from,
  to,
  color,
}: {
  from: { x: number; y: number };
  to: { x: number; y: number };
  color: string;
}) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Two tangent points behind the tip
  const size = 1.1;
  const bx = to.x - ux * size;
  const by = to.y - uy * size;
  const perpX = -uy * size * 0.55;
  const perpY = ux * size * 0.55;
  return (
    <polygon
      points={`${to.x},${to.y} ${bx + perpX},${by + perpY} ${bx - perpX},${by - perpY}`}
      fill={color}
      opacity={0.85}
    />
  );
}
