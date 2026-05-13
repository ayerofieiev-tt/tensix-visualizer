import { motion } from "framer-motion";
import { riscv, chip } from "@/data";
import { Panel, Pill, SectionTitle, Stat } from "@/components/ui";

const CORE_COLORS: Record<string, string> = {
  BRISC: "from-amber-400 to-orange-500",
  TRISC0: "from-teal-300 to-cyan-500",
  TRISC1: "from-violet-300 to-fuchsia-500",
  TRISC2: "from-rose-300 to-pink-500",
  NCRISC: "from-sky-300 to-indigo-500",
  ERISC0: "from-emerald-300 to-teal-500",
  ERISC1: "from-emerald-300 to-teal-500",
};

const CORE_BLURB: Record<string, string> = {
  BRISC: "Boots first. Loads kernels from L1, dispatches the program, and can bypass the Tensix MOP expander to push raw instructions for setup.",
  TRISC0: "Drives the Tensix UNPACK pipe — pulls tiles from L1 SRAM into SrcA / SrcB banks for the matrix engine.",
  TRISC1: "Drives the MATH pipe — issues FPU matrix ops and SFPU vector ops, accumulating into the Dst tile array.",
  TRISC2: "Drives the PACK pipe — writes Dst rows back to L1 in the requested data format.",
  NCRISC: "The dedicated NOC mover. Programs the NIU command buffers to push and pull data across the on-chip network.",
  ERISC0: "Primary Ethernet RISC-V. Drives the off-chip MAC, manages TX/RX queues, and runs base/dispatch firmware on Metal.",
  ERISC1: "Subordinate Ethernet RISC-V (BH adds a second per E-tile). Frees the primary core for control while the second handles bulk packet work.",
};

export default function RiscvPage() {
  const tCores = riscv.cores_per_t_tile;
  const eCores = riscv.cores_per_e_tile;
  const nT = chip.tile_counts.tensix ?? 140;
  const nE = chip.tile_counts.ethernet ?? 14;
  const total = tCores.length * nT + eCores.length * nE;

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-12">
      <SectionTitle
        eyebrow="03 · risc-v"
        title="Five baby RISC-Vs run every Tensix tile"
        blurb="Each T-tile pairs the Tensix engine with 5 small RV32 cores. Each E-tile adds 2 ERISCs. They divide the kernel into dispatch, three Tensix pipelines, and a NOC mover — and each owns a slice of L1 SRAM as private scratch."
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-10">
        <Stat value={tCores.length} label="cores / T-tile" tone="amber" />
        <Stat value={eCores.length} label="cores / E-tile" tone="teal" />
        <Stat value={total} label="RV32 cores total / die" tone="violet" />
        <Stat value={riscv.isa_extensions.base} label="ISA base" tone="amber" />
      </div>

      <div className="grid md:grid-cols-2 gap-5 mb-10">
        <Panel eyebrow="T-tile" title="Five cores, divided labor">
          <div className="space-y-3">
            {tCores.map((c, i) => (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                className="flex items-start gap-3 p-3 rounded-lg bg-stone-100 border border-zinc-200"
              >
                <div className={`shrink-0 w-12 h-12 rounded-md bg-gradient-to-br ${CORE_COLORS[c.id] ?? "from-zinc-500 to-zinc-700"} flex flex-col items-center justify-center text-zinc-950 font-bold text-[10px] leading-tight`}>
                  <span className="mono">RV32</span>
                  <span className="mono opacity-80">id={c.rv32_id}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-zinc-900">{c.id}</span>
                    <Pill tone="zinc">{c.local_mem_kb} KB local</Pill>
                    {c.tensix_pipe != null && <Pill tone="amber">pipe {c.tensix_pipe}</Pill>}
                  </div>
                  <p className="text-[13px] text-zinc-600 mt-1">{CORE_BLURB[c.id] ?? c.role}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </Panel>

        <Panel eyebrow="E-tile" title="Two Ethernet RISC-Vs">
          <div className="space-y-3">
            {eCores.map((c, i) => (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                className="flex items-start gap-3 p-3 rounded-lg bg-stone-100 border border-zinc-200"
              >
                <div className={`shrink-0 w-12 h-12 rounded-md bg-gradient-to-br ${CORE_COLORS[c.id] ?? "from-zinc-500 to-zinc-700"} flex flex-col items-center justify-center text-zinc-950 font-bold text-[10px] leading-tight`}>
                  <span className="mono">ERISC</span>
                  <span className="mono opacity-80">{i}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-zinc-900">{c.id}</span>
                    <Pill tone="zinc">{c.local_mem_kb} KB local</Pill>
                  </div>
                  <p className="text-[13px] text-zinc-600 mt-1">{CORE_BLURB[c.id] ?? c.role}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid md:grid-cols-3 gap-5">
        <Panel eyebrow="ISA" title="Instructions">
          <div className="text-sm text-zinc-700 space-y-1.5">
            <div className="flex justify-between"><span>Base</span><code className="mono text-amber-700">{riscv.isa_extensions.base}</code></div>
            <div className="flex justify-between"><span>FP</span><code className="mono text-amber-700">{riscv.isa_extensions.fp ? "f-regs present, decode stubbed" : "no"}</code></div>
            <div className="flex justify-between"><span>Compressed</span><code className="mono text-amber-700">{riscv.isa_extensions.compressed ? "yes" : "no"}</code></div>
            <div className="flex justify-between"><span>Custom Tensix</span><code className="mono text-amber-700">{riscv.isa_extensions.custom_tensix ? "yes" : "no"}</code></div>
          </div>
          {riscv.isa_extensions.details && (
            <p className="text-[12px] text-zinc-500 mt-3">{riscv.isa_extensions.details}</p>
          )}
        </Panel>

        <Panel eyebrow="Reset" title="Boot sequence">
          <ol className="text-[13px] text-zinc-700 space-y-1.5 list-decimal list-inside">
            {(riscv.reset_flow ?? []).slice(0, 6).map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </Panel>

        <Panel eyebrow="Open" title="Questions about the model">
          <ul className="text-[12px] text-zinc-600 space-y-1.5 list-disc list-inside">
            {(riscv.open_questions ?? []).slice(0, 5).map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
