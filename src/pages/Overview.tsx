import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Cpu, Grid3x3, Layers, Network, ListTree } from "lucide-react";
import { chip, tensix, riscv, fabric, isa, getTileKindAt } from "@/data";
import { Panel, Pill, Stat, SectionTitle } from "@/components/ui";

const TILE_COLOR: Record<string, string> = {
  tensix: "fill-teal-600/85",
  ethernet: "fill-violet-600/85",
  dram: "fill-orange-600/85",
  pcie: "fill-pink-600/85",
  empty: "fill-stone-200/80",
};

function MiniFloorPlan() {
  const [w, h] = chip.tile_grid.shape_xy;
  const cell = 22;
  const gap = 2;
  return (
    <svg
      viewBox={`0 0 ${w * cell + (w - 1) * gap + 8} ${h * cell + (h - 1) * gap + 8}`}
      className="w-full"
    >
      <g transform="translate(4,4)">
        {Array.from({ length: h }).map((_, y) =>
          Array.from({ length: w }).map((_, x) => {
            const kind = getTileKindAt(x, y);
            return (
              <motion.rect
                key={`${x}-${y}`}
                x={x * (cell + gap)}
                y={y * (cell + gap)}
                width={cell}
                height={cell}
                rx={3}
                className={TILE_COLOR[kind]}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.35, delay: (x + y) * 0.012 }}
              />
            );
          })
        )}
      </g>
    </svg>
  );
}

const SECTIONS = [
  {
    to: "/chip",
    icon: Grid3x3,
    eyebrow: "01",
    title: "The chip",
    blurb:
      "A 17×12 grid of tiles. Compute lives in 140 Tensix tiles. 14 Ethernet tiles handle off-chip traffic. 8 DRAM channels deliver 32 GB. A single PCIe tile talks to the host.",
    tone: "amber" as const,
  },
  {
    to: "/tensix",
    icon: Cpu,
    eyebrow: "02",
    title: "The Tensix engine",
    blurb:
      "Three deeply pipelined instruction queues feed a matrix FPU and a 32-lane vector SFPU. Macro-op expansion and replay buffers keep throughput high while TRISCs sleep.",
    tone: "teal" as const,
  },
  {
    to: "/riscv",
    icon: Layers,
    eyebrow: "03",
    title: "Five RISC-V cores",
    blurb:
      "BRISC dispatches the kernel. TRISC0/1/2 drive UNPACK / MATH / PACK. NCRISC moves data over NOC. Two ERISCs per Ethernet tile move bytes across chips.",
    tone: "violet" as const,
  },
  {
    to: "/noc",
    icon: Network,
    eyebrow: "04",
    title: "Two NOCs + memory",
    blurb:
      "Two 64-bit-wide networks shuttle 16 KB packets across the grid. L1 SRAM, DRAM, and PCIe DMA stack into one address space — kernels reach any tile by coordinate.",
    tone: "amber" as const,
  },
];

export default function Overview() {
  return (
    <div>
      {/* Hero */}
      <section className="relative bg-circuit border-b border-zinc-100">
        <div className="max-w-[1400px] mx-auto px-6 pt-12 pb-16 md:pt-20 md:pb-24 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <div className="flex items-center gap-2 mb-5">
              <Pill tone="amber">Tenstorrent</Pill>
              <Pill tone="zinc">ttsim · TT_VERSION = 1</Pill>
              <Pill tone="zinc">{chip.chip}</Pill>
            </div>
            <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight leading-[1.05]">
              Inside a{" "}
              <span className="bg-clip-text text-transparent bg-gradient-to-br from-amber-500 via-orange-600 to-rose-500">
                Blackhole
              </span>{" "}
              chip
            </h1>
            <p className="mt-5 text-zinc-600 text-lg max-w-xl">
              An interactive tour of the Tenstorrent Blackhole architecture &mdash; every tile, every functional unit, every
              instruction &mdash; reconstructed live from the <code className="text-amber-700 mono">ttsim</code> simulator
              source.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/explore"
                className="group inline-flex items-center gap-2 px-4 py-2 rounded-md bg-amber-600 text-white font-semibold hover:bg-amber-500 transition"
              >
                Open the explorer
                <ArrowRight size={16} className="group-hover:translate-x-0.5 transition" />
              </Link>
              <Link
                to="/tensix"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-zinc-300 text-zinc-800 hover:border-zinc-500 transition"
              >
                Trace data through Tensix
              </Link>
            </div>
            <p className="mt-3 text-[12px] text-zinc-500 mono">
              one canvas · zoom from the whole chip down to a single SFPU lane
            </p>
          </div>

          <div className="relative">
            <div className="absolute inset-0 -m-6 rounded-3xl bg-gradient-to-br from-amber-500/10 via-transparent to-teal-500/10 blur-2xl" />
            <Panel className="relative" eyebrow="floor plan" title="140 + 14 + 8 + 1 tiles" right={<span className="mono">17 × 12 grid</span>}>
              <MiniFloorPlan />
              <div className="flex flex-wrap gap-3 mt-4 text-[11px] mono text-zinc-600">
                <LegendDot color="bg-teal-400" label="Tensix · 140" />
                <LegendDot color="bg-violet-400" label="Ethernet · 14" />
                <LegendDot color="bg-amber-500" label="DRAM · 8 ch" />
                <LegendDot color="bg-pink-400" label="PCIe · 1" />
              </div>
            </Panel>
          </div>
        </div>
      </section>

      {/* Stats strip */}
      <section className="border-b border-zinc-100 bg-white/60">
        <div className="max-w-[1400px] mx-auto px-6 py-8 grid grid-cols-2 md:grid-cols-5 gap-6">
          <Stat value={chip.tile_counts.tensix ?? 140} label="Tensix tiles" tone="teal" />
          <Stat value={`${fabric.dram.total_gb} GB`} label={`${fabric.dram.channels} DRAM channels`} tone="amber" />
          <Stat value={`${fabric.noc.instances}×${fabric.noc.link_width_bits}b`} label="NOC fabric" tone="violet" />
          <Stat value={isa.total_instructions} label={`Tensix instructions · ${isa.supported} supported`} tone="teal" />
          <Stat value={`${riscv.cores_per_t_tile.length * (chip.tile_counts.tensix ?? 140) + riscv.cores_per_e_tile.length * (chip.tile_counts.ethernet ?? 14)}`} label="RISC-V cores per die" tone="amber" />
        </div>
      </section>

      {/* Section cards */}
      <section className="max-w-[1400px] mx-auto px-6 py-14">
        <SectionTitle
          eyebrow="Four lenses"
          title="Pick a level of abstraction"
          blurb="Each section drills into the simulator source. Numbers and labels come directly from the C++ implementation, not from documentation that might drift."
        />
        <div className="grid md:grid-cols-2 gap-5">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            return (
              <Link
                key={s.to}
                to={s.to}
                className="group relative rounded-xl border border-zinc-200 bg-gradient-to-b from-white to-stone-50 p-6 hover:border-amber-500 transition"
              >
                <div className="flex items-start gap-4">
                  <div className={`shrink-0 w-10 h-10 rounded-md ring-1 flex items-center justify-center ${
                    s.tone === "amber"
                      ? "bg-amber-100 ring-amber-400 text-amber-700"
                      : s.tone === "teal"
                      ? "bg-teal-100 ring-teal-500/30 text-teal-700"
                      : "bg-violet-100 ring-violet-300 text-violet-700"
                  }`}>
                    <Icon size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] mono uppercase tracking-[0.22em] text-zinc-500">{s.eyebrow}</div>
                    <h3 className="text-lg font-semibold text-zinc-900 group-hover:text-amber-700 transition">{s.title}</h3>
                    <p className="mt-1.5 text-sm text-zinc-600">{s.blurb}</p>
                  </div>
                  <ArrowRight size={16} className="ml-auto mt-1 text-zinc-600 group-hover:text-amber-700 group-hover:translate-x-0.5 transition" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Tensix dataflow teaser */}
      <section className="bg-gradient-to-b from-zinc-950 to-stone-50/0 border-y border-zinc-100">
        <div className="max-w-[1400px] mx-auto px-6 py-14">
          <SectionTitle
            eyebrow="how a tile thinks"
            title="UNPACK → MATH → PACK"
            blurb="A Tensix engine pulls operands from L1 SRAM, runs them through a matrix FPU and a 32-lane vector SFPU, and packs results back to L1. Three TRISC cores keep the three pipes busy."
          />
          <Panel>
            <DataflowDiagram />
          </Panel>
        </div>
      </section>

      {/* Reference grid */}
      <section className="max-w-[1400px] mx-auto px-6 py-14">
        <SectionTitle eyebrow="quick reference" title="Numbers from the source" />
        <div className="grid md:grid-cols-3 gap-5">
          <Panel eyebrow="Tile counts" title="The grid">
            <ul className="text-sm space-y-1.5 text-zinc-700">
              <li className="flex justify-between"><span>Tensix tiles</span><code className="mono text-amber-700">{chip.tile_counts.tensix}</code></li>
              <li className="flex justify-between"><span>Ethernet tiles</span><code className="mono text-amber-700">{chip.tile_counts.ethernet}</code></li>
              <li className="flex justify-between"><span>DRAM channels</span><code className="mono text-amber-700">{chip.tile_counts.dram}</code></li>
              {chip.tile_counts.pcie != null && (
                <li className="flex justify-between"><span>PCIe tile</span><code className="mono text-amber-700">{chip.tile_counts.pcie}</code></li>
              )}
            </ul>
          </Panel>

          <Panel eyebrow="Memory" title="L1 + DRAM">
            <ul className="text-sm space-y-1.5 text-zinc-700">
              <li className="flex justify-between"><span>T-tile L1 SRAM</span><code className="mono text-amber-700">{fabric.sram.per_t_tile_kb} KB</code></li>
              <li className="flex justify-between"><span>E-tile SRAM</span><code className="mono text-amber-700">{fabric.sram.per_e_tile_kb} KB</code></li>
              <li className="flex justify-between"><span>DRAM total</span><code className="mono text-amber-700">{fabric.dram.total_gb} GB</code></li>
              <li className="flex justify-between"><span>DRAM channel</span><code className="mono text-amber-700">{fabric.dram.channel_size_gb} GB × {fabric.dram.channels}</code></li>
            </ul>
          </Panel>

          <Panel eyebrow="NOC" title="The fabric">
            <ul className="text-sm space-y-1.5 text-zinc-700">
              <li className="flex justify-between"><span>NOC instances</span><code className="mono text-amber-700">{fabric.noc.instances}</code></li>
              <li className="flex justify-between"><span>Link width</span><code className="mono text-amber-700">{fabric.noc.link_width_bits} bits</code></li>
              <li className="flex justify-between"><span>Max packet</span><code className="mono text-amber-700">{fabric.noc.max_packet_bytes / 1024} KB</code></li>
              <li className="flex justify-between"><span>Cmd buffers / NOC</span><code className="mono text-amber-700">{fabric.noc.cmd_bufs_per_tile_per_noc}</code></li>
              <li className="flex justify-between"><span>Txn IDs</span><code className="mono text-amber-700">{fabric.noc.transaction_ids}</code></li>
            </ul>
          </Panel>

          <Panel eyebrow="Tensix" title="Functional units">
            <ul className="text-sm space-y-1.5 text-zinc-700">
              <li className="flex justify-between"><span>Pipes</span><code className="mono text-amber-700">{tensix.pipes.length}</code></li>
              <li className="flex justify-between"><span>Instruction FIFO depth</span><code className="mono text-amber-700">{tensix.pipes[0]?.fifo_depth ?? 512}</code></li>
              <li className="flex justify-between"><span>SrcA / SrcB rows</span><code className="mono text-amber-700">{tensix.fpu.src_a.rows} × {tensix.fpu.src_a.cells_per_row}</code></li>
              <li className="flex justify-between"><span>Dst rows</span><code className="mono text-amber-700">{tensix.fpu.dst.rows} × {tensix.fpu.dst.cells_per_row}</code></li>
              <li className="flex justify-between"><span>SFPU LRegs / lanes</span><code className="mono text-amber-700">{tensix.sfpu.lregs.count} × {tensix.sfpu.lregs.lanes}</code></li>
            </ul>
          </Panel>

          <Panel eyebrow="RISC-V" title="Per T-tile">
            <ul className="text-sm space-y-1.5 text-zinc-700">
              {riscv.cores_per_t_tile.map((c) => (
                <li key={c.id} className="flex justify-between">
                  <span>{c.id}</span>
                  <code className="mono text-amber-700">{c.local_mem_kb} KB</code>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel eyebrow="ISA" title="Tensix instructions">
            <div className="text-sm space-y-1.5 text-zinc-700">
              <div className="flex justify-between">
                <span>Total</span><code className="mono text-amber-700">{isa.total_instructions}</code>
              </div>
              <div className="flex justify-between">
                <span>Supported in BH sim</span><code className="mono text-teal-700">{isa.supported}</code>
              </div>
              <div className="flex justify-between">
                <span>Unsupported / unimpl</span><code className="mono text-rose-700">{isa.unsupported}</code>
              </div>
              <div className="pt-2 mt-2 border-t border-zinc-200 flex flex-wrap gap-1.5">
                {Object.entries(isa.categories).map(([cat, list]) => (
                  <Pill key={cat} tone={cat === "SFPU" ? "violet" : cat === "FPU" ? "teal" : "zinc"}>
                    {cat} · {list.length}
                  </Pill>
                ))}
              </div>
              <div className="pt-3">
                <Link to="/isa" className="text-xs text-amber-700 hover:underline mono">Browse the ISA →</Link>
              </div>
            </div>
          </Panel>
        </div>
      </section>
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={`inline-block w-2.5 h-2.5 rounded-sm ${color}`} />
      <span>{label}</span>
    </div>
  );
}

function DataflowDiagram() {
  const stages = [
    { name: "L1 SRAM", desc: "1536 KB shared per T-tile", color: "amber" },
    { name: "UNPACK", desc: "TRISC0 fills SrcA/SrcB", color: "teal" },
    { name: "FPU + SFPU", desc: "TRISC1 drives matrix + vector math", color: "violet" },
    { name: "PACK", desc: "TRISC2 writes Dst back", color: "teal" },
    { name: "L1 SRAM", desc: "Result tile ready for NOC", color: "amber" },
  ];
  const tones: Record<string, string> = {
    amber: "bg-amber-100 ring-amber-400 text-amber-800",
    teal: "bg-teal-100 ring-teal-500/30 text-teal-800",
    violet: "bg-violet-100 ring-violet-300 text-violet-800",
  };

  return (
    <div className="relative">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 relative">
        {stages.map((s, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 6 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.08 }}
            className={`rounded-lg ring-1 ${tones[s.color]} px-3 py-3 text-center relative`}
          >
            <div className="text-[10px] mono uppercase tracking-wider opacity-60">stage {i}</div>
            <div className="text-sm font-semibold mt-0.5">{s.name}</div>
            <div className="text-[11px] opacity-70 mt-1">{s.desc}</div>
          </motion.div>
        ))}
      </div>
      <svg className="absolute inset-0 w-full h-full pointer-events-none hidden md:block" viewBox="0 0 100 100" preserveAspectRatio="none">
        {[20, 40, 60, 80].map((x) => (
          <line key={x} x1={x} y1={50} x2={x + 0.5} y2={50} stroke="currentColor" className="text-amber-700/60 flow-dash" strokeWidth={0.4} />
        ))}
      </svg>
    </div>
  );
}
