import { useEffect, useState } from "react";
import { Packet } from "../scenario";
import { TILE } from "../world";
import { NOC_COLORS } from "./NocLayer";

/**
 * Overlay rendered ON TOP of the chip + tile + tensix layers during scenario
 * playback. Two visual elements:
 *
 *  1. A pulsing ring around each "highlighted" tile.
 *  2. Animated packets traveling along NOC paths (XY-dimension-ordered).
 *
 * The layer is purely visual — input handling stays on the underlying tile
 * layer. Pointer events are disabled so clicks pass through.
 */
export default function AccentsLayer({
  highlightTiles,
  packets,
  active,
}: {
  highlightTiles?: [number, number][];
  packets?: Packet[];
  active: boolean;
}) {
  if (!active) return null;

  return (
    <g style={{ pointerEvents: "none" }}>
      {(highlightTiles ?? []).map(([x, y]) => (
        <TilePulse key={`${x}-${y}`} x={x} y={y} />
      ))}
      {(packets ?? []).map((p, i) => (
        <PacketAnim key={`${p.from.join(",")}-${p.to.join(",")}-${i}`} packet={p} />
      ))}
    </g>
  );
}

function TilePulse({ x, y }: { x: number; y: number }) {
  const px = x * TILE;
  const py = y * TILE;
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      setT(((now - t0) / 1100) % 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const grow = 6 + t * 14; // grows outward
  const opacity = 0.9 - t * 0.9;
  return (
    <g>
      <rect
        x={px - 2}
        y={py - 2}
        width={TILE + 4}
        height={TILE + 4}
        rx={6}
        fill="none"
        stroke="#b45309"
        strokeWidth={2.0}
        opacity={0.95}
      />
      <rect
        x={px - 2 - grow / 2}
        y={py - 2 - grow / 2}
        width={TILE + 4 + grow}
        height={TILE + 4 + grow}
        rx={10}
        fill="none"
        stroke="#d97706"
        strokeWidth={1.6}
        opacity={opacity}
      />
    </g>
  );
}

/**
 * XY-dimension-ordered path between two tile centers, hopping one tile at a
 * time. This is the canonical NoC route for Tenstorrent meshes.
 */
function xyHops(from: [number, number], to: [number, number]): Array<[number, number]> {
  const [fx, fy] = from;
  const [tx, ty] = to;
  const pts: Array<[number, number]> = [[fx, fy]];
  let x = fx;
  let y = fy;
  while (x !== tx) {
    x += x < tx ? 1 : -1;
    pts.push([x, y]);
  }
  while (y !== ty) {
    y += y < ty ? 1 : -1;
    pts.push([x, y]);
  }
  return pts;
}

function PacketAnim({ packet }: { packet: Packet }) {
  // Validate inputs defensively — Packet.from/to should be [number, number]
  // tuples but JSON/transpile can occasionally hand us something else.
  if (!Array.isArray(packet.from) || !Array.isArray(packet.to) || packet.from.length < 2 || packet.to.length < 2) {
    return null;
  }
  const hops = xyHops([packet.from[0], packet.from[1]], [packet.to[0], packet.to[1]]);
  if (hops.length < 2) return null; // from === to, nothing to animate

  const segmentsCount = hops.length - 1;
  const totalDurationMs = Math.max(900, segmentsCount * 240);
  const color =
    packet.color ?? (packet.via === "noc1" ? NOC_COLORS.noc1 : packet.via === "pcie" ? "#ec4899" : NOC_COLORS.noc0);

  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - t0) / totalDurationMs;
      // Loop the packet animation while the step is on screen.
      setT(elapsed % 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [totalDurationMs]);

  // Position along the polyline of tile centers.
  const r = TILE / 2;
  const at = t * segmentsCount;
  const i = Math.max(0, Math.min(segmentsCount - 1, Math.floor(at)));
  const frac = at - i;
  const a = hops[i];
  const b = hops[i + 1];
  if (!a || !b) return null;
  const [ax, ay] = a;
  const [bx, by] = b;
  const cx = (ax + (bx - ax) * frac) * TILE + r;
  const cy = (ay + (by - ay) * frac) * TILE + r;

  // Draw the full path lightly so the user can see where the packet is heading.
  const pathStr = hops
    .map((pt, idx) => {
      if (!pt) return "";
      return `${idx === 0 ? "M" : "L"} ${pt[0] * TILE + r} ${pt[1] * TILE + r}`;
    })
    .filter(Boolean)
    .join(" ");

  return (
    <g>
      <path d={pathStr} fill="none" stroke={color} strokeWidth={1.6} opacity={0.35} strokeDasharray="3 4" />
      {/* trailing glow */}
      <circle cx={cx} cy={cy} r={9} fill={color} opacity={0.18} />
      <circle cx={cx} cy={cy} r={5.5} fill={color} opacity={0.35} />
      <circle cx={cx} cy={cy} r={3} fill={color} opacity={0.95} />
      {packet.label && (
        <g>
          <rect
            x={cx + 6}
            y={cy - 7}
            width={packet.label.length * 1.6 + 3}
            height={4}
            rx={1}
            fill="#ffffff"
            stroke={color}
            strokeWidth={0.25}
            opacity={0.95}
          />
          <text
            x={cx + 7.5}
            y={cy - 3.6}
            fontSize={2.2}
            fontWeight={700}
            fill={color}
            style={{ fontFamily: "JetBrains Mono, ui-monospace" }}
          >
            {packet.label}
          </text>
        </g>
      )}
    </g>
  );
}
