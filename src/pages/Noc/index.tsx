import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Play, Pause, RotateCcw, ChevronRight, Cpu, Database, Network, ArrowRight, HelpCircle } from "lucide-react";
import { chip, fabric, getTileKindAt, type TileKind } from "@/data";
import { Panel, Pill, Stat, SectionTitle, SrcRef } from "@/components/ui";

/* ============================================================
 * Page: NOC + Memory hierarchy
 * ============================================================ */

const TILE_FILL: Record<TileKind, string> = {
  tensix: "#14b8a6",
  ethernet: "#a855f7",
  dram: "#fbbf24",
  pcie: "#f472b6",
  empty: "#27272a",
};
const TILE_STROKE: Record<TileKind, string> = {
  tensix: "#5eead4",
  ethernet: "#c084fc",
  dram: "#fcd34d",
  pcie: "#f9a8d4",
  empty: "#3f3f46",
};

/* ---------- Helpers ---------- */

type Coord = [number, number];

/** XY-dimension-ordered path (Manhattan, X then Y). */
function xyPath(src: Coord, dst: Coord): Coord[] {
  const [sx, sy] = src;
  const [dx, dy] = dst;
  const pts: Coord[] = [[sx, sy]];
  let x = sx;
  let y = sy;
  while (x !== dx) {
    x += x < dx ? 1 : -1;
    pts.push([x, y]);
  }
  while (y !== dy) {
    y += y < dy ? 1 : -1;
    pts.push([x, y]);
  }
  return pts;
}

/* ---------- Section A: Packet lifecycle animation ---------- */

type Phase = "idle" | "forward" | "atDest" | "ack" | "done";

function PacketLifecycle() {
  const [w, h] = chip.tile_grid.shape_xy;
  const cell = 18;
  const gap = 2;

  // Default: T-tile (3,4) -> nearest DRAM (0,4)
  const [src, setSrc] = useState<Coord>([3, 4]);
  const [dst, setDst] = useState<Coord>([0, 4]);
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState(0);

  const forwardPath = useMemo(() => xyPath(src, dst), [src, dst]);
  const ackPath = useMemo(() => [...forwardPath].reverse(), [forwardPath]);

  const baseHopMs = 320;
  const hopMs = baseHopMs / speed;
  const dwellMs = 400 / speed;

  // animation loop
  useEffect(() => {
    if (phase === "idle" || phase === "done") return;
    if (phase === "forward") {
      if (step >= forwardPath.length - 1) {
        const t = setTimeout(() => {
          setPhase("atDest");
          setStep(0);
        }, dwellMs);
        return () => clearTimeout(t);
      }
      const t = setTimeout(() => setStep((s) => s + 1), hopMs);
      return () => clearTimeout(t);
    }
    if (phase === "atDest") {
      const t = setTimeout(() => {
        setPhase("ack");
        setStep(0);
      }, dwellMs);
      return () => clearTimeout(t);
    }
    if (phase === "ack") {
      if (step >= ackPath.length - 1) {
        const t = setTimeout(() => setPhase("done"), dwellMs);
        return () => clearTimeout(t);
      }
      const t = setTimeout(() => setStep((s) => s + 1), hopMs);
      return () => clearTimeout(t);
    }
  }, [phase, step, forwardPath.length, ackPath.length, hopMs, dwellMs]);

  function play() {
    setStep(0);
    setPhase("forward");
  }
  function reset() {
    setPhase("idle");
    setStep(0);
  }

  function applyPreset(preset: "dram" | "l1") {
    reset();
    if (preset === "dram") {
      setSrc([3, 4]);
      setDst([0, 4]);
    } else {
      setSrc([3, 4]);
      setDst([14, 9]);
    }
  }

  // Which router to highlight right now
  const activeRouter: Coord | null = useMemo(() => {
    if (phase === "forward") return forwardPath[step] ?? null;
    if (phase === "ack") return ackPath[step] ?? null;
    if (phase === "atDest") return forwardPath[forwardPath.length - 1] ?? null;
    return null;
  }, [phase, step, forwardPath, ackPath]);

  const dotPos: Coord | null = activeRouter;

  // SVG geometry helpers
  const px = (x: number) => x * (cell + gap) + cell / 2 + 6;
  const py = (y: number) => y * (cell + gap) + cell / 2 + 6;
  const svgW = w * cell + (w - 1) * gap + 12;
  const svgH = h * cell + (h - 1) * gap + 12;

  // Pick handler: when phase is idle, clicking sets src/dst
  // First click = src, second click = dst.
  const [pickMode, setPickMode] = useState<"src" | "dst">("src");
  function handleTileClick(x: number, y: number) {
    if (phase !== "idle" && phase !== "done") return;
    if (pickMode === "src") {
      setSrc([x, y]);
      setPickMode("dst");
    } else {
      setDst([x, y]);
      setPickMode("src");
    }
    setPhase("idle");
    setStep(0);
  }

  const srcKind = getTileKindAt(src[0], src[1]);
  const dstKind = getTileKindAt(dst[0], dst[1]);

  // Build line segments for the forward path (drawn behind)
  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-6">
      <div>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className="text-[11px] mono uppercase tracking-wider text-zinc-500">
            Click to set {pickMode === "src" ? "source" : "destination"}
          </span>
          <span className="w-1 h-1 rounded-full bg-zinc-200" />
          <span className="text-[11px] mono text-zinc-600">
            src ({src[0]},{src[1]}) <span className="text-zinc-600">·</span> {srcKind}
          </span>
          <ArrowRight size={11} className="text-zinc-600" />
          <span className="text-[11px] mono text-zinc-600">
            dst ({dst[0]},{dst[1]}) <span className="text-zinc-600">·</span> {dstKind}
          </span>
        </div>

        <div className="rounded-lg ring-1 ring-zinc-200 bg-white/60 p-3">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full">
            {/* tiles */}
            <g>
              {Array.from({ length: h }).map((_, y) =>
                Array.from({ length: w }).map((_, x) => {
                  const kind = getTileKindAt(x, y);
                  const isSrc = x === src[0] && y === src[1];
                  const isDst = x === dst[0] && y === dst[1];
                  const isActive = activeRouter && activeRouter[0] === x && activeRouter[1] === y;
                  return (
                    <g key={`${x}-${y}`} onClick={() => handleTileClick(x, y)} style={{ cursor: "pointer" }}>
                      <rect
                        x={x * (cell + gap) + 6}
                        y={y * (cell + gap) + 6}
                        width={cell}
                        height={cell}
                        rx={2}
                        fill={TILE_FILL[kind]}
                        fillOpacity={kind === "empty" ? 0.35 : 0.55}
                        stroke={isSrc || isDst ? "#fde68a" : TILE_STROKE[kind]}
                        strokeOpacity={isSrc || isDst ? 1 : 0.4}
                        strokeWidth={isSrc || isDst ? 1.5 : 0.5}
                      />
                      {isActive && (
                        <motion.rect
                          initial={{ opacity: 0 }}
                          animate={{ opacity: [0.2, 0.9, 0.2] }}
                          transition={{ duration: 0.6, repeat: Infinity }}
                          x={x * (cell + gap) + 6}
                          y={y * (cell + gap) + 6}
                          width={cell}
                          height={cell}
                          rx={2}
                          fill="none"
                          stroke="#fbbf24"
                          strokeWidth={1.5}
                        />
                      )}
                    </g>
                  );
                })
              )}
            </g>

            {/* path line */}
            <polyline
              points={forwardPath.map(([x, y]) => `${px(x)},${py(y)}`).join(" ")}
              stroke="#fbbf24"
              strokeOpacity={0.35}
              strokeWidth={1.5}
              fill="none"
              className="flow-dash"
            />

            {/* moving dot */}
            <AnimatePresence>
              {dotPos && (phase === "forward" || phase === "ack") && (
                <motion.circle
                  key={`${phase}-${step}`}
                  cx={px(dotPos[0])}
                  cy={py(dotPos[1])}
                  r={4.5}
                  fill={phase === "forward" ? "#fde68a" : "#5eead4"}
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: [0.85, 1.15, 0.85] }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6, repeat: Infinity }}
                />
              )}
            </AnimatePresence>

            {/* WRITE ACK label */}
            <AnimatePresence>
              {phase === "ack" && dotPos && (
                <motion.text
                  key="ack-label"
                  x={px(dotPos[0])}
                  y={py(dotPos[1]) - 8}
                  textAnchor="middle"
                  fontSize={7}
                  fill="#5eead4"
                  className="mono"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  WRITE ACK
                </motion.text>
              )}
              {phase === "atDest" && dotPos && (
                <motion.text
                  key="arrival"
                  x={px(dotPos[0])}
                  y={py(dotPos[1]) - 8}
                  textAnchor="middle"
                  fontSize={7}
                  fill="#fde68a"
                  className="mono"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  WRITE
                </motion.text>
              )}
            </AnimatePresence>
          </svg>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 items-center">
          <button
            onClick={phase === "idle" || phase === "done" ? play : reset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 text-white font-semibold text-sm hover:bg-amber-500 transition"
          >
            {phase === "idle" || phase === "done" ? <Play size={14} /> : <Pause size={14} />}
            {phase === "idle" || phase === "done" ? "Play" : "Stop"}
          </button>
          <button
            onClick={reset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-300 text-zinc-700 text-sm hover:border-zinc-500 transition"
          >
            <RotateCcw size={13} /> Reset
          </button>
          <div className="ml-2 flex items-center gap-1 text-[11px] mono text-zinc-500">
            <span>Speed</span>
            {([1, 2, 4] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                className={`px-2 py-0.5 rounded ring-1 transition ${
                  speed === s
                    ? "bg-amber-500/15 ring-amber-500 text-amber-700"
                    : "ring-zinc-200 text-zinc-600 hover:text-zinc-800"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
          <div className="ml-auto flex gap-1.5">
            <button
              onClick={() => applyPreset("dram")}
              className="px-2.5 py-1 rounded-md text-[11px] mono ring-1 ring-zinc-200 text-zinc-700 hover:ring-amber-500 hover:text-amber-700 transition"
            >
              T-tile → DRAM read
            </button>
            <button
              onClick={() => applyPreset("l1")}
              className="px-2.5 py-1 rounded-md text-[11px] mono ring-1 ring-zinc-200 text-zinc-700 hover:ring-teal-500/40 hover:text-teal-700 transition"
            >
              T-tile → T-tile L1 write
            </button>
          </div>
        </div>
      </div>

      {/* Side rail */}
      <div className="space-y-3">
        <div className="rounded-lg ring-1 ring-zinc-200 bg-white/60 p-4">
          <div className="text-[10px] mono uppercase tracking-wider text-zinc-500 mb-2">Lifecycle</div>
          <ol className="space-y-2 text-xs text-zinc-700">
            {[
              { id: "forward", label: "Producer writes targ/ret addr, ctrl. NIU forwards X-then-Y." },
              { id: "atDest", label: "Destination tile handles read/write/atomic." },
              { id: "ack", label: "Non-posted: WRITE_ACK returns; rd_resp_received bumps." },
              { id: "done", label: "niu_mst_* counters reflect outstanding state." },
            ].map((s) => {
              const active =
                (s.id === "forward" && phase === "forward") ||
                (s.id === "atDest" && phase === "atDest") ||
                (s.id === "ack" && phase === "ack") ||
                (s.id === "done" && phase === "done");
              return (
                <li
                  key={s.id}
                  className={`flex gap-2 transition ${active ? "text-amber-700" : "text-zinc-600"}`}
                >
                  <ChevronRight size={12} className={`mt-0.5 shrink-0 ${active ? "text-amber-700" : "text-zinc-600"}`} />
                  <span>{s.label}</span>
                </li>
              );
            })}
          </ol>
          <div className="mt-3 pt-3 border-t border-zinc-200 text-[10px] mono text-zinc-500">
            ttsim performs each packet as a synchronous memcpy; hop latency is not modeled. <SrcRef path="src/tile.cpp:767-1060" />
          </div>
        </div>

        <div className="rounded-lg ring-1 ring-zinc-200 bg-white/60 p-4">
          <div className="text-[10px] mono uppercase tracking-wider text-zinc-500 mb-2">Path</div>
          <div className="text-xs text-zinc-700">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Hops</span>
              <code className="mono text-amber-700">{forwardPath.length - 1}</code>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Routing</span>
              <code className="mono text-amber-700">XY · X then Y</code>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Link width</span>
              <code className="mono text-amber-700">{fabric.noc.link_width_bits}b</code>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Max packet</span>
              <code className="mono text-amber-700">{fabric.noc.max_packet_bytes / 1024} KB</code>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Section B: NOC anatomy ---------- */

type PillTone = "zinc" | "amber" | "teal" | "violet" | "rose" | "sky";
const CMD_FIELDS: { name: string; tone: PillTone; desc: string; bh?: boolean }[] = [
  { name: "targ_addr_lo", tone: "amber", desc: "Bits [31:0] of the destination physical address inside the target tile." },
  { name: "targ_addr_mid", tone: "amber", desc: "Bits [63:32] of the destination address. Together with _lo this is a full 64-bit pointer." },
  { name: "targ_addr_hi", tone: "rose", bh: true, desc: "BH-only register. Low 12 bits hold the destination NOC coord (x | y<<6); higher bits carry the multicast end-coord. On WH the coord was packed into the high 28 bits of targ_addr (tile.cpp:874-890)." },
  { name: "ret_addr_lo", tone: "teal", desc: "Bits [31:0] of the return/response address (where read data or WRITE_ACK lands)." },
  { name: "ret_addr_mid", tone: "teal", desc: "Bits [63:32] of the return address." },
  { name: "ret_addr_hi", tone: "sky", bh: true, desc: "BH-only. Low 12 bits = source/local NOC coord; higher bits = multicast start coord." },
  { name: "ctrl", tone: "violet", desc: "Bit 0 atomic · bit 1 write(else read) · bit 2 byte-enable wr · bit 3 inline wr · bit 4 nonposted · bit 5 multicast · bit 6 VC_LINKED · bit 7 VC_STATIC · bit 8 path-reserve · bit 9 mem_rd_drop_ack · [15:13] STATIC_VC · 17 BRCST_SRC_INCLUDE." },
  { name: "at_len_be", tone: "amber", desc: "Payload byte length for reads/writes. For atomics this encodes the opcode, e.g. 0x107C = NOC_AT_WRAP(31) | NOC_AT_INS_INCR_GET." },
  { name: "at_data", tone: "amber", desc: "Atomic increment value or inline-write payload." },
  { name: "packet_tag", tone: "zinc", desc: "Encodes transaction id in bits [13:10]. Only that field is honored in ttsim; other bits raise UnimplementedFunctionality on write (tile.cpp:1117)." },
];

function NocAnatomy() {
  const [activeIdx, setActiveIdx] = useState(0);
  const active = CMD_FIELDS[activeIdx];

  const toneClasses: Record<string, string> = {
    amber: "bg-amber-100 ring-amber-500 text-amber-800 hover:bg-amber-500/20",
    teal: "bg-teal-100 ring-teal-500/40 text-teal-800 hover:bg-teal-500/20",
    violet: "bg-violet-100 ring-violet-400 text-violet-800 hover:bg-violet-100",
    rose: "bg-rose-500/10 ring-rose-500/40 text-rose-200 hover:bg-rose-500/20",
    sky: "bg-sky-500/10 ring-sky-500/40 text-sky-200 hover:bg-sky-500/20",
    zinc: "bg-zinc-100/40 ring-zinc-300 text-zinc-800 hover:bg-zinc-100/70",
  };

  return (
    <div>
      <div className="flex items-center gap-3 mb-3 text-[11px] mono text-zinc-500">
        <span>
          1 NIU × <code className="text-amber-700">{fabric.noc.cmd_bufs_per_tile_per_noc}</code> command buffers per NOC × <code className="text-amber-700">{fabric.noc.instances}</code> NOCs
        </span>
        <span className="ml-auto">
          <SrcRef path="src/sim.h:528-565" />
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
        {CMD_FIELDS.map((f, i) => (
          <button
            key={f.name}
            onClick={() => setActiveIdx(i)}
            className={`relative rounded-md ring-1 p-2.5 text-left transition ${
              toneClasses[f.tone]
            } ${activeIdx === i ? "ring-2 ring-offset-1 ring-offset-zinc-950" : ""}`}
          >
            <div className="mono text-[10px] tracking-wide">{f.name}</div>
            {f.bh && (
              <span className="absolute top-1 right-1 text-[8px] mono uppercase tracking-wider text-amber-700/90">BH</span>
            )}
          </button>
        ))}
      </div>

      <motion.div
        key={activeIdx}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-3 rounded-lg ring-1 ring-zinc-200 bg-white/60 p-4"
      >
        <div className="flex items-center gap-2 mb-1">
          <code className="mono text-sm text-zinc-900">{active.name}</code>
          {active.bh && <Pill tone="rose">BH delta vs WH</Pill>}
          <Pill tone={active.tone}>field</Pill>
        </div>
        <p className="text-sm text-zinc-700 leading-relaxed">{active.desc}</p>
      </motion.div>

      <div className="mt-3 text-[11px] text-zinc-500">
        Address translation summary: BH widens NOC physical addressing &mdash; full 64-bit targ/ret addresses formed from <code className="mono text-zinc-700">_lo|_mid</code>, with the NOC coord living in dedicated <code className="mono text-zinc-700">_hi</code> registers. On WH the coord was packed into the high 28 bits of <code className="mono text-zinc-700">targ_addr</code>. <SrcRef path="src/tile.cpp:874-890" />
      </div>
    </div>
  );
}

/* ---------- Section C: Memory hierarchy ladder ---------- */

function MemoryHierarchy() {
  const levels = fabric.memory_hierarchy_levels;
  // Widening box widths
  const widths = ["55%", "67%", "78%", "87%", "95%", "100%"];
  const tones = ["teal", "amber", "violet", "sky", "rose", "amber"] as const;
  const [hovered, setHovered] = useState<number | null>(null);

  return (
    <div className="space-y-2">
      {levels.map((lvl, i) => {
        const tone = tones[i % tones.length];
        const isHover = hovered === i;
        return (
          <div
            key={lvl.level}
            className="relative flex items-center"
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <motion.div
              initial={{ opacity: 0, scaleX: 0.8 }}
              whileInView={{ opacity: 1, scaleX: 1 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.06, duration: 0.35 }}
              style={{ width: widths[i] ?? "100%", originX: 0 }}
              className={`relative rounded-md ring-1 transition px-4 py-3 mx-auto ${
                tone === "teal"
                  ? "bg-teal-100 ring-teal-500/30"
                  : tone === "amber"
                  ? "bg-amber-100 ring-amber-400"
                  : tone === "violet"
                  ? "bg-violet-100 ring-violet-300"
                  : tone === "sky"
                  ? "bg-sky-500/10 ring-sky-500/30"
                  : "bg-rose-500/10 ring-rose-500/30"
              } ${isHover ? "ring-2" : ""}`}
            >
              <div className="flex items-baseline justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-900 truncate">{lvl.level}</div>
                  <div className="text-[11px] mono text-zinc-500 mt-0.5 truncate">{lvl.scope}</div>
                </div>
                <code className="mono text-xs text-amber-700 shrink-0">{lvl.size_per}</code>
              </div>
              {isHover && (lvl as { notes?: string }).notes && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="text-[11px] text-zinc-600 mt-2 leading-relaxed overflow-hidden"
                >
                  {(lvl as { notes?: string }).notes}
                </motion.div>
              )}
            </motion.div>
            <span className="absolute -left-2 top-1/2 -translate-y-1/2 mono text-[10px] text-zinc-600">L{i}</span>
          </div>
        );
      })}
      <div className="text-[10px] mono text-zinc-600 text-center pt-2">
        boxes widen with size; each layer is larger and slower than the one above
      </div>
    </div>
  );
}

/* ---------- Section D: DRAM + Ethernet ---------- */

function DramPanel() {
  const phys = (fabric.dram as { physical_coords?: Record<string, string[]> }).physical_coords;
  const channelEntries = Object.entries(phys ?? {});
  return (
    <Panel
      eyebrow="dram"
      title={`${fabric.dram.channels} channels · ${fabric.dram.total_gb} GB`}
      right={<SrcRef path="src/tile.cpp:185-216" />}
    >
      <div className="grid grid-cols-4 md:grid-cols-8 gap-2">
        {channelEntries.map(([key, coords], i) => (
          <motion.div
            key={key}
            initial={{ opacity: 0, y: 4 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.04 }}
            className="rounded-md ring-1 ring-amber-400 bg-amber-500/5 px-2 py-2 flex flex-col items-center gap-1"
          >
            <Database size={14} className="text-amber-700" />
            <div className="text-[10px] mono uppercase tracking-wider text-amber-700">ch {i}</div>
            <code className="mono text-[10px] text-zinc-700">{fabric.dram.channel_size_gb} GB</code>
            <div className="text-[9px] mono text-zinc-500 flex flex-col items-center gap-0.5 mt-1">
              {coords.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
          </motion.div>
        ))}
      </div>
      <div className="mt-3 text-[11px] text-zinc-500 leading-relaxed">
        Each channel exposes <code className="mono text-amber-700">3</code> NOC coordinates &mdash; aliased to one backing 4&nbsp;GB <code className="mono text-zinc-700">mmap</code>. BH alignment: src and dst must agree on the low 6 bits (64&nbsp;B NOC cacheline) vs WH's 32&nbsp;B alignment. <SrcRef path="src/tile.cpp:1042-1047" />
      </div>
    </Panel>
  );
}

function EthernetPanel() {
  const eth = fabric.ethernet as {
    tx_rx_queues_per_tile?: number;
    tx_header_table_entries?: number;
    key_state_fields?: string[];
    mac_routing_summary?: string;
  };
  return (
    <Panel
      eyebrow="ethernet"
      title={`${chip.tile_counts.ethernet} E-tiles · ${eth.tx_rx_queues_per_tile} TX/RX queues`}
      right={<SrcRef path="src/tile.cpp:1374-1543" />}
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md ring-1 ring-violet-300 bg-violet-500/5 p-3">
            <div className="text-[10px] mono uppercase text-violet-700 tracking-wider mb-1">TX queues</div>
            <div className="text-2xl font-bold text-violet-800">{eth.tx_rx_queues_per_tile ?? 3}</div>
            <div className="text-[10px] mono text-zinc-500 mt-1">vs 2 on WH</div>
          </div>
          <div className="rounded-md ring-1 ring-violet-300 bg-violet-500/5 p-3">
            <div className="text-[10px] mono uppercase text-violet-700 tracking-wider mb-1">RX queues</div>
            <div className="text-2xl font-bold text-violet-800">{eth.tx_rx_queues_per_tile ?? 3}</div>
            <div className="text-[10px] mono text-zinc-500 mt-1">+ MAC routing regs</div>
          </div>
        </div>

        <div className="rounded-md ring-1 ring-zinc-200 p-3 bg-white/40">
          <div className="text-[10px] mono uppercase tracking-wider text-zinc-500 mb-2">10-entry TX header table</div>
          <div className="grid grid-cols-10 gap-1">
            {Array.from({ length: eth.tx_header_table_entries ?? 10 }).map((_, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 4 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.03 }}
                className={`h-6 rounded-sm flex items-center justify-center text-[9px] mono ${
                  i === 0
                    ? "bg-violet-500/30 text-violet-100 ring-1 ring-violet-500/50"
                    : i === 1
                    ? "bg-violet-100 text-violet-800 ring-1 ring-violet-400"
                    : "bg-zinc-100 text-zinc-600 ring-1 ring-zinc-200"
                }`}
                title={i === 0 ? "Broadcast 0xFFFF_FFFFFFFF" : i === 1 ? "Multicast" : `slot ${i}`}
              >
                {i === 0 ? "BC" : i === 1 ? "MC" : i}
              </motion.div>
            ))}
          </div>
        </div>

        <div className="rounded-md ring-1 ring-rose-500/30 bg-rose-500/5 p-3">
          <div className="flex items-center gap-2 mb-1">
            <Pill tone="rose">unimplemented</Pill>
            <span className="text-[10px] mono text-rose-700/80 uppercase tracking-wider">packet-tx</span>
          </div>
          <div className="text-[11px] text-zinc-600 leading-relaxed">
            Writing <code className="mono text-rose-700">cmd=2</code> (start transfer) or <code className="mono text-rose-700">cmd=4</code> (remote reg) into <code className="mono text-zinc-700">eth_txq_cmd</code> fires <code className="mono text-rose-700">TTSIM_ERROR(UnimplementedFunctionality)</code>. Register state is shadowed so bring-up firmware runs, but inter-chip Ethernet traffic isn't delivered between two ttsim instances. <SrcRef path="src/tile.cpp:1417,1425" />
          </div>
        </div>
      </div>
    </Panel>
  );
}

/* ---------- Section E: Open questions ---------- */

function OpenQuestions() {
  return (
    <div className="space-y-2">
      {fabric.open_questions.map((q, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, x: -4 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.04 }}
          className="flex gap-3 rounded-lg ring-1 ring-zinc-200 bg-white/40 p-3"
        >
          <HelpCircle size={14} className="text-amber-700 mt-0.5 shrink-0" />
          <span className="text-[12px] text-zinc-700 leading-relaxed">{q}</span>
        </motion.div>
      ))}
    </div>
  );
}

/* ============================================================
 * The page
 * ============================================================ */

export default function NocPage() {
  return (
    <div className="max-w-[1400px] mx-auto px-6 py-12 space-y-14">
      {/* Hero */}
      <section>
        <SectionTitle
          eyebrow="04 · noc"
          title="Two networks-on-chip"
          blurb={
            <>
              Blackhole runs <code className="mono text-amber-700">{fabric.noc.instances}</code> parallel NOCs at{" "}
              <code className="mono text-amber-700">{fabric.noc.link_width_bits}-bit</code> link width, supporting up to{" "}
              <code className="mono text-amber-700">{fabric.noc.max_packet_bytes / 1024} KB</code> packets and{" "}
              <code className="mono text-amber-700">{fabric.noc.cmd_bufs_per_tile_per_noc}</code> command buffers per NIU.
              In ttsim, NOC traffic is dispatched X-then-Y as a synchronous memcpy &mdash; latency isn't simulated, but the
              register state is reconstructed faithfully. <SrcRef path="src/config.h:71-80" />
            </>
          }
        />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-2">
          <Stat value={fabric.noc.instances} label="NOC instances" tone="amber" />
          <Stat value={`${fabric.noc.link_width_bits}b`} label="Link width" tone="teal" />
          <Stat value={`${fabric.noc.max_packet_bytes / 1024} KB`} label="Max packet" tone="violet" />
          <Stat value={fabric.noc.cmd_bufs_per_tile_per_noc} label="Cmd buffers / NIU" tone="amber" />
        </div>
      </section>

      {/* Section A: Packet lifecycle */}
      <section>
        <SectionTitle
          eyebrow="a · packet"
          title="A packet's life, hop by hop"
          blurb="Pick a source and destination tile (or use a preset). NOC routes XY-dimension-ordered: X first, then Y. On non-posted transactions a WRITE_ACK returns along the same path."
        />
        <Panel
          right={
            <div className="flex items-center gap-2">
              <Network size={12} className="text-amber-700" /> noc cmd lifecycle
            </div>
          }
        >
          <PacketLifecycle />
        </Panel>
      </section>

      {/* Section B: NOC anatomy */}
      <section>
        <SectionTitle
          eyebrow="b · niu"
          title="Inside one NOC command buffer"
          blurb="Each NIU has 4 command buffers per NOC. A producer fills the targ/ret addresses and ctrl word, then writes 1 to NOC_CMD_CTRL[buf] to dispatch. BH introduces dedicated _hi registers; on WH the coord was packed into the high bits of the address."
        />
        <Panel>
          <NocAnatomy />
        </Panel>
      </section>

      {/* Section C: Memory hierarchy */}
      <section>
        <SectionTitle
          eyebrow="c · memory"
          title="Six layers of memory"
          blurb="From per-core scratchpad up to host DRAM via PCIe. Each layer is larger and slower than the one above; the NOC is the connective tissue between them."
        />
        <Panel
          right={
            <span className="flex items-center gap-1">
              <Cpu size={12} /> hover a layer
            </span>
          }
        >
          <MemoryHierarchy />
        </Panel>
      </section>

      {/* Section D: DRAM + Ethernet */}
      <section>
        <SectionTitle eyebrow="d · off-tile" title="DRAM channels & Ethernet queues" />
        <div className="grid lg:grid-cols-2 gap-5">
          <DramPanel />
          <EthernetPanel />
        </div>
      </section>

      {/* Section E: Open questions */}
      <section>
        <SectionTitle
          eyebrow="e · open"
          title="What ttsim doesn't yet model"
          blurb="The simulator is functional-only: routing, latency, and a number of register fields are shadowed without behavior. These are the explicit known-unknowns surfaced by the source."
        />
        <OpenQuestions />
      </section>
    </div>
  );
}
