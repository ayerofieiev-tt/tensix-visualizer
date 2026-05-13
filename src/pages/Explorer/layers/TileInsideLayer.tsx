import { getTileKindAt, riscv, fabric } from "@/data";
import { TILE, TTILE_LAYOUT, GRID_H, GRID_W, DetailLevel } from "../world";
import type { CoreId, UnitId } from "../scenario";

/**
 * What's inside a tile, drawn in world space at each tile position.
 * Only rendered when the user has zoomed in enough that this detail is legible.
 */
const CORE_COLORS: Record<string, string> = {
  BRISC: "#d97706",   // amber-600
  TRISC0: "#0891b2",  // cyan-600
  TRISC1: "#7c3aed",  // violet-600
  TRISC2: "#e11d48",  // rose-600
  NCRISC: "#2563eb",  // blue-600
};

export default function TileInsideLayer({
  level,
  visibleBox,
  highlightTile,
  highlightCores,
  highlightUnits,
}: {
  level: DetailLevel;
  visibleBox: { x: number; y: number; w: number; h: number };
  highlightTile?: [number, number] | null;
  highlightCores?: CoreId[];
  highlightUnits?: UnitId[];
}) {
  if (level === "chip" || level === "tileGlyph") return null;
  // Cull tiles that are clearly off-screen
  const x0 = Math.max(0, Math.floor(visibleBox.x / TILE) - 1);
  const x1 = Math.min(GRID_W, Math.ceil((visibleBox.x + visibleBox.w) / TILE) + 1);
  const y0 = Math.max(0, Math.floor(visibleBox.y / TILE) - 1);
  const y1 = Math.min(GRID_H, Math.ceil((visibleBox.y + visibleBox.h) / TILE) + 1);

  return (
    <g style={{ pointerEvents: "none" }}>
      {Array.from({ length: y1 - y0 }).map((_, dy) =>
        Array.from({ length: x1 - x0 }).map((_, dx) => {
          const x = x0 + dx;
          const y = y0 + dy;
          const kind = getTileKindAt(x, y);
          if (kind === "empty") return null;
          const isHL = !!highlightTile && highlightTile[0] === x && highlightTile[1] === y;
          return (
            <TileInterior
              key={`${x}-${y}`}
              x={x}
              y={y}
              kind={kind}
              level={level}
              highlightCores={isHL ? highlightCores : undefined}
              highlightUnits={isHL ? highlightUnits : undefined}
            />
          );
        })
      )}
    </g>
  );
}

function TileInterior({
  x,
  y,
  kind,
  level,
  highlightCores,
  highlightUnits,
}: {
  x: number;
  y: number;
  kind: string;
  level: DetailLevel;
  highlightCores?: CoreId[];
  highlightUnits?: UnitId[];
}) {
  const ox = x * TILE;
  const oy = y * TILE;

  if (kind === "tensix") {
    return (
      <TTileInterior
        ox={ox}
        oy={oy}
        level={level}
        x={x}
        y={y}
        highlightCores={highlightCores}
        highlightUnits={highlightUnits}
      />
    );
  }
  if (kind === "ethernet") {
    return <ETileInterior ox={ox} oy={oy} x={x} y={y} />;
  }
  if (kind === "dram") {
    return <DramInterior ox={ox} oy={oy} y={y} />;
  }
  if (kind === "pcie") {
    return <PcieInterior ox={ox} oy={oy} />;
  }
  return null;
}

/* -------------------- T-tile interior -------------------- */

function TTileInterior({
  ox,
  oy,
  level,
  x,
  y,
  highlightCores,
  highlightUnits,
}: {
  ox: number;
  oy: number;
  level: DetailLevel;
  x: number;
  y: number;
  highlightCores?: CoreId[];
  highlightUnits?: UnitId[];
}) {
  const cores: CoreId[] = ["BRISC", "TRISC0", "TRISC1", "TRISC2", "NCRISC"];
  const hlSet = new Set(highlightCores ?? []);
  const unitSet = new Set(highlightUnits ?? []);
  const isSramHL = unitSet.has("sram");
  const cw = TTILE_LAYOUT.cores.w;
  const ch = TTILE_LAYOUT.cores.h;
  const cx0 = ox + TTILE_LAYOUT.cores.x;
  const cy0 = oy + TTILE_LAYOUT.cores.y;
  const rowH = ch / cores.length;

  const tcx = ox + TTILE_LAYOUT.tensix.x;
  const tcy = oy + TTILE_LAYOUT.tensix.y;
  const tcw = TTILE_LAYOUT.tensix.w;
  const tch = TTILE_LAYOUT.tensix.h;

  const sx = ox + TTILE_LAYOUT.sram.x;
  const sy = oy + TTILE_LAYOUT.sram.y;
  const sw = TTILE_LAYOUT.sram.w;
  const sh = TTILE_LAYOUT.sram.h;

  return (
    <g>
      {/* Tile coord label */}
      <text
        x={ox + 5}
        y={oy + 4.6}
        fontSize={3.2}
        fontWeight={700}
        fill="#ffffff"
        opacity={0.95}
        style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
      >
        T ({x},{y})
      </text>

      {/* RISC-V cores column */}
      <g>
        {cores.map((id, i) => {
          const lit = hlSet.has(id);
          return (
            <g key={id}>
              <rect
                x={cx0}
                y={cy0 + i * rowH + 0.6}
                width={cw}
                height={rowH - 1.2}
                rx={1.2}
                fill={CORE_COLORS[id]}
                opacity={lit ? 1 : hlSet.size > 0 ? 0.35 : 0.95}
                stroke={lit ? "#b45309" : "#27272a"}
                strokeWidth={lit ? 0.9 : 0.25}
              />
              <text
                x={cx0 + cw / 2}
                y={cy0 + i * rowH + rowH / 2 + 1}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={2.6}
                fontWeight={800}
                fill="#ffffff"
                style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
              >
                {id}
              </text>
            </g>
          );
        })}
      </g>

      {/* Tensix engine block */}
      <g>
        <rect
          x={tcx}
          y={tcy}
          width={tcw}
          height={tch}
          rx={1.4}
          fill="#ffffff"
          stroke="#0d9488"
          strokeWidth={0.6}
          opacity={1}
        />
        {level === "tileInside" && (
          <>
            <text
              x={tcx + tcw / 2}
              y={tcy + 6}
              textAnchor="middle"
              fontSize={4}
              fontWeight={800}
              fill="#0d9488"
              style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
            >
              TENSIX
            </text>
            <text
              x={tcx + tcw / 2}
              y={tcy + 11}
              textAnchor="middle"
              fontSize={2.4}
              fill="#52525b"
              style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
            >
              3 pipes · FPU · SFPU
            </text>
            {/* Three stripes hinting at the pipes */}
            {[0, 1, 2].map((i) => {
              const colors = ["#0d9488", "#7c3aed", "#d97706"];
              return (
                <rect
                  key={i}
                  x={tcx + 3}
                  y={tcy + 16 + i * 5}
                  width={tcw - 6}
                  height={3}
                  rx={0.6}
                  fill={colors[i]}
                  opacity={0.75}
                />
              );
            })}
            {/* FPU/SFPU hint blocks */}
            <rect x={tcx + 3} y={tcy + 34} width={tcw * 0.55 - 4} height={14} rx={1} fill="#0d9488" opacity={0.18} stroke="#0d9488" strokeWidth={0.3} />
            <rect x={tcx + 3 + tcw * 0.55} y={tcy + 34} width={tcw * 0.42 - 4} height={14} rx={1} fill="#7c3aed" opacity={0.18} stroke="#7c3aed" strokeWidth={0.3} />
            <text x={tcx + 3 + (tcw * 0.55) / 2 - 2} y={tcy + 42.5} textAnchor="middle" fontSize={2.4} fontWeight={700} fill="#0d9488" style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>FPU</text>
            <text x={tcx + 3 + tcw * 0.55 + (tcw * 0.42) / 2 - 2} y={tcy + 42.5} textAnchor="middle" fontSize={2.4} fontWeight={700} fill="#7c3aed" style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>SFPU</text>
          </>
        )}
      </g>

      {/* L1 SRAM bar */}
      <g>
        <rect
          x={sx}
          y={sy}
          width={sw}
          height={sh}
          rx={1.2}
          fill="#fef3c7"
          opacity={1}
          stroke={isSramHL ? "#b45309" : "#d97706"}
          strokeWidth={isSramHL ? 1.0 : 0.5}
        />
        {/* SRAM bank ticks */}
        {Array.from({ length: 16 }).map((_, i) => (
          <line
            key={i}
            x1={sx + (i * sw) / 16}
            y1={sy + 2}
            x2={sx + (i * sw) / 16}
            y2={sy + sh - 2}
            stroke="#d97706"
            strokeWidth={0.15}
            opacity={0.55}
          />
        ))}
        <text
          x={sx + sw / 2}
          y={sy + sh / 2 + 1}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={4}
          fontWeight={800}
          fill="#b45309"
          opacity={1}
          style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
        >
          L1 SRAM · {fabric.sram.per_t_tile_kb} KB
        </text>
      </g>
    </g>
  );
}

/* -------------------- E-tile interior -------------------- */

function ETileInterior({ ox, oy, x, y }: { ox: number; oy: number; x: number; y: number }) {
  const cores = ["ERISC0", "ERISC1"];
  const queues = ["TX0", "TX1", "TX2", "RX0", "RX1", "RX2"];
  return (
    <g>
      <text
        x={ox + 5}
        y={oy + 4.6}
        fontSize={3.2}
        fontWeight={700}
        fill="#ffffff"
        opacity={0.95}
        style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
      >
        E ({x},{y})
      </text>
      {/* 2 ERISC cores */}
      {cores.map((id, i) => (
        <g key={id}>
          <rect
            x={ox + 5 + i * 22}
            y={oy + 9}
            width={20}
            height={20}
            rx={1.4}
            fill="#16a34a"
            opacity={0.95}
            stroke="#14532d"
            strokeWidth={0.3}
          />
          <text
            x={ox + 5 + i * 22 + 10}
            y={oy + 19.5}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={3.4}
            fontWeight={800}
            fill="#ffffff"
            style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
          >
            {id}
          </text>
        </g>
      ))}
      {/* TX/RX queues */}
      <g>
        {queues.map((q, i) => {
          const col = i % 3;
          const row = Math.floor(i / 3);
          return (
            <g key={q}>
              <rect
                x={ox + 49 + col * 16}
                y={oy + 9 + row * 11}
                width={14}
                height={9}
                rx={1}
                fill={q.startsWith("TX") ? "#7c3aed" : "#0891b2"}
                opacity={0.95}
                stroke="#27272a"
                strokeWidth={0.25}
              />
              <text
                x={ox + 49 + col * 16 + 7}
                y={oy + 13.6 + row * 11}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={2.6}
                fontWeight={800}
                fill="#ffffff"
                style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
              >
                {q}
              </text>
            </g>
          );
        })}
      </g>
      {/* SRAM bar */}
      <rect
        x={ox + 5}
        y={oy + 38}
        width={90}
        height={18}
        rx={1.2}
        fill="#fef3c7"
        opacity={1}
        stroke="#d97706"
        strokeWidth={0.5}
      />
      <text
        x={ox + 50}
        y={oy + 47.5}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={3.6}
        fontWeight={800}
        fill="#b45309"
        opacity={1}
        style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
      >
        SRAM · {fabric.sram.per_e_tile_kb} KB
      </text>
      {/* TX header table strip */}
      <rect x={ox + 5} y={oy + 60} width={90} height={6} rx={0.8} fill="#ede9fe" stroke="#7c3aed" strokeWidth={0.3} />
      <text x={ox + 50} y={oy + 63.5} textAnchor="middle" dominantBaseline="central" fontSize={2.6} fontWeight={700} fill="#5b21b6" style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
        TX header table · 10 entries
      </text>
    </g>
  );
}

/* -------------------- DRAM channel interior -------------------- */

function DramInterior({ ox, oy, y }: { ox: number; oy: number; y: number }) {
  // Render 4 stacked banks, each labeled 1 GB, total 4 GB.
  return (
    <g>
      <text
        x={ox + 50}
        y={oy + 4.5}
        textAnchor="middle"
        fontSize={3.4}
        fontWeight={800}
        fill="#ffffff"
        opacity={1}
        style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
      >
        DRAM · 4 GB
      </text>
      {Array.from({ length: 4 }).map((_, i) => (
        <g key={i}>
          <rect
            x={ox + 10}
            y={oy + 9 + i * 21}
            width={80}
            height={18}
            rx={1.2}
            fill="#fff7ed"
            opacity={i % 2 ? 0.92 : 1}
            stroke="#c2410c"
            strokeWidth={0.35}
          />
          <text
            x={ox + 50}
            y={oy + 18.5 + i * 21}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={3.6}
            fontWeight={800}
            fill="#9a3412"
            opacity={1}
            style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
          >
            bank {i} · 1 GB
          </text>
        </g>
      ))}
      <text
        x={ox + 50}
        y={oy + 96}
        textAnchor="middle"
        fontSize={2.6}
        fontWeight={700}
        fill="#ffffff"
        opacity={0.85}
        style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
      >
        channel y={y} · 3 NOC endpoints
      </text>
    </g>
  );
}

/* -------------------- PCIe interior -------------------- */

function PcieInterior({ ox, oy }: { ox: number; oy: number }) {
  const bars = ["BAR0", "BAR2", "BAR4"];
  const sizes = ["512 MiB", "1 MiB", "32 GiB"];
  return (
    <g>
      <text
        x={ox + 50}
        y={oy + 6}
        textAnchor="middle"
        fontSize={4}
        fontWeight={800}
        fill="#ffffff"
        opacity={1}
        style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
      >
        PCIe · host link
      </text>
      {bars.map((b, i) => (
        <g key={b}>
          <rect
            x={ox + 8 + i * 30}
            y={oy + 14}
            width={26}
            height={26}
            rx={1.4}
            fill="#fce7f3"
            opacity={1}
            stroke="#9d174d"
            strokeWidth={0.4 - i * 0.05}
          />
          <text
            x={ox + 8 + i * 30 + 13}
            y={oy + 24.5}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={3.6}
            fontWeight={800}
            fill="#9d174d"
            style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
          >
            {b}
          </text>
          <text
            x={ox + 8 + i * 30 + 13}
            y={oy + 32}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={2.6}
            fontWeight={700}
            fill="#831843"
            opacity={1}
            style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
          >
            {sizes[i]}
          </text>
        </g>
      ))}
      <line
        x1={ox + 50}
        y1={oy + 46}
        x2={ox + 50}
        y2={oy + 90}
        stroke="#ffffff"
        strokeWidth={0.8}
        strokeDasharray="2 2"
        opacity={0.9}
      />
      <text x={ox + 50} y={oy + 95} textAnchor="middle" fontSize={2.6} fontWeight={700} fill="#ffffff" opacity={0.95} style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
        host ↔ NOC (2,0)
      </text>
    </g>
  );
}

// Suppress unused import warnings — riscv is reserved for future cores annotation.
void riscv;
