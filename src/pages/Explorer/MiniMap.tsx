import { getTileKindAt } from "@/data";
import { GRID_H, GRID_W, TILE, WORLD_H, WORLD_W, Box } from "./world";
import { TILE_FILL } from "./layers/ChipLayer";

/**
 * A small chip overview that shows where the main viewport is currently
 * looking. Click anywhere on the minimap to fly the main canvas there.
 */
export default function MiniMap({
  viewBox,
  onJump,
}: {
  viewBox: Box;
  onJump: (worldX: number, worldY: number) => void;
}) {
  const W = 168;
  const H = (W * GRID_H) / GRID_W;
  const sx = W / WORLD_W;
  const sy = H / WORLD_H;

  function handleClick(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const fx = (e.clientX - rect.left) / rect.width;
    const fy = (e.clientY - rect.top) / rect.height;
    onJump(fx * WORLD_W, fy * WORLD_H);
  }

  return (
    <div className="rounded-lg ring-1 ring-zinc-200 bg-white/95 p-2 backdrop-blur shadow-sm">
      <div className="text-[9px] mono uppercase tracking-wider text-zinc-500 mb-1.5 flex items-center justify-between">
        <span>chip overview</span>
        <span>{GRID_W}×{GRID_H}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-[168px] h-auto cursor-crosshair"
        onClick={handleClick}
      >
        {/* tile dots */}
        {Array.from({ length: GRID_H }).map((_, y) =>
          Array.from({ length: GRID_W }).map((_, x) => {
            const kind = getTileKindAt(x, y);
            if (kind === "empty") return null;
            return (
              <rect
                key={`${x}-${y}`}
                x={x * (W / GRID_W) + 0.5}
                y={y * (H / GRID_H) + 0.5}
                width={(W / GRID_W) - 1}
                height={(H / GRID_H) - 1}
                rx={1}
                fill={TILE_FILL[kind]}
                opacity={0.75}
              />
            );
          })
        )}

        {/* viewport rectangle */}
        <rect
          x={viewBox.x * sx}
          y={viewBox.y * sy}
          width={viewBox.w * sx}
          height={viewBox.h * sy}
          fill="rgba(217, 119, 6, 0.18)"
          stroke="#b45309"
          strokeWidth={1.4}
          rx={2}
        />
      </svg>
    </div>
  );
}

void TILE; // keep import for clarity in this module's coord-space context
