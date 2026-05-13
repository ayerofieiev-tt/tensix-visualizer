import { useEffect, useState } from "react";
import { TILE, TTILE_LAYOUT, TENSIX_LAYOUT, DetailLevel } from "../world";
import type { CoreId, UnitId } from "../scenario";

/**
 * Draws the *dispatch path* — animated arrows from each highlighted RISC-V
 * core to the structure it talks to, so it's visually obvious that the
 * cores are *issuing instructions* into the Tensix pipes (not doing the
 * UNPACK/MATH/PACK work themselves).
 *
 *   BRISC   ─→ pipe 0 (bypass MOP expander)
 *   TRISC0  ─→ pipe 0 · UNPACK FIFO
 *   TRISC1  ─→ pipe 1 · MATH FIFO   (feeds FPU and SFPU)
 *   TRISC2  ─→ pipe 2 · PACK FIFO
 *   NCRISC  ─→ NIU (programs NOC cmd buffers; not a Tensix pipe)
 *
 * Each arrow is a curved path with a moving instruction puck that loops
 * while the scenario step is on screen.
 */
export default function DispatchLayer({
  level,
  activeTile,
  activeCores,
  activeUnits,
}: {
  level: DetailLevel;
  activeTile: [number, number] | null;
  activeCores?: CoreId[];
  activeUnits?: UnitId[];
}) {
  // Only meaningful when zoomed close enough to see cores inside a tile.
  if (level !== "tileInside" && level !== "tensix" && level !== "tensixDeep") return null;
  if (!activeTile || !activeCores || activeCores.length === 0) return null;

  return (
    <g style={{ pointerEvents: "none" }}>
      {activeCores.map((core) => (
        <DispatchArrow key={core} core={core} tile={activeTile} activeUnits={activeUnits ?? []} />
      ))}
    </g>
  );
}

/** Vertical center of each core row inside a T-tile, in tile-local coords. */
const CORE_ROWS: Record<CoreId, number> = (() => {
  const order: CoreId[] = ["BRISC", "TRISC0", "TRISC1", "TRISC2", "NCRISC"];
  const cy0 = TTILE_LAYOUT.cores.y;
  const ch = TTILE_LAYOUT.cores.h;
  const rowH = ch / order.length;
  const result = {} as Record<CoreId, number>;
  order.forEach((id, i) => {
    result[id] = cy0 + i * rowH + rowH / 2;
  });
  return result;
})();

const CORE_RIGHT_EDGE = TTILE_LAYOUT.cores.x + TTILE_LAYOUT.cores.w;
const CORE_COLOR: Record<CoreId, string> = {
  BRISC: "#f59e0b",
  TRISC0: "#22d3ee",
  TRISC1: "#a78bfa",
  TRISC2: "#fb7185",
  NCRISC: "#60a5fa",
};

/** Map a TRISC to its primary pipe index (0=UNPACK, 1=MATH, 2=PACK). */
function targetPipeIndex(core: CoreId): number | null {
  switch (core) {
    case "TRISC0":
      return 0;
    case "TRISC1":
      return 1;
    case "TRISC2":
      return 2;
    case "BRISC":
      // BRISC can push to pipe 0 (bypassing MOP expander) but more commonly
      // dispatches control. We route its arrow to pipe 0 entry to keep the
      // narrative simple.
      return 0;
    case "NCRISC":
      return null; // NCRISC drives the NIU, not a Tensix pipe
  }
}

/** Compute the left-edge entry point of a pipe FIFO in tile-local coords. */
function pipeEntry(pipeIdx: number): { x: number; y: number } {
  const tx = TTILE_LAYOUT.tensix.x;
  const ty = TTILE_LAYOUT.tensix.y;
  const tw = TTILE_LAYOUT.tensix.w;
  const th = TTILE_LAYOUT.tensix.h;
  const px = tx + TENSIX_LAYOUT.pipes.x * tw;
  const py = ty + TENSIX_LAYOUT.pipes.y * th;
  const ph = TENSIX_LAYOUT.pipes.h * th;
  const yi = py + (pipeIdx * ph) / 3 + 0.4;
  const hi = ph / 3 - 0.8;
  return { x: px, y: yi + hi / 2 };
}

/** Compute the NIU box entry point in tile-local coords. */
function niuEntry(): { x: number; y: number } {
  // Matches NocLayer's NiuBox placement (top-right strip of tile)
  return { x: 60, y: 1.5 + 1.75 };
}

function DispatchArrow({
  core,
  tile,
  activeUnits,
}: {
  core: CoreId;
  tile: [number, number];
  activeUnits: UnitId[];
}) {
  const [tx, ty] = tile;
  const startLocal = { x: CORE_RIGHT_EDGE, y: CORE_ROWS[core] };
  const pipeIdx = targetPipeIndex(core);
  const endLocal = pipeIdx == null ? niuEntry() : pipeEntry(pipeIdx);

  // Convert to world coords
  const start = { x: tx * TILE + startLocal.x, y: ty * TILE + startLocal.y };
  const end = { x: tx * TILE + endLocal.x, y: ty * TILE + endLocal.y };

  // Bezier control points: ease horizontally before/after the bend
  const c1 = { x: start.x + (end.x - start.x) * 0.6, y: start.y };
  const c2 = { x: start.x + (end.x - start.x) * 0.4, y: end.y };
  const d = `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`;

  const color = CORE_COLOR[core];

  // Check if the target pipe / target unit is also active — if so, the arrow
  // is "live" (brighter + puck travels). Otherwise we still draw a faint
  // arrow so the user understands the wiring at a glance.
  const targetUnit: UnitId | null =
    pipeIdx === 0 ? "unpack" : pipeIdx === 1 ? "math" : pipeIdx === 2 ? "pack" : "niu";
  const isLive = targetUnit ? activeUnits.includes(targetUnit) : core === "NCRISC";

  // Animate a puck along the path while the step is on screen.
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!isLive) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      setT(((now - t0) / 900) % 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isLive]);

  // Sample the bezier at parameter t
  const bx = bezier(start.x, c1.x, c2.x, end.x, t);
  const by = bezier(start.y, c1.y, c2.y, end.y, t);

  // Make the arrow path/puck a bit larger in world units when zoomed out, so
  // it's visible at the tile-inside detail level. Stroke widths here are in
  // world units (tile = 100 units).
  const stroke = isLive ? 0.7 : 0.4;
  const pathOpacity = isLive ? 0.85 : 0.35;
  const puckSize = isLive ? 1.2 : 0;

  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        opacity={pathOpacity}
        strokeDasharray={isLive ? "2 1.5" : "1 1.5"}
        strokeLinecap="round"
      />
      {/* Small triangular arrowhead at the end */}
      <ArrowHead x={end.x} y={end.y} color={color} opacity={pathOpacity} size={1.3} />

      {/* "Instruction" puck traveling along the path */}
      {isLive && (
        <g>
          <circle cx={bx} cy={by} r={puckSize * 2.4} fill={color} opacity={0.18} />
          <circle cx={bx} cy={by} r={puckSize * 1.4} fill={color} opacity={0.4} />
          <circle cx={bx} cy={by} r={puckSize} fill={color} />
        </g>
      )}

      {/* Label near the arrow midpoint (only when live so it doesn't clutter) */}
      {isLive && (
        <text
          x={(start.x + end.x) / 2}
          y={(start.y + end.y) / 2 - 1.4}
          fontSize={1.4}
          fill={color}
          textAnchor="middle"
          style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
          opacity={0.95}
        >
          {core === "NCRISC" ? "NIU cmd" : "TTI"}
        </text>
      )}
    </g>
  );
}

function bezier(p0: number, p1: number, p2: number, p3: number, t: number) {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function ArrowHead({ x, y, color, opacity, size }: { x: number; y: number; color: string; opacity: number; size: number }) {
  // Pointing right (matches the bezier endpoint direction for left→right flow)
  return (
    <polygon
      points={`${x},${y} ${x - size},${y - size / 2} ${x - size},${y + size / 2}`}
      fill={color}
      opacity={opacity}
    />
  );
}
