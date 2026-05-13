import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Play, Pause, RotateCcw } from "lucide-react";
import { tensix } from "@/data";
import { Panel, Pill, SectionTitle, SrcRef, Stat } from "@/components/ui";

/** Mini animated grid representing the Dst tile array. Each cell can be 'lit'. */
function DstGrid({
  running,
  cols = 16,
  rows = 8,
}: {
  running: boolean;
  cols?: number;
  rows?: number;
}) {
  const [lit, setLit] = useState<Set<number>>(new Set());
  const idx = useRef(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setLit((prev) => {
        const next = new Set(prev);
        if (next.size >= cols * rows) {
          next.clear();
          idx.current = 0;
        }
        next.add(idx.current);
        idx.current = (idx.current + 1) % (cols * rows);
        return next;
      });
    }, 70);
    return () => clearInterval(id);
  }, [running, cols, rows]);

  return (
    <div
      className="grid gap-[3px] rounded-md bg-white/60 ring-1 ring-zinc-200 p-2"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: cols * rows }).map((_, i) => (
        <div
          key={i}
          className={`aspect-square rounded-[2px] transition-colors duration-200 ${
            lit.has(i)
              ? "bg-gradient-to-br from-violet-300 to-fuchsia-500 shadow-[0_0_8px_rgba(216,180,254,0.55)]"
              : "bg-zinc-100/80"
          }`}
        />
      ))}
    </div>
  );
}

function SrcBank({
  label,
  banks,
  rows,
  cells,
  ownership,
}: {
  label: string;
  banks: number;
  rows: number;
  cells: number;
  ownership: string;
}) {
  return (
    <div className="rounded-lg ring-1 ring-teal-500/30 bg-teal-500/5 p-3">
      <div className="flex items-center justify-between mb-2">
        <div>
          <div className="mono text-[10px] uppercase tracking-wider text-teal-700/80">
            {label}
          </div>
          <div className="mono text-[10px] text-zinc-500">
            {banks} banks · {rows}×{cells} · 19 real bits
          </div>
        </div>
        <Pill tone="teal">{ownership}</Pill>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {[0, 1].map((bank) => (
          <div
            key={bank}
            className="rounded ring-1 ring-teal-500/20 bg-white/40 p-1.5"
          >
            <div className="mono text-[9px] text-teal-400/80 mb-1">bank {bank}</div>
            <div
              className="grid gap-[1.5px]"
              style={{ gridTemplateColumns: "repeat(8, minmax(0, 1fr))" }}
            >
              {Array.from({ length: 32 }).map((_, i) => (
                <motion.div
                  key={i}
                  className="aspect-square rounded-[1px] bg-teal-400/30"
                  animate={{ opacity: bank === 0 ? [0.4, 0.8, 0.4] : [0.6, 0.3, 0.6] }}
                  transition={{ duration: 2.4, delay: i * 0.02, repeat: Infinity }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FidelityBars({ levels }: { levels: number }) {
  const colors = [
    "from-amber-300 to-amber-500",
    "from-amber-300 to-orange-500",
    "from-orange-400 to-rose-500",
    "from-rose-400 to-fuchsia-500",
  ];
  const names = ["0 · LoFi", "1 · HiFi2", "2 · HiFi3", "3 · HiFi4"];
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {Array.from({ length: levels }).map((_, i) => (
        <div key={i} className="flex flex-col items-center gap-1">
          <div
            className={`w-full rounded-sm bg-gradient-to-t ${colors[i]} `}
            style={{ height: `${24 + i * 14}px` }}
          />
          <div className="mono text-[9px] text-zinc-500 text-center leading-tight">
            {names[i]}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function FpuSection() {
  const [running, setRunning] = useState(true);
  const fpu = tensix.fpu;
  const tilesIn16b = (fpu.dst as Record<string, unknown>).tiles_in_16b_mode as number;
  const tilesIn32b = (fpu.dst as Record<string, unknown>).tiles_in_32b_mode as number;
  const fidelityLevels = (fpu.fidelity_levels?.length as number) ?? 4;
  const examples = fpu.matrix_op_examples ?? [];

  return (
    <section className="border-t border-zinc-100 bg-white/40">
      <div className="max-w-[1400px] mx-auto px-6 py-14">
        <SectionTitle
          eyebrow="fpu · matrix engine"
          title="One FMA per dst cell, 16 cells wide"
          blurb="The FPU consumes a row from SrcA and a row from SrcB through one FMA and writes 16 columns of Dst in parallel. MVMUL repeats over 8 rows. Double-buffered Src banks let UNPACK and MATH work on different banks at once; SETDVALID flips them."
        />

        <div className="grid lg:grid-cols-[1fr_1.2fr] gap-5 mb-5">
          {/* The FPU layout diagram */}
          <Panel
            eyebrow="layout"
            title="SrcA × SrcB → FMA → Dst"
            right={<SrcRef path="src/sim.h:421-503" />}
          >
            <div className="grid grid-cols-2 gap-3 mb-4">
              <SrcBank
                label="SrcA"
                banks={fpu.src_a.banks}
                rows={fpu.src_a.rows}
                cells={fpu.src_a.cells_per_row}
                ownership="unpack ↔ math"
              />
              <SrcBank
                label="SrcB"
                banks={fpu.src_b.banks}
                rows={fpu.src_b.rows}
                cells={fpu.src_b.cells_per_row}
                ownership="unpack ↔ math"
              />
            </div>

            {/* central FMA */}
            <div className="flex items-center gap-3 my-3">
              <div className="flex-1 h-px bg-gradient-to-r from-transparent via-zinc-700 to-transparent" />
              <div className="rounded-lg px-3 py-2 ring-1 ring-violet-400 bg-violet-100 text-center">
                <div className="mono text-[10px] text-violet-700">FMA · BH model</div>
                <div className="text-sm font-semibold text-violet-800">
                  fma_model_bh
                </div>
                <div className="mono text-[10px] text-zinc-500 mt-0.5">denorm flush · RNE</div>
              </div>
              <div className="flex-1 h-px bg-gradient-to-l from-transparent via-zinc-700 to-transparent" />
            </div>

            {/* Dst */}
            <div className="rounded-lg ring-1 ring-violet-300 bg-violet-500/5 p-3">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <div className="mono text-[10px] uppercase tracking-wider text-violet-700">
                    Dst array
                  </div>
                  <div className="mono text-[10px] text-zinc-500">
                    {fpu.dst.rows} × {fpu.dst.cells_per_row} · 16-bit storage
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setRunning((r) => !r)}
                    className="rounded p-1.5 bg-stone-100/80 ring-1 ring-zinc-300 hover:ring-violet-400/50 transition"
                    aria-label={running ? "pause" : "play"}
                  >
                    {running ? <Pause size={12} /> : <Play size={12} />}
                  </button>
                  <button
                    onClick={() => setRunning(false)}
                    className="rounded p-1.5 bg-stone-100/80 ring-1 ring-zinc-300 hover:ring-violet-400/50 transition"
                    aria-label="reset"
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
              </div>
              <DstGrid running={running} />
              <div className="mt-2 flex flex-wrap gap-2 text-[10px] mono text-zinc-500">
                <Pill tone="violet">{tilesIn16b} tiles · 16b</Pill>
                <Pill tone="zinc">{tilesIn32b} tiles · 32b · dst_32bit_mode</Pill>
              </div>
            </div>
          </Panel>

          {/* Stats + fidelity + numbers */}
          <Panel
            eyebrow="numbers"
            title="What a Tensix FPU has to spend"
            right={<SrcRef path="src/fma.cpp:102-189" />}
          >
            <div className="grid grid-cols-2 gap-4 mb-5">
              <Stat
                value={`${fpu.src_a.banks * fpu.src_a.rows}×${fpu.src_a.cells_per_row}`}
                label={`SrcA cells (${fpu.src_a.banks} banks)`}
                tone="teal"
              />
              <Stat
                value={`${fpu.src_b.banks * fpu.src_b.rows}×${fpu.src_b.cells_per_row}`}
                label={`SrcB cells (${fpu.src_b.banks} banks)`}
                tone="teal"
              />
              <Stat
                value={`${fpu.dst.rows}×${fpu.dst.cells_per_row}`}
                label="Dst tile array"
                tone="violet"
              />
              <Stat
                value={`19/32`}
                label="real / storage bits per cell"
                tone="amber"
              />
            </div>

            <div className="rounded-lg bg-stone-100 ring-1 ring-zinc-200 p-3 mb-4">
              <div className="flex items-baseline justify-between mb-2">
                <div>
                  <div className="mono text-[10px] uppercase tracking-wider text-amber-700">
                    fidelity
                  </div>
                  <div className="text-sm text-zinc-800">
                    {fidelityLevels} phases, 2-bit field per pipe
                  </div>
                </div>
                <div className="mono text-[10px] text-zinc-500">auto-advances on matmul</div>
              </div>
              <FidelityBars levels={fidelityLevels} />
              <p className="text-[11px] text-zinc-500 mt-3 leading-relaxed">
                Each phase covers a different 5-bit slice of the 11-bit mantissas of
                SrcA/SrcB. fpu_exp_prod_adj subtracts 5 or 7 per bit. The simulator
                names them numerically; the LLK toolchain calls them LoFi/HiFi2/3/4.
              </p>
            </div>

            <div>
              <div className="mono text-[10px] uppercase tracking-wider text-zinc-500 mb-2">
                matrix-op examples
              </div>
              <ul className="space-y-1.5">
                {examples.slice(0, 4).map((ex, i) => {
                  const [head, ...rest] = ex.split(":");
                  return (
                    <motion.li
                      key={head}
                      initial={{ opacity: 0, x: -4 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: i * 0.04 }}
                      className="flex gap-2 text-[12px] text-zinc-600"
                    >
                      <code className="mono text-violet-700 shrink-0 w-[88px]">{head}</code>
                      <span className="text-zinc-500">{rest.join(":").trim()}</span>
                    </motion.li>
                  );
                })}
              </ul>
            </div>
          </Panel>
        </div>

        <p className="text-[12px] text-zinc-500 max-w-4xl">
          SETDVALID flips the unpack/matrix bank pointers; the valid bitmask gates
          MVMUL / ELW* execution.{" "}
          <SrcRef path="src/tensix.cpp:1410-1550" />
        </p>
      </div>
    </section>
  );
}
