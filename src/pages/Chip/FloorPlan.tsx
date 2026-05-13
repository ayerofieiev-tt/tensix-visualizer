import { motion } from "framer-motion";
import { chip, getTileKindAt, TileKind } from "@/data";
import type { SelectedTile } from "./index";

/** Per-kind visual tokens. swatch is used in legend dots. */
export const TILE_COLORS: Record<
  TileKind,
  { fill: string; ring: string; label: string; glyph: string; swatch: string; name: string }
> = {
  tensix: {
    fill: "fill-teal-400/70",
    ring: "stroke-teal-300/60",
    label: "text-teal-100",
    glyph: "T",
    swatch: "bg-teal-400 ring-teal-300/40",
    name: "Tensix",
  },
  ethernet: {
    fill: "fill-violet-400/70",
    ring: "stroke-violet-300/60",
    label: "text-violet-100",
    glyph: "E",
    swatch: "bg-violet-400 ring-violet-300/40",
    name: "Ethernet",
  },
  dram: {
    fill: "fill-amber-400/75",
    ring: "stroke-amber-300/60",
    label: "text-amber-100",
    glyph: "D",
    swatch: "bg-amber-400 ring-amber-300/40",
    name: "DRAM",
  },
  pcie: {
    fill: "fill-pink-400/80",
    ring: "stroke-pink-300/60",
    label: "text-pink-50",
    glyph: "P",
    swatch: "bg-pink-400 ring-pink-300/40",
    name: "PCIe",
  },
  empty: {
    fill: "fill-zinc-800/40",
    ring: "stroke-zinc-700/40",
    label: "text-zinc-700",
    glyph: "·",
    swatch: "bg-zinc-700 ring-zinc-600/40",
    name: "reserved",
  },
};

/** Layout constants (in SVG user units, not pixels). */
const CELL = 42;
const GAP = 4;
const PAD_LEFT = 28;
const PAD_TOP = 24;

export default function FloorPlan({
  selected,
  onSelect,
  onHover,
}: {
  selected: SelectedTile;
  onSelect: (t: SelectedTile) => void;
  onHover: (t: SelectedTile) => void;
}) {
  const [w, h] = chip.tile_grid.shape_xy;
  const innerW = w * CELL + (w - 1) * GAP;
  const innerH = h * CELL + (h - 1) * GAP;
  const totalW = innerW + PAD_LEFT + 8;
  const totalH = innerH + PAD_TOP + 8;

  return (
    <svg
      viewBox={`0 0 ${totalW} ${totalH}`}
      className="w-full select-none"
      role="img"
      aria-label="Blackhole chip floor plan"
      onMouseLeave={() => onHover(null)}
    >
      {/* X axis labels (top) */}
      {Array.from({ length: w }).map((_, x) => (
        <text
          key={`xlbl-${x}`}
          x={PAD_LEFT + x * (CELL + GAP) + CELL / 2}
          y={PAD_TOP - 8}
          textAnchor="middle"
          className={`fill-zinc-500 mono text-[9px] ${
            selected && selected.x === x ? "fill-amber-300" : ""
          }`}
        >
          {x}
        </text>
      ))}

      {/* Y axis labels (left) */}
      {Array.from({ length: h }).map((_, y) => (
        <text
          key={`ylbl-${y}`}
          x={PAD_LEFT - 10}
          y={PAD_TOP + y * (CELL + GAP) + CELL / 2 + 3}
          textAnchor="end"
          className={`fill-zinc-500 mono text-[9px] ${
            selected && selected.y === y ? "fill-amber-300" : ""
          }`}
        >
          {y}
        </text>
      ))}

      {/* Tiles */}
      <g transform={`translate(${PAD_LEFT}, ${PAD_TOP})`}>
        {Array.from({ length: h }).map((_, y) =>
          Array.from({ length: w }).map((_, x) => {
            const kind = getTileKindAt(x, y);
            const isSelected = !!selected && selected.x === x && selected.y === y;
            const isCrosshair =
              !!selected && !isSelected && (selected.x === x || selected.y === y);
            return (
              <TileCell
                key={`${x}-${y}`}
                x={x}
                y={y}
                kind={kind}
                isSelected={isSelected}
                isCrosshair={isCrosshair}
                onSelect={onSelect}
                onHover={onHover}
              />
            );
          })
        )}
      </g>
    </svg>
  );
}

function TileCell({
  x,
  y,
  kind,
  isSelected,
  isCrosshair,
  onSelect,
  onHover,
}: {
  x: number;
  y: number;
  kind: TileKind;
  isSelected: boolean;
  isCrosshair: boolean;
  onSelect: (t: SelectedTile) => void;
  onHover: (t: SelectedTile) => void;
}) {
  const t = TILE_COLORS[kind];
  const px = x * (CELL + GAP);
  const py = y * (CELL + GAP);
  const isInteractive = kind !== "empty";
  const cx = px + CELL / 2;
  const cy = py + CELL / 2;

  return (
    <motion.g
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: (x + y) * 0.008, duration: 0.3 }}
      onMouseEnter={() => isInteractive && onHover({ x, y, kind })}
      onMouseLeave={() => isInteractive && onHover(null)}
      onClick={() => isInteractive && onSelect({ x, y, kind })}
      style={isInteractive ? { cursor: "pointer" } : undefined}
    >
      {/* Selected/hover ring (below the tile so the lift looks right) */}
      {isInteractive && (
        <motion.rect
          x={px - 1.5}
          y={py - 1.5}
          width={CELL + 3}
          height={CELL + 3}
          rx={6}
          ry={6}
          fill="none"
          stroke="rgb(251 191 36)"
          strokeWidth={2}
          animate={{
            opacity: isSelected ? 1 : 0,
            y: isSelected ? py - 3.5 : py - 1.5,
          }}
          initial={false}
          transition={{ type: "spring", stiffness: 380, damping: 28 }}
        />
      )}

      <motion.rect
        x={px}
        y={py}
        width={CELL}
        height={CELL}
        rx={5}
        ry={5}
        className={t.fill}
        animate={{
          opacity: isCrosshair ? 0.4 : 1,
          y: isSelected ? py - 2 : py,
        }}
        initial={false}
        transition={{ type: "spring", stiffness: 380, damping: 28 }}
        whileHover={isInteractive ? { y: py - 2 } : undefined}
      />

      {/* Inner glyph */}
      <motion.text
        x={cx}
        textAnchor="middle"
        dominantBaseline="central"
        className={`mono text-[12px] font-bold ${
          isInteractive ? "fill-zinc-950/80" : "fill-zinc-700"
        }`}
        style={{ pointerEvents: "none" }}
        animate={{ y: isSelected ? cy - 2 : cy }}
        initial={false}
        transition={{ type: "spring", stiffness: 380, damping: 28 }}
      >
        {t.glyph}
      </motion.text>
    </motion.g>
  );
}
