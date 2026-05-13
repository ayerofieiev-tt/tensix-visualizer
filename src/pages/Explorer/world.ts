/**
 * World coordinate system for the zoomable architecture explorer.
 *
 * One "world unit" is small enough that the entire chip fits in a manageable
 * rectangle, but large enough that you can zoom into a single SFPU lane.
 *
 *   1 tile cell   = 100 × 100 world units
 *   Whole chip    = 1700 × 1200 world units (17 × 12 grid)
 *
 * Sub-regions inside a T-tile (origin = top-left of the cell):
 *
 *   +--------+-----------------------+
 *   | RISC-V |  Tensix engine        |
 *   | cores  |    (UNPACK/MATH/PACK  |
 *   | column |     + FPU + SFPU)     |
 *   | (30w)  |       (60w x 60h)     |
 *   +--------+-----------------------+
 *   |        L1 SRAM (1.5 MB)        |
 *   |                  (100w x 40h)  |
 *   +--------------------------------+
 *
 * These constants are the source of truth for all layers.
 */

import { chip } from "@/data";

export const TILE = 100;
export const [GRID_W, GRID_H] = chip.tile_grid.shape_xy;
export const WORLD_W = GRID_W * TILE;
export const WORLD_H = GRID_H * TILE;

/** Sub-regions of a T-tile, in tile-local coordinates (0..100 in each axis). */
export const TTILE_LAYOUT = {
  cores: { x: 4, y: 6, w: 26, h: 54 },          // five RISC-V cores stacked
  tensix: { x: 34, y: 6, w: 62, h: 54 },         // matrix + vector engine
  sram: { x: 4, y: 64, w: 92, h: 32 },           // L1 SRAM bar
};

/**
 * Inside the Tensix sub-region (local 0..1 normalized → multiply by tensix box w/h).
 *
 * Important: the FPU and SFPU are *compute units*, while SrcA/SrcB/Dst/LRegs
 * are *register files* that the compute units read from and write to. They
 * are laid out as peers so the diagram doesn't mislead.
 *
 * Vertical dataflow (top to bottom):
 *
 *   pipes        ── instructions arrive
 *   ────────
 *   SrcA  SrcB   ── matrix operand banks (filled by UNPACK)
 *   ────────
 *   FPU          ── matrix FMA compute strip (reads SrcA·SrcB, writes Dst)
 *   ────────
 *   Dst          ── 1024×16 accumulator (peer of FPU/SFPU, drained by PACK)
 *   ────────
 *   SFPU  LRegs  ── 32-lane vector engine + its register file
 */
export const TENSIX_LAYOUT = {
  pipes: { x: 0.04, y: 0.04, w: 0.92, h: 0.26 },
  srcA:  { x: 0.04, y: 0.33, w: 0.45, h: 0.16 },
  srcB:  { x: 0.51, y: 0.33, w: 0.45, h: 0.16 },
  fpu:   { x: 0.04, y: 0.51, w: 0.92, h: 0.07 },   // thin compute strip
  dst:   { x: 0.04, y: 0.60, w: 0.92, h: 0.18 },
  sfpu:  { x: 0.04, y: 0.80, w: 0.34, h: 0.18 },   // 32-lane compute + label
  lregs: { x: 0.40, y: 0.80, w: 0.56, h: 0.18 },   // LReg file (peer)
};

export interface Box { x: number; y: number; w: number; h: number; }

/** World-space bounding box for one tile cell. */
export function tileBox(x: number, y: number): Box {
  return { x: x * TILE, y: y * TILE, w: TILE, h: TILE };
}

/** Convert a tile-local sub-rect into world-space coordinates. */
export function subBox(tileX: number, tileY: number, sub: Box): Box {
  return {
    x: tileX * TILE + sub.x,
    y: tileY * TILE + sub.y,
    w: sub.w,
    h: sub.h,
  };
}

/** Compute world-space box for the Tensix engine within a given T-tile. */
export function tensixBox(tx: number, ty: number): Box {
  return subBox(tx, ty, TTILE_LAYOUT.tensix);
}

/** Helper: clamp a viewBox so it can't fall outside world bounds (with margin). */
export function clampViewBox(vb: Box, margin = 200): Box {
  const minX = -margin;
  const minY = -margin;
  const maxX = WORLD_W + margin - vb.w;
  const maxY = WORLD_H + margin - vb.h;
  return {
    x: Math.max(minX, Math.min(maxX, vb.x)),
    y: Math.max(minY, Math.min(maxY, vb.y)),
    w: vb.w,
    h: vb.h,
  };
}

/** A viewBox that exactly fits the whole chip with some padding. */
export function fitChip(padding = 60): Box {
  return { x: -padding, y: -padding, w: WORLD_W + 2 * padding, h: WORLD_H + 2 * padding };
}

/** A viewBox that frames a specific world-space rect with padding. */
export function fitRect(r: Box, padding = 20): Box {
  return { x: r.x - padding, y: r.y - padding, w: r.w + 2 * padding, h: r.h + 2 * padding };
}

/** Linear interpolation between two viewBoxes (used for fly-to animation). */
export function lerpBox(a: Box, b: Box, t: number): Box {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    w: a.w + (b.w - a.w) * t,
    h: a.h + (b.h - a.h) * t,
  };
}

/** Smoothstep ease curve. */
export function ease(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * Convert a viewBox width into "world units per screen pixel" given a render
 * width. This is the only thing layers need to decide whether to draw their
 * details — at small zoom, everything is just a colored square; at large zoom,
 * the details fade in.
 */
export function pxPerWorldUnit(vbWidth: number, screenWidth: number): number {
  return screenWidth / vbWidth;
}

/** Zoom level thresholds. Tweakable: when each layer of detail appears. */
export const THRESHOLDS = {
  tileLabel: 0.7,    // px-per-world-unit at which big "T" glyph + coord show
  tileInside: 1.6,   // … RISC-V cores + Tensix block + SRAM bar appear
  tensixDeep: 6,     // … FPU/SFPU internal structure appears
  tensixCells: 14,   // … individual Dst rows / SFPU lanes labeled
};

export type DetailLevel = "chip" | "tileGlyph" | "tileInside" | "tensix" | "tensixDeep";

export function detailLevelFor(pxPerUnit: number): DetailLevel {
  if (pxPerUnit >= THRESHOLDS.tensixCells) return "tensixDeep";
  if (pxPerUnit >= THRESHOLDS.tensixDeep) return "tensix";
  if (pxPerUnit >= THRESHOLDS.tileInside) return "tileInside";
  if (pxPerUnit >= THRESHOLDS.tileLabel) return "tileGlyph";
  return "chip";
}
