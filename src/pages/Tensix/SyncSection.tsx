import { motion } from "framer-motion";
import { tensix } from "@/data";
import { Panel, Pill, SectionTitle, SrcRef } from "@/components/ui";

export default function SyncSection() {
  const sync = tensix.sync as Record<string, Record<string, unknown>>;
  const sem = sync.semaphores;
  const mtx = sync.mutexes;
  const cc = sync.cc;

  const semCount = (sem.count as number) ?? 8;
  const mtxCountBh = (mtx.count_bh as number) ?? 5;
  const mtxCountWh = (mtx.count_wh as number) ?? 8;
  const ccDepth = (cc.stack_depth as number) ?? 8;

  return (
    <section className="border-t border-zinc-100 bg-white/40">
      <div className="max-w-[1400px] mx-auto px-6 py-14">
        <SectionTitle
          eyebrow="sync · handshakes"
          title="How the three pipes wait for each other"
          blurb="Three FIFOs running independently need rendezvous primitives. Tensix gives you semaphores for producer-consumer flow, mutexes for short critical sections, and a per-lane predicate stack for the SFPU."
        />

        <div className="grid md:grid-cols-3 gap-5">
          {/* Semaphores */}
          <Panel
            eyebrow="semaphores"
            title={
              <span>
                {semCount} counters
                <span className="text-zinc-500 font-normal"> · uint8</span>
              </span>
            }
            right={<SrcRef path="src/tensix.cpp:4503-4560" />}
          >
            <div className="flex flex-wrap gap-1.5 mb-3">
              {Array.from({ length: semCount }).map((_, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, scale: 0.85 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.03 }}
                  className="w-10 h-10 rounded-md bg-teal-100 ring-1 ring-teal-500/30 flex items-center justify-center text-teal-700 mono text-[11px]"
                >
                  S{i}
                </motion.div>
              ))}
            </div>
            <p className="text-[12px] text-zinc-600 leading-relaxed">
              UNPACK <code className="mono text-teal-700">SEMPOST</code>s when SrcA/B
              are ready, MATH <code className="mono text-teal-700">SEMWAIT</code>s
              before MVMUL.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Pill tone="teal">SEMINIT</Pill>
              <Pill tone="teal">SEMPOST</Pill>
              <Pill tone="teal">SEMGET</Pill>
              <Pill tone="teal">SEMWAIT</Pill>
            </div>
          </Panel>

          {/* Mutexes */}
          <Panel
            eyebrow="mutexes"
            title={
              <span>
                {mtxCountBh} on BH
                <span className="text-zinc-500 font-normal"> · was {mtxCountWh} on WH</span>
              </span>
            }
            right={<SrcRef path="src/sim.h:432" />}
          >
            <div className="flex flex-wrap gap-1.5 mb-3">
              {Array.from({ length: mtxCountWh }).map((_, i) => {
                const present = i < mtxCountBh;
                const reserved = i === 1;
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, scale: 0.85 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.03 }}
                    className={`w-10 h-10 rounded-md ring-1 flex items-center justify-center mono text-[11px] ${
                      !present
                        ? "bg-stone-50 ring-zinc-200 text-zinc-700 line-through"
                        : reserved
                        ? "bg-rose-500/10 ring-rose-500/30 text-rose-700"
                        : "bg-amber-100 ring-amber-400 text-amber-700"
                    }`}
                  >
                    M{i}
                  </motion.div>
                );
              })}
            </div>
            <p className="text-[12px] text-zinc-600 leading-relaxed">
              Index 1 is reserved on both. The simulator only exercises mutex 0;
              others are <code className="mono">UntestedFunctionality</code>.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Pill tone="amber">ATGETM</Pill>
              <Pill tone="amber">ATRELM</Pill>
            </div>
          </Panel>

          {/* Conditional-execute stack */}
          <Panel
            eyebrow="cc stack"
            title={
              <span>
                {ccDepth}-deep predicate stack
                <span className="text-zinc-500 font-normal"> · per SFPU</span>
              </span>
            }
            right={<SrcRef path="src/sim.h:461-465" />}
          >
            <div className="space-y-1 mb-3">
              {Array.from({ length: ccDepth }).map((_, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -4 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.04 }}
                  className="flex items-center gap-2 px-2 py-1 rounded bg-violet-100 ring-1 ring-violet-500/20"
                >
                  <span className="mono text-[10px] text-violet-700 w-6">
                    sp={ccDepth - 1 - i}
                  </span>
                  <div className="flex-1 h-2 rounded bg-violet-100 overflow-hidden">
                    <div
                      className="h-full bg-violet-400/60"
                      style={{ width: `${30 + (i * 8) % 60}%` }}
                    />
                  </div>
                </motion.div>
              ))}
            </div>
            <p className="text-[12px] text-zinc-600 leading-relaxed">
              Predicates 32 lanes individually. SFPLE/GT update it; SFPPUSHC saves;
              SFPPOPC restores; SFPCOMPC inverts.
            </p>
          </Panel>
        </div>

        <p className="mt-5 text-[12px] text-zinc-500 max-w-4xl">
          STALLWAIT is a transient handshake (no state). On BH it masks down to
          bits 0x080 and 0x100 — wait for SrcA[matrix_bank] and SrcB[matrix_bank]
          to become valid. Everything else is treated as no-wait.{" "}
          <SrcRef path="src/tensix.cpp:4448-4501" />
        </p>
      </div>
    </section>
  );
}
