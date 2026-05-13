import { motion } from "framer-motion";
import { tensix } from "@/data";
import { Panel, Pill, SectionTitle, SrcRef } from "@/components/ui";

const MOP_CFG_LABELS: { idx: number; type1: string; type0: string }[] = [
  { idx: 0, type1: "outer_loop_len", type0: "outer_loop_len" },
  { idx: 1, type1: "inner_loop_len", type0: "flags" },
  { idx: 2, type1: "start_op", type0: "extra op" },
  { idx: 3, type1: "end_op0", type0: "main op" },
  { idx: 4, type1: "end_op1", type0: "aux 1" },
  { idx: 5, type1: "loop_op", type0: "aux 2" },
  { idx: 6, type1: "loop_op1", type0: "aux 3" },
  { idx: 7, type1: "loop0_last_instr", type0: "masked-op" },
  { idx: 8, type1: "loop1_last_instr", type0: "aux mask" },
];

export default function MopReplaySection() {
  const mop = tensix.mop_replay as Record<string, unknown>;
  const mopCfgWords = (mop.mop_cfg_words as number) ?? 9;
  const replayDepth = (mop.replay_buf_depth as number) ?? 32;
  const expansionFlow = mop.expansion_flow as string;
  const purpose = mop.purpose as string;
  const srcRefs = (mop.source_refs as string[]) ?? [];

  return (
    <section className="border-t border-zinc-100">
      <div className="max-w-[1400px] mx-auto px-6 py-14">
        <SectionTitle
          eyebrow="front-end compression"
          title="MOP expander and replay buffer"
          blurb="The Tensix front-end inflates compact TRISC writes into long streams of micro-ops. A TRISC pushes one MOP or REPLAY instruction; the expander emits hundreds of FIFO entries while the TRISC moves on to compute the next macro-op or walk address counters."
        />

        <div className="grid md:grid-cols-2 gap-5">
          {/* MOP expander */}
          <Panel
            eyebrow="MOP_CFG"
            title={
              <span>
                {mopCfgWords}-word configuration
                <span className="text-zinc-500 font-normal"> per thread</span>
              </span>
            }
            right={<SrcRef path="src/tensix.cpp:92-172" />}
          >
            <p className="text-sm text-zinc-600 mb-4">
              MOP_CFG writes 9 32-bit words. The expander interprets them two
              different ways: <code className="mono text-teal-700">mop_type=1</code>{" "}
              for double-loop kernels, <code className="mono text-violet-700">mop_type=0</code>{" "}
              for masked-lane patterns. The MOP opcode then fans out into outer×inner
              iterations of {`start_op → loop_ops → end_ops`}.
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {MOP_CFG_LABELS.map((w) => (
                <motion.div
                  key={w.idx}
                  initial={{ opacity: 0, y: 4 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: w.idx * 0.04 }}
                  className="rounded-md bg-white ring-1 ring-zinc-200 p-2"
                >
                  <div className="mono text-[10px] text-zinc-500">[{w.idx}]</div>
                  <div className="mono text-[11px] text-teal-700 mt-0.5">{w.type1}</div>
                  <div className="mono text-[10px] text-violet-700 mt-0.5">{w.type0}</div>
                </motion.div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Pill tone="teal">mop_type=1 · loop</Pill>
              <Pill tone="violet">mop_type=0 · mask</Pill>
            </div>
          </Panel>

          {/* Replay buffer */}
          <Panel
            eyebrow="REPLAY"
            title={
              <span>
                {replayDepth}-entry replay buffer
                <span className="text-zinc-500 font-normal"> per pipe</span>
              </span>
            }
            right={<SrcRef path="src/tensix.cpp:48-91" />}
          >
            <p className="text-sm text-zinc-600 mb-4">
              In load mode, the next N instructions stream into{" "}
              <code className="mono text-amber-700">replay_buf[pipe][32]</code> instead
              of executing. A later REPLAY in execute mode pushes those entries back
              into the FIFO — verbatim. Combined with MOP, this lets one TRISC write
              describe thousands of cycles of Tensix work.
            </p>
            <ReplayGrid depth={replayDepth} />
            <div className="mt-4 grid grid-cols-2 gap-2 text-[11px] mono text-zinc-600">
              <div className="rounded bg-white ring-1 ring-zinc-200 p-2">
                <span className="text-emerald-300">load_mode=1</span>
                <div className="text-zinc-500 mt-0.5">stream into slot[start_idx]</div>
              </div>
              <div className="rounded bg-white ring-1 ring-zinc-200 p-2">
                <span className="text-sky-300">load_mode=0</span>
                <div className="text-zinc-500 mt-0.5">push slot[start_idx..len]</div>
              </div>
            </div>
          </Panel>
        </div>

        <Panel className="mt-5" eyebrow="why" title="What MOP/REPLAY actually buys you">
          <p className="text-sm text-zinc-700 leading-relaxed max-w-4xl">{purpose}</p>
          <div className="mt-3 text-[12px] text-zinc-600 mono leading-relaxed">
            <span className="text-zinc-500">flow ·</span> {expansionFlow}
          </div>
          <div className="mt-3 flex flex-wrap gap-3">
            {srcRefs.slice(0, 4).map((r) => (
              <SrcRef key={r} path={r} />
            ))}
          </div>
        </Panel>
      </div>
    </section>
  );
}

function ReplayGrid({ depth }: { depth: number }) {
  return (
    <div className="grid grid-cols-8 gap-1.5">
      {Array.from({ length: depth }).map((_, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, scale: 0.85 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.012, duration: 0.18 }}
          className="aspect-square rounded-sm bg-stone-100/70 ring-1 ring-zinc-200 flex items-center justify-center"
        >
          <span className="mono text-[9px] text-zinc-600">{i.toString(16).padStart(2, "0")}</span>
        </motion.div>
      ))}
    </div>
  );
}
