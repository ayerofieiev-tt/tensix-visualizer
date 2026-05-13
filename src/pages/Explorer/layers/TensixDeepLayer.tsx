import { getTileKindAt, tensix } from "@/data";
import { TILE, TTILE_LAYOUT, TENSIX_LAYOUT, GRID_H, GRID_W, DetailLevel } from "../world";
import type { UnitId } from "../scenario";

/**
 * Deep view inside the Tensix engine of every visible T-tile.
 *
 * Architectural note for future maintainers:
 *
 *   SrcA, SrcB, Dst, and LRegs are *register banks* — separate physical
 *   register files. The FPU and SFPU are *compute units* that read from
 *   and write to those banks. They are drawn as siblings, not as parents
 *   of the banks, so the diagram doesn't mislead.
 *
 *   Vertical dataflow:
 *
 *     UNPACK   ─→  SrcA, SrcB
 *     MATH     ─→  FPU reads SrcA × SrcB, writes/accumulates into Dst
 *     MATH     ─→  SFPU reads/writes Dst rows and LRegs
 *     PACK     ─→  drains Dst back to L1 SRAM
 */
export default function TensixDeepLayer({
  level,
  visibleBox,
  highlightTile,
  highlightUnits,
}: {
  level: DetailLevel;
  visibleBox: { x: number; y: number; w: number; h: number };
  highlightTile?: [number, number] | null;
  highlightUnits?: UnitId[];
}) {
  if (level !== "tensix" && level !== "tensixDeep") return null;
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
          if (getTileKindAt(x, y) !== "tensix") return null;
          const isHL = !!highlightTile && highlightTile[0] === x && highlightTile[1] === y;
          return (
            <TensixDetail
              key={`${x}-${y}`}
              tx={x}
              ty={y}
              level={level}
              highlightUnits={isHL ? highlightUnits : undefined}
            />
          );
        })
      )}
    </g>
  );
}

function TensixDetail({
  tx,
  ty,
  level,
  highlightUnits,
}: {
  tx: number;
  ty: number;
  level: DetailLevel;
  highlightUnits?: UnitId[];
}) {
  const tox = tx * TILE + TTILE_LAYOUT.tensix.x;
  const toy = ty * TILE + TTILE_LAYOUT.tensix.y;
  const tw = TTILE_LAYOUT.tensix.w;
  const th = TTILE_LAYOUT.tensix.h;
  const deep = level === "tensixDeep";
  const hl = new Set(highlightUnits ?? []);
  const lit = (u: UnitId) => hl.has(u);
  const dim = (u: UnitId) => hl.size > 0 && !hl.has(u);
  const glow = (u: UnitId) => (lit(u) ? "#fde68a" : null);

  // Pixel rects for each sub-region, derived from the normalized layout.
  const r = (key: keyof typeof TENSIX_LAYOUT) => {
    const L = TENSIX_LAYOUT[key];
    return { x: tox + L.x * tw, y: toy + L.y * th, w: L.w * tw, h: L.h * th };
  };

  const pipes = r("pipes");
  const srcA = r("srcA");
  const srcB = r("srcB");
  const fpu = r("fpu");
  const dst = r("dst");
  const sfpu = r("sfpu");
  const lregs = r("lregs");

  const pipeColors = ["#0d9488", "#7c3aed", "#d97706"]; // teal-600, violet-600, amber-600
  const pipeBgs = ["#ccfbf1", "#ede9fe", "#fef3c7"];     // teal-100, violet-100, amber-100
  const pipeNames = tensix.pipes.map((p) => p.name);

  return (
    <g>
      {/* Backdrop wash to subtly distinguish the Tensix region */}
      <rect x={tox} y={toy} width={tw} height={th} rx={1.4} fill="#ffffff" opacity={0.95} stroke="#0d9488" strokeWidth={0.25} />

      {/* ---------- pipes ---------- */}
      <g>
        {[0, 1, 2].map((i) => {
          const yi = pipes.y + (i * pipes.h) / 3 + 0.4;
          const hi = pipes.h / 3 - 0.8;
          const pipeUnit: UnitId = i === 0 ? "unpack" : i === 1 ? "math" : "pack";
          const pipeLit = lit(pipeUnit);
          const pipeDim = dim(pipeUnit);
          return (
            <g key={i} opacity={pipeDim ? 0.35 : 1}>
              <rect x={pipes.x} y={yi} width={pipes.w} height={hi} rx={0.5}
                fill={pipeBgs[i]}
                stroke={pipeLit ? "#b45309" : pipeColors[i]}
                strokeWidth={pipeLit ? 0.7 : 0.4} />
              {Array.from({ length: 32 }).map((_, k) => (
                <rect key={k}
                  x={pipes.x + 6 + (k * (pipes.w - 12)) / 32}
                  y={yi + hi * 0.45}
                  width={Math.max(0.4, (pipes.w - 12) / 32 - 0.3)}
                  height={hi * 0.45}
                  fill={pipeColors[i]}
                  opacity={k < (5 + i * 4) ? 0.95 : 0.25}
                />
              ))}
              <text x={pipes.x + 2} y={yi + hi / 2 + 0.5}
                fontSize={1.5} fontWeight={800} fill={pipeColors[i]}
                dominantBaseline="central"
                style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
                {pipeNames[i] ?? `P${i}`}
              </text>
              <text x={pipes.x + pipes.w - 1} y={yi + 1.4}
                fontSize={1.2} fontWeight={600} fill={pipeColors[i]} opacity={0.7} textAnchor="end"
                style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
                FIFO·512
              </text>
            </g>
          );
        })}
      </g>

      {/* Dataflow arrows: pipes ─→ Src banks; SrcA/SrcB ─→ FPU; FPU ─→ Dst; Dst ─→ PACK */}
      <Arrow x1={srcA.x + srcA.w / 2} y1={pipes.y + pipes.h} x2={srcA.x + srcA.w / 2} y2={srcA.y} color="#5eead4" />
      <Arrow x1={srcB.x + srcB.w / 2} y1={pipes.y + pipes.h} x2={srcB.x + srcB.w / 2} y2={srcB.y} color="#5eead4" />
      <Arrow x1={srcA.x + srcA.w / 2} y1={srcA.y + srcA.h} x2={fpu.x + fpu.w * 0.35} y2={fpu.y} color="#0d9488" />
      <Arrow x1={srcB.x + srcB.w / 2} y1={srcB.y + srcB.h} x2={fpu.x + fpu.w * 0.65} y2={fpu.y} color="#0d9488" />
      <Arrow x1={fpu.x + fpu.w / 2} y1={fpu.y + fpu.h} x2={dst.x + dst.w / 2} y2={dst.y} color="#fbbf24" />

      {/* ---------- SrcA bank (register file) ---------- */}
      <Bank box={srcA} label="SrcA · register bank" sublabel="2 banks × 64 × 16"
        cols={16} rows={4} color="#5eead4" deep={deep}
        highlight={glow("srca")} dim={dim("srca")} />

      {/* ---------- SrcB bank (register file) ---------- */}
      <Bank box={srcB} label="SrcB · register bank" sublabel="2 banks × 64 × 16"
        cols={16} rows={4} color="#22d3ee" deep={deep}
        highlight={glow("srcb")} dim={dim("srcb")} />

      {/* ---------- FPU compute strip ---------- */}
      <g opacity={dim("fpu") ? 0.4 : 1}>
        <rect x={fpu.x} y={fpu.y} width={fpu.w} height={fpu.h} rx={0.6}
          fill="#ccfbf1"
          stroke={lit("fpu") ? "#b45309" : "#0d9488"}
          strokeWidth={lit("fpu") ? 0.9 : 0.5} />
        {/* signature ALU "teeth" hint to make it read as logic, not memory */}
        {Array.from({ length: 24 }).map((_, k) => (
          <rect key={k}
            x={fpu.x + 4 + (k * (fpu.w - 8)) / 24}
            y={fpu.y + fpu.h * 0.55}
            width={Math.max(0.3, (fpu.w - 8) / 24 - 0.4)}
            height={fpu.h * 0.32}
            fill="#0d9488"
            opacity={0.85}
          />
        ))}
        <text x={fpu.x + 1.5} y={fpu.y + fpu.h * 0.40}
          fontSize={1.6} fontWeight={800} fill="#0f766e"
          style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
          FPU · FMA matrix engine
        </text>
        <text x={fpu.x + fpu.w - 1.5} y={fpu.y + fpu.h * 0.40}
          fontSize={1.0} fontWeight={600} fill="#0f766e" textAnchor="end" opacity={0.7}
          style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
          4 fidelity levels
        </text>
      </g>

      {/* ---------- Dst tile array (register file) ---------- */}
      <Bank
        box={dst}
        label="Dst · tile array (accumulator)"
        sublabel="1024 × 16 · shared by FPU + SFPU · drained by PACK"
        cols={32}
        rows={6}
        color="#fbbf24"
        deep={deep}
        denseFill
        highlight={glow("dst")}
        dim={dim("dst")}
      />

      {/* PACK arrow (Dst → PACK FIFO) */}
      <Arrow
        x1={dst.x + dst.w * 0.92}
        y1={dst.y + dst.h}
        x2={dst.x + dst.w * 0.92}
        y2={dst.y + dst.h + 1.5}
        color="#fde68a"
        toLabel="→ PACK"
      />

      {/* ---------- SFPU compute box ---------- */}
      <g opacity={dim("sfpu") ? 0.4 : 1}>
        <rect x={sfpu.x} y={sfpu.y} width={sfpu.w} height={sfpu.h} rx={0.6}
          fill="#ede9fe"
          stroke={lit("sfpu") ? "#b45309" : "#7c3aed"}
          strokeWidth={lit("sfpu") ? 0.9 : 0.5} />
        <text x={sfpu.x + 1.5} y={sfpu.y + 2.2}
          fontSize={1.7} fontWeight={800} fill="#5b21b6"
          style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
          SFPU
        </text>
        <text x={sfpu.x + 1.5} y={sfpu.y + 4.0}
          fontSize={1.05} fontWeight={600} fill="#5b21b6" opacity={0.75}
          style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
          32-lane vector engine
        </text>

        {/* 32 lanes, 4×8 grid */}
        <g>
          {Array.from({ length: 32 }).map((_, k) => {
            const row = Math.floor(k / 8);
            const col = k % 8;
            const innerX = sfpu.x + 1.5;
            const innerY = sfpu.y + 5;
            const innerW = sfpu.w - 3;
            const innerH = sfpu.h - 6;
            const lw = innerW / 8;
            const lh = innerH / 4;
            return (
              <g key={k}>
                <rect
                  x={innerX + col * lw}
                  y={innerY + row * lh}
                  width={lw - 0.25}
                  height={lh - 0.25}
                  rx={0.25}
                  fill="#7c3aed"
                  opacity={0.65 + ((k * 37) % 35) / 100}
                />
                {deep && (
                  <text
                    x={innerX + col * lw + (lw - 0.25) / 2}
                    y={innerY + row * lh + (lh - 0.25) / 2 + 0.25}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={0.7}
                    fontWeight={700}
                    fill="#ffffff"
                    style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
                  >
                    {k}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </g>

      {/* ---------- LRegs file (register file) ---------- */}
      <g opacity={dim("lregs") ? 0.4 : 1}>
        <rect x={lregs.x} y={lregs.y} width={lregs.w} height={lregs.h} rx={0.6}
          fill="#ffffff"
          stroke={lit("lregs") ? "#b45309" : "#7c3aed"}
          strokeWidth={lit("lregs") ? 0.9 : 0.5} />
        <text x={lregs.x + 1.5} y={lregs.y + 1.7}
          fontSize={1.3} fontWeight={800} fill="#5b21b6"
          style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
          LRegs · register file
        </text>
        <text x={lregs.x + 1.5} y={lregs.y + 3.0}
          fontSize={0.95} fontWeight={600} fill="#5b21b6" opacity={0.65}
          style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
          16 × 32 lanes · L0–L7 GP · L8–L15 LUT/const
        </text>
        {/* 16 LRegs in a 2×8 grid */}
        {Array.from({ length: 16 }).map((_, k) => {
          const col = k % 8;
          const row = Math.floor(k / 8);
          const innerX = lregs.x + 1.5;
          const innerY = lregs.y + 4.0;
          const innerW = lregs.w - 3;
          const innerH = lregs.h - 5.0;
          const lw = innerW / 8;
          const lh = innerH / 2;
          const isGp = k < 8;
          return (
            <g key={k}>
              <rect
                x={innerX + col * lw}
                y={innerY + row * lh}
                width={lw - 0.25}
                height={lh - 0.25}
                rx={0.3}
                fill={isGp ? "#7c3aed" : "#e4e4e7"}
                stroke={isGp ? "#5b21b6" : "#a1a1aa"}
                strokeWidth={0.15}
                opacity={0.95}
              />
              <text
                x={innerX + col * lw + (lw - 0.25) / 2}
                y={innerY + row * lh + (lh - 0.25) / 2 + 0.3}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={1.0}
                fontWeight={800}
                fill={isGp ? "#ffffff" : "#52525b"}
                style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
              >
                L{k}
              </text>
            </g>
          );
        })}
      </g>

      {/* SFPU ↔ Dst and SFPU ↔ LRegs bidirectional hints */}
      <Arrow
        x1={sfpu.x + sfpu.w * 0.5}
        y1={sfpu.y}
        x2={sfpu.x + sfpu.w * 0.5}
        y2={dst.y + dst.h}
        color="#c084fc"
        dashed
      />
      <Arrow
        x1={sfpu.x + sfpu.w}
        y1={sfpu.y + sfpu.h * 0.5}
        x2={lregs.x}
        y2={lregs.y + lregs.h * 0.5}
        color="#a855f7"
        dashed
        horizontal
      />
    </g>
  );
}

/* -------------------- helpers -------------------- */

function Bank({
  box,
  label,
  sublabel,
  cols,
  rows,
  color,
  deep,
  denseFill,
  highlight,
  dim,
}: {
  box: { x: number; y: number; w: number; h: number };
  label: string;
  sublabel?: string;
  cols: number;
  rows: number;
  color: string;
  deep: boolean;
  denseFill?: boolean;
  highlight?: string | null;
  dim?: boolean;
}) {
  // Title on its own line, sublabel below it. Reserves enough room that the
  // two never collide regardless of how long the sublabel gets.
  const titleH = 2.0;
  const subH = sublabel ? 1.6 : 0;
  const headerH = titleH + subH + 0.6;
  const innerX = box.x + 0.8;
  const innerY = box.y + headerH;
  const innerW = box.w - 1.6;
  const innerH = box.h - headerH - 0.6;
  const cw = innerW / cols;
  const ch = innerH / rows;
  return (
    <g opacity={dim ? 0.4 : 1}>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={0.6}
        fill="#ffffff"
        stroke={highlight ?? color}
        strokeWidth={highlight ? 0.9 : 0.5}
        opacity={1} />
      <text x={box.x + 1} y={box.y + titleH * 0.85}
        fontSize={1.3} fontWeight={800} fill={color}
        style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
        {label}
      </text>
      {sublabel && (
        <text x={box.x + 1} y={box.y + titleH + subH * 0.75}
          fontSize={0.95} fontWeight={600} fill={color} opacity={0.7}
          style={{ fontFamily: "JetBrains Mono, ui-monospace" }}>
          {sublabel}
        </text>
      )}
      <g>
        {Array.from({ length: rows }).map((_, r2) =>
          Array.from({ length: cols }).map((_, c) => {
            const seed = (r2 * 13 + c * 7 + label.length) % 17;
            const lit = denseFill ? seed > 6 : seed > 9;
            return (
              <rect
                key={`${r2}-${c}`}
                x={innerX + c * cw + 0.1}
                y={innerY + r2 * ch + 0.1}
                width={Math.max(0.2, cw - 0.2)}
                height={Math.max(0.2, ch - 0.2)}
                fill={color}
                opacity={deep ? (lit ? 0.88 : 0.18) : lit ? 0.55 : 0.12}
              />
            );
          })
        )}
      </g>
    </g>
  );
}

function Arrow({
  x1,
  y1,
  x2,
  y2,
  color,
  dashed,
  horizontal,
  toLabel,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  dashed?: boolean;
  horizontal?: boolean;
  toLabel?: string;
}) {
  const headSize = 0.7;
  return (
    <g>
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={color}
        strokeWidth={0.18}
        strokeDasharray={dashed ? "0.5 0.5" : undefined}
        opacity={0.8}
      />
      {horizontal ? (
        <polygon
          points={`${x2},${y2} ${x2 - headSize},${y2 - headSize / 2} ${x2 - headSize},${y2 + headSize / 2}`}
          fill={color}
          opacity={0.85}
        />
      ) : (
        <polygon
          points={`${x2},${y2} ${x2 - headSize / 2},${y2 - headSize} ${x2 + headSize / 2},${y2 - headSize}`}
          fill={color}
          opacity={0.85}
        />
      )}
      {toLabel && (
        <text
          x={x2 + 0.6}
          y={y2 + 0.5}
          fontSize={0.9}
          fill={color}
          style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
        >
          {toLabel}
        </text>
      )}
    </g>
  );
}
