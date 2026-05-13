import { motion } from "framer-motion";
import { tensix, riscv } from "@/data";
import { Panel, Pill, SectionTitle, SrcRef, Stat } from "@/components/ui";
import PipesSection from "./PipesSection";
import MopReplaySection from "./MopReplaySection";
import FpuSection from "./FpuSection";
import SfpuSection from "./SfpuSection";
import SyncSection from "./SyncSection";

export default function TensixPage() {
  // Pull a couple of stats for the hero strip.
  const tCores = riscv.cores_per_t_tile.filter((c) => c.id.startsWith("TRISC"));
  const fifoDepth = tensix.pipes[0]?.fifo_depth ?? 512;

  return (
    <div>
      {/* Hero */}
      <section className="relative bg-circuit border-b border-zinc-100">
        <div className="max-w-[1400px] mx-auto px-6 pt-12 pb-12 md:pt-16 md:pb-16">
          <SectionTitle
            eyebrow="02 · tensix"
            title={
              <span>
                Inside the{" "}
                <span className="bg-clip-text text-transparent bg-gradient-to-br from-teal-300 via-cyan-400 to-violet-500">
                  Tensix
                </span>{" "}
                engine
              </span>
            }
            blurb={
              <span>
                One Tensix core is the matrix-and-vector compute heart of every T-tile —
                a three-pipe instruction front-end, a 16-wide FPU, and a 32-lane SFPU,
                all fed by three RISC-V threads. This page traces how an instruction
                gets from a TRISC write to a result back in L1.{" "}
                <SrcRef path="src/sim.h:417-503" />
              </span>
            }
          />

          <div className="mt-8 grid grid-cols-2 md:grid-cols-5 gap-6">
            <Stat value={tensix.pipes.length} label="dispatch pipes" tone="teal" />
            <Stat value={fifoDepth} label="entries / FIFO" tone="teal" />
            <Stat value={tCores.length} label="TRISC drivers" tone="amber" />
            <Stat
              value={tensix.instruction_count_bh}
              label="Tensix opcodes (BH)"
              tone="violet"
            />
            <Stat value={tensix.sfpu.lregs.lanes} label="SFPU lanes" tone="violet" />
          </div>

          {/* TRISC → pipe mapping */}
          <div className="mt-8 grid md:grid-cols-3 gap-3">
            {tensix.pipes.map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                className="flex items-center gap-3 p-3 rounded-lg bg-stone-100 ring-1 ring-zinc-200"
              >
                <div className="shrink-0 w-10 h-10 rounded-md bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-zinc-950 font-bold text-[10px]">
                  TRISC{i}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-zinc-900">
                      → pipe {p.id}
                    </span>
                    <Pill
                      tone={i === 0 ? "teal" : i === 1 ? "violet" : "amber"}
                    >
                      {p.name}
                    </Pill>
                  </div>
                  <div className="mono text-[11px] text-zinc-500 truncate">
                    {p.key_instructions[0]} · {p.key_instructions[1]} · {p.key_instructions[2]}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          <p className="mt-3 text-[11px] mono text-zinc-600">
            mapping rule:{" "}
            <code className="text-zinc-600">pipe = riscv_id - RV32_ID_TRISC0</code>{" "}
            <SrcRef path="src/riscv_impl.h:1138-1145" />{" "}
            <span className="text-zinc-700">·</span>{" "}
            BRISC may also push to pipe 0 with{" "}
            <code className="text-zinc-600">bypass_mop_expander=1</code>.
          </p>
        </div>
      </section>

      {/* The 3-pipe pipeline */}
      <PipesSection />

      {/* MOP + Replay */}
      <MopReplaySection />

      {/* FPU */}
      <FpuSection />

      {/* SFPU */}
      <SfpuSection />

      {/* Sync */}
      <SyncSection />

      {/* Open questions */}
      <section className="border-t border-zinc-100">
        <div className="max-w-[1400px] mx-auto px-6 py-14">
          <SectionTitle
            eyebrow="open questions"
            title="Where the simulator stops short"
            blurb="A handful of things in the BH Tensix engine are either reverse-engineered from the simulator or known to differ from the silicon. Each is documented in src/."
          />
          <Panel right={<SrcRef path="src/sim.h:417-503" />}>
            <ul className="space-y-2">
              {tensix.open_questions.map((q, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, x: -4 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{ delay: Math.min(i * 0.04, 0.4) }}
                  className="flex gap-3 text-[13px] text-zinc-700 leading-relaxed"
                >
                  <span className="mono text-zinc-600 shrink-0 w-6 pt-0.5">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span>{q}</span>
                </motion.li>
              ))}
            </ul>
          </Panel>
        </div>
      </section>
    </div>
  );
}
