import { fabric, getTileKindAt } from "@/data";
import { DetailLevel, GRID_H, GRID_W, TILE } from "../world";

/**
 * Renders the two Network-on-Chip meshes that connect every tile.
 *
 * - At chip level: thin grid of router→router links, one stripe per NoC.
 * - At tile-inside level: a small NIU (NOC Interface Unit) box inside each
 *   tile showing its 4 command buffers (`fabric.noc.cmd_bufs_per_tile_per_noc`).
 * - Two NoC instances (NOC0, NOC1) — drawn as two parallel lines on each link
 *   and as two columns of cmd-buf ticks in the NIU.
 */
export const NOC_COLORS = {
  noc0: "#0284c7", // sky-600 — strong on white
  noc1: "#e11d48", // rose-600
};

export default function NocLayer({
  level,
  visibleBox,
  show,
  highlightTile,
}: {
  level: DetailLevel;
  visibleBox: { x: number; y: number; w: number; h: number };
  show: { noc0: boolean; noc1: boolean };
  highlightTile?: [number, number] | null;
}) {
  if (!show.noc0 && !show.noc1) return null;

  // Compute the visible window of tiles (with one-tile overscan).
  const x0 = Math.max(0, Math.floor(visibleBox.x / TILE) - 1);
  const x1 = Math.min(GRID_W, Math.ceil((visibleBox.x + visibleBox.w) / TILE) + 1);
  const y0 = Math.max(0, Math.floor(visibleBox.y / TILE) - 1);
  const y1 = Math.min(GRID_H, Math.ceil((visibleBox.y + visibleBox.h) / TILE) + 1);

  // The mesh "router" sits at the center of each active tile.
  const r = TILE / 2;
  const linkOffset = 1.6; // separation between NOC0/NOC1 stripes (world units)

  // Build the list of active tile coords inside the window.
  const tiles: Array<[number, number]> = [];
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (getTileKindAt(x, y) !== "empty") tiles.push([x, y]);
    }
  }

  // Edges: every adjacent (right, down) pair of active tiles.
  const edges: Array<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    axis: "h" | "v";
    a: [number, number];
    b: [number, number];
  }> = [];
  for (const [x, y] of tiles) {
    if (x + 1 < GRID_W && getTileKindAt(x + 1, y) !== "empty") {
      edges.push({
        x1: x * TILE + r,
        y1: y * TILE + r,
        x2: (x + 1) * TILE + r,
        y2: y * TILE + r,
        axis: "h",
        a: [x, y],
        b: [x + 1, y],
      });
    }
    if (y + 1 < GRID_H && getTileKindAt(x, y + 1) !== "empty") {
      edges.push({
        x1: x * TILE + r,
        y1: y * TILE + r,
        x2: x * TILE + r,
        y2: (y + 1) * TILE + r,
        axis: "v",
        a: [x, y],
        b: [x, y + 1],
      });
    }
  }

  const hl = highlightTile;
  const edgeTouchesHL = (e: { a: [number, number]; b: [number, number] }) =>
    !!hl && ((e.a[0] === hl[0] && e.a[1] === hl[1]) || (e.b[0] === hl[0] && e.b[1] === hl[1]));

  // Opacity / line weight thresholds — strong enough to read at chip level,
  // not so strong that it hides tile detail.
  const baseOpacity = level === "chip" ? 0.55 : level === "tileGlyph" ? 0.45 : 0.22;
  const baseStroke = level === "chip" ? 1.0 : level === "tileGlyph" ? 0.85 : 0.5;

  return (
    <g style={{ pointerEvents: "none" }}>
      {/* Links */}
      <g>
        {edges.map((e, i) => {
          const isHL = edgeTouchesHL(e);
          const opacity = isHL ? 0.95 : baseOpacity;
          const stroke = isHL ? baseStroke * 1.7 : baseStroke;
          const dx = e.axis === "h" ? 0 : linkOffset;
          const dy = e.axis === "v" ? 0 : linkOffset;
          return (
            <g key={i}>
              {show.noc0 && (
                <line
                  x1={e.x1 - dx / 2}
                  y1={e.y1 - dy / 2}
                  x2={e.x2 - dx / 2}
                  y2={e.y2 - dy / 2}
                  stroke={NOC_COLORS.noc0}
                  strokeWidth={stroke}
                  opacity={opacity}
                  strokeLinecap="round"
                />
              )}
              {show.noc1 && (
                <line
                  x1={e.x1 + dx / 2}
                  y1={e.y1 + dy / 2}
                  x2={e.x2 + dx / 2}
                  y2={e.y2 + dy / 2}
                  stroke={NOC_COLORS.noc1}
                  strokeWidth={stroke}
                  opacity={opacity}
                  strokeLinecap="round"
                />
              )}
            </g>
          );
        })}
      </g>

      {/* Routers (one dot per active tile center) */}
      <g>
        {tiles.map(([x, y]) => {
          const cx = x * TILE + r;
          const cy = y * TILE + r;
          const isHL = !!hl && hl[0] === x && hl[1] === y;
          const radius = level === "chip" ? 1.6 : level === "tileGlyph" ? 1.4 : 0.9;
          return (
            <g key={`${x}-${y}`}>
              {show.noc0 && (
                <circle
                  cx={cx - linkOffset / 2}
                  cy={cy}
                  r={radius}
                  fill={NOC_COLORS.noc0}
                  opacity={isHL ? 1 : baseOpacity + 0.2}
                />
              )}
              {show.noc1 && (
                <circle
                  cx={cx + linkOffset / 2}
                  cy={cy}
                  r={radius}
                  fill={NOC_COLORS.noc1}
                  opacity={isHL ? 1 : baseOpacity + 0.2}
                />
              )}
            </g>
          );
        })}
      </g>

      {/* NIU detail boxes (per-tile, only at tile-inside zoom or deeper) */}
      {(level === "tileInside" || level === "tensix" || level === "tensixDeep") && (
        <g>
          {tiles.map(([x, y]) => (
            <NiuBox key={`niu-${x}-${y}`} tx={x} ty={y} show={show} />
          ))}
        </g>
      )}
    </g>
  );
}

/**
 * A small NIU box drawn inside one tile, just above the tile interior. Shows
 * the 4 NOC command buffers per NoC and a tiny "NIU · 16 txn IDs" label.
 */
function NiuBox({
  tx,
  ty,
  show,
}: {
  tx: number;
  ty: number;
  show: { noc0: boolean; noc1: boolean };
}) {
  // Place along the top of the tile, just above the cores/Tensix row.
  // Tile interior leaves y=0..6 mostly empty (we use it for the tile coord label).
  // We park the NIU in the top-right ~36 units of width × 4.5 high.
  const nx = tx * TILE + 60;
  const ny = ty * TILE + 1.5;
  const nw = 38;
  const nh = 3.5;
  const cmdBufs = fabric.noc.cmd_bufs_per_tile_per_noc;
  const slotW = (nw - 11) / cmdBufs;

  return (
    <g>
      <rect
        x={nx}
        y={ny}
        width={nw}
        height={nh}
        rx={0.6}
        fill="#ffffff"
        stroke="#52525b"
        strokeWidth={0.25}
        opacity={1}
      />
      <text
        x={nx + 1.2}
        y={ny + nh * 0.62}
        fontSize={1.5}
        fontWeight={800}
        fill="#27272a"
        dominantBaseline="middle"
        style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
      >
        NIU
      </text>
      {/* NOC0 row */}
      {show.noc0 && (
        <g>
          {Array.from({ length: cmdBufs }).map((_, i) => (
            <rect
              key={i}
              x={nx + 8 + i * slotW + 0.15}
              y={ny + 0.5}
              width={Math.max(0.4, slotW - 0.3)}
              height={(nh - 1) / 2}
              rx={0.2}
              fill={NOC_COLORS.noc0}
              opacity={i === 0 ? 0.95 : 0.55}
            />
          ))}
        </g>
      )}
      {/* NOC1 row */}
      {show.noc1 && (
        <g>
          {Array.from({ length: cmdBufs }).map((_, i) => (
            <rect
              key={i}
              x={nx + 8 + i * slotW + 0.15}
              y={ny + nh / 2 + 0.05}
              width={Math.max(0.4, slotW - 0.3)}
              height={(nh - 1) / 2}
              rx={0.2}
              fill={NOC_COLORS.noc1}
              opacity={i === 0 ? 0.95 : 0.55}
            />
          ))}
        </g>
      )}
      <text
        x={nx + nw - 0.8}
        y={ny + nh * 0.62}
        fontSize={1.0}
        fontWeight={600}
        fill="#52525b"
        textAnchor="end"
        dominantBaseline="middle"
        style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
      >
        4 cmd · 16 txn
      </text>
    </g>
  );
}
