import { chip, getTileKindAt, type TileKind } from "@/data";
import { GRID_H, GRID_W, TILE, DetailLevel } from "../world";

/**
 * The chip-level grid. Always rendered. At low zoom it's just colored squares;
 * at higher zoom it adds the type glyph and tile coordinate.
 */
export const TILE_FILL: Record<TileKind, string> = {
  tensix:   "#0d9488",   // teal-600 — saturated and high contrast on white
  ethernet: "#7c3aed",   // violet-600
  dram:     "#ea580c",   // orange-600 — distinct from amber accent
  pcie:     "#db2777",   // pink-600
  empty:    "#e7e5e4",   // stone-200
};

export const TILE_FILL_DIM: Record<TileKind, string> = {
  tensix:   "#14b8a6",   // teal-500
  ethernet: "#a855f7",
  dram:     "#fb923c",
  pcie:     "#ec4899",
  empty:    "#f5f5f4",
};

export default function ChipLayer({
  level,
  hoveredXY,
  selectedXY,
  onTileHover,
  onTileClick,
}: {
  level: DetailLevel;
  hoveredXY: [number, number] | null;
  selectedXY: [number, number] | null;
  onTileHover: (xy: [number, number] | null) => void;
  onTileClick: (xy: [number, number]) => void;
}) {
  const showGlyph = level === "tileGlyph" || level === "tileInside" || level === "tensix" || level === "tensixDeep";
  const showCoord = level === "tileInside" || level === "tensix" || level === "tensixDeep";

  return (
    <g>
      {/* Subtle chip outline */}
      <rect
        x={-8}
        y={-8}
        width={GRID_W * TILE + 16}
        height={GRID_H * TILE + 16}
        rx={10}
        fill="none"
        stroke="#a1a1aa"
        strokeWidth={0.6}
        strokeDasharray="2 3"
        opacity={0.7}
      />

      {Array.from({ length: GRID_H }).map((_, y) =>
        Array.from({ length: GRID_W }).map((_, x) => {
          const kind = getTileKindAt(x, y);
          const px = x * TILE;
          const py = y * TILE;
          const interactive = kind !== "empty";
          const isSelected = !!selectedXY && selectedXY[0] === x && selectedXY[1] === y;
          const isHovered = !!hoveredXY && hoveredXY[0] === x && hoveredXY[1] === y;
          const isCrosshair = !!selectedXY && !isSelected && (selectedXY[0] === x || selectedXY[1] === y);

          // When we're zoomed in close to one tile, dim every other tile so the
          // user's focus is unambiguous.
          const dim = (level === "tensix" || level === "tensixDeep") && !isSelected;

          return (
            <g
              key={`${x}-${y}`}
              onMouseEnter={interactive ? () => onTileHover([x, y]) : undefined}
              onMouseLeave={interactive ? () => onTileHover(null) : undefined}
              onClick={interactive ? (e) => {
                e.stopPropagation();
                onTileClick([x, y]);
              } : undefined}
              style={interactive ? { cursor: "pointer" } : undefined}
            >
              <rect
                x={px + 1}
                y={py + 1}
                width={TILE - 2}
                height={TILE - 2}
                rx={6}
                fill={dim ? TILE_FILL_DIM[kind] : TILE_FILL[kind]}
                fillOpacity={kind === "empty" ? 1 : dim ? 0.35 : 0.92}
                stroke={isSelected ? "#b45309" : isHovered ? "#d97706" : "#27272a"}
                strokeWidth={isSelected ? 2.4 : isHovered ? 1.6 : 0.5}
                strokeOpacity={isCrosshair ? 0.2 : 1}
              />

              {showGlyph && kind !== "empty" && (
                <text
                  x={px + TILE / 2}
                  y={py + TILE / 2 + 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={kind === "pcie" ? 38 : 36}
                  fontWeight={800}
                  fill="#ffffff"
                  fillOpacity={dim ? 0.55 : 0.95}
                  style={{ pointerEvents: "none", fontFamily: "JetBrains Mono, ui-monospace" }}
                >
                  {kind === "tensix" ? "T" : kind === "ethernet" ? "E" : kind === "dram" ? "D" : "P"}
                </text>
              )}

              {showCoord && kind !== "empty" && (
                <text
                  x={px + 6}
                  y={py + 12}
                  fontSize={8}
                  fontWeight={700}
                  fill="#ffffff"
                  fillOpacity={0.85}
                  style={{ pointerEvents: "none", fontFamily: "JetBrains Mono, ui-monospace" }}
                >
                  {x},{y}
                </text>
              )}
            </g>
          );
        })
      )}

      {/* Notes — chip title appears only at fully-zoomed-out */}
      {level === "chip" && (
        <text
          x={GRID_W * TILE / 2}
          y={-30}
          textAnchor="middle"
          fontSize={32}
          fontWeight={800}
          fill="#b45309"
          style={{ fontFamily: "Inter, ui-sans-serif" }}
        >
          {chip.chip}
        </text>
      )}
      {level === "chip" && (
        <text
          x={GRID_W * TILE / 2}
          y={-10}
          textAnchor="middle"
          fontSize={11}
          fill="#52525b"
          style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
        >
          {chip.tile_counts.tensix} T-tiles · {chip.tile_counts.ethernet} E-tiles · {chip.tile_counts.dram} DRAM channels · 1 PCIe · 17 × 12 grid
        </text>
      )}
    </g>
  );
}
