import { useCallback, useEffect, useRef, useState } from "react";
import { Box, clampViewBox, ease, fitChip, lerpBox } from "./world";

interface Opts {
  initial?: Box;
  /** Minimum viewBox.w (max zoom-in). */
  minW?: number;
  /** Maximum viewBox.w (max zoom-out). */
  maxW?: number;
}

/**
 * Pan + zoom state for an SVG viewBox, with smooth fly-to animation.
 *
 * - `viewBox` is the live, render-ready box.
 * - `flyTo(target)` smoothly interpolates to a target rect over ~400ms.
 * - `zoomAt({clientX, clientY}, factor)` zooms toward a screen point.
 * - `panBy(dx, dy)` translates the viewBox in *world* units.
 *
 * The hook does not own the SVG element, but it does expose a ref to attach so
 * it can compute world↔screen conversions accurately.
 */
export function useViewBox(opts: Opts = {}) {
  const initial = opts.initial ?? fitChip();
  const minW = opts.minW ?? 6;       // can zoom into ~1/3 of a Tensix tile
  const maxW = opts.maxW ?? 4000;     // can zoom out a bit past the whole chip

  const [viewBox, setViewBox] = useState<Box>(initial);
  const viewBoxRef = useRef<Box>(initial);
  viewBoxRef.current = viewBox;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const flyRaf = useRef<number | null>(null);

  const cancelFly = useCallback(() => {
    if (flyRaf.current != null) {
      cancelAnimationFrame(flyRaf.current);
      flyRaf.current = null;
    }
  }, []);

  /** Smoothly interpolate from current viewBox to `target`. */
  const flyTo = useCallback(
    (target: Box, durationMs = 480) => {
      cancelFly();
      const start = viewBoxRef.current;
      const t0 = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - t0) / durationMs);
        const e = ease(t);
        const next = clampViewBox(lerpBox(start, target, e));
        setViewBox(next);
        if (t < 1) flyRaf.current = requestAnimationFrame(tick);
        else flyRaf.current = null;
      };
      flyRaf.current = requestAnimationFrame(tick);
    },
    [cancelFly]
  );

  /** Instant (no animation) — used for drag-pan and wheel-zoom. */
  const setNow = useCallback(
    (next: Box) => {
      cancelFly();
      setViewBox(clampViewBox(next));
    },
    [cancelFly]
  );

  /** Convert a screen point (relative to the SVG) into world coords. */
  const screenToWorld = useCallback((sx: number, sy: number): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const fx = (sx - rect.left) / rect.width;
    const fy = (sy - rect.top) / rect.height;
    const vb = viewBoxRef.current;
    return { x: vb.x + fx * vb.w, y: vb.y + fy * vb.h };
  }, []);

  /** Zoom toward a screen-space anchor point. factor > 1 = zoom in. */
  const zoomAt = useCallback(
    (clientX: number, clientY: number, factor: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const fx = (clientX - rect.left) / rect.width;
      const fy = (clientY - rect.top) / rect.height;
      const vb = viewBoxRef.current;

      let newW = vb.w / factor;
      let newH = vb.h / factor;
      const aspectClamp = (w: number) => Math.max(minW, Math.min(maxW, w));
      newW = aspectClamp(newW);
      newH = newW * (vb.h / vb.w);

      // Keep the anchor point pinned in screen space.
      const anchorWorldX = vb.x + fx * vb.w;
      const anchorWorldY = vb.y + fy * vb.h;
      const newX = anchorWorldX - fx * newW;
      const newY = anchorWorldY - fy * newH;
      setNow({ x: newX, y: newY, w: newW, h: newH });
    },
    [minW, maxW, setNow]
  );

  /** Pan in world coordinates. */
  const panBy = useCallback((dx: number, dy: number) => {
    const vb = viewBoxRef.current;
    setNow({ ...vb, x: vb.x + dx, y: vb.y + dy });
  }, [setNow]);

  /** Reset to initial. */
  const reset = useCallback(() => flyTo(initial), [flyTo, initial]);

  useEffect(() => cancelFly, [cancelFly]);

  return {
    viewBox,
    svgRef,
    flyTo,
    setNow,
    screenToWorld,
    zoomAt,
    panBy,
    reset,
  };
}
