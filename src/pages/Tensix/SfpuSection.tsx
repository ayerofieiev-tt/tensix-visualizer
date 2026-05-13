import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { tensix } from "@/data";
import { Panel, Pill, SectionTitle, SrcRef } from "@/components/ui";

const SFP_DOCS: Record<string, string> = {
  SFPLOAD: "Load 32 lanes from one 16-cell Dst face into an LReg.",
  SFPSTORE: "Store an LReg back into a 16-cell Dst face.",
  SFPLOADI: "Broadcast a 16-bit immediate to all 32 lanes of an LReg.",
  SFPMAD: "Fused multiply-add per lane: lreg_c += lreg_a * lreg_b.",
  SFPMUL: "Per-lane multiply.",
  SFPADD: "Per-lane add.",
  SFPMULI: "Per-lane multiply by an immediate.",
  SFPADDI: "Per-lane add of an immediate.",
  SFPIADD: "Integer add per lane (used for index arithmetic).",
  SFPEXEXP: "Extract exponent field of an fp32 value into integer form.",
  SFPEXMAN: "Extract mantissa field of an fp32 value.",
  SFPSETEXP: "Splice a new exponent into a value.",
  SFPSETMAN: "Splice a new mantissa into a value.",
  SFPSETSGN: "Splice the sign bit.",
  SFPABS: "Clear the sign bit.",
  SFPMOV: "Per-lane move with optional negate/abs.",
  SFPSWAP: "Per-lane conditional swap between two LRegs.",
  SFPTRANSP: "Transpose a 4×4 lane×lane block across LRegs.",
  SFPSHFT: "Shift lanes left/right by an immediate.",
  SFPSHFT2: "Variable per-lane shift.",
  SFPLZ: "Count leading zeros per lane.",
  SFPCAST: "Convert int↔fp per lane.",
  SFPAND: "Bitwise AND per lane.",
  SFPOR: "Bitwise OR per lane.",
  SFPXOR: "Bitwise XOR per lane.",
  SFPNOT: "Bitwise NOT per lane.",
  SFPLUT: "Piecewise polynomial via 4-entry LUT (8-bit indices).",
  SFPLUTFP32: "fp32 piecewise polynomial via LRegs 0..7 keyed off LReg 3 (the way exp() is built).",
  SFPLE: "Per-lane less-or-equal compare; updates cc.",
  SFPGT: "Per-lane greater-than compare; updates cc.",
  SFPSETCC: "Initialize cc from a value or pattern.",
  SFPCOMPC: "Invert cc.",
  SFPENCC: "Toggle cc_en (predicate enable).",
  SFPPUSHC: "Push cc + cc_en onto the cc stack.",
  SFPPOPC: "Pop cc + cc_en off the cc stack.",
  SFPMUL24: "24×24 integer multiply, low 32 bits.",
  SFPARECIP: "Approximate reciprocal — softmax denominator.",
  SFP_STOCH_RND: "Stochastic rounding using the per-lane PRNG.",
  SFPLOADMACRO: "Run a programmed 4-stage SFP macro sequence.",
};

export default function SfpuSection() {
  const sfpu = tensix.sfpu;
  const lregsRaw = sfpu.lregs as Record<string, unknown>;
  const lregs = {
    count: (lregsRaw.count as number | undefined) ?? (lregsRaw.count_storage as number | undefined) ?? 16,
    usable: (lregsRaw.usable as number | undefined) ?? (lregsRaw.count_general_purpose as number | undefined) ?? 8,
    lanes: (lregsRaw.lanes as number | undefined) ?? 32,
    bits_per_lane: (lregsRaw.bits_per_lane as number | undefined) ?? 32,
  };
  const goodFor = (sfpu.good_for as string) ?? "";
  const [activeLane, setActiveLane] = useState<number | null>(null);

  // Curated subset that's most instructive (8 instructions)
  const featured = [
    "SFPLOAD",
    "SFPSTORE",
    "SFPMAD",
    "SFPLUTFP32",
    "SFPARECIP",
    "SFP_STOCH_RND",
    "SFPLE",
    "SFPPUSHC",
  ];

  return (
    <section className="border-t border-zinc-100">
      <div className="max-w-[1400px] mx-auto px-6 py-14">
        <SectionTitle
          eyebrow="sfpu · vector engine"
          title="32 lanes, 16 LRegs, one predicate mask"
          blurb="The SFPU is a 32-wide SIMD beside the matrix engine. It owns 16 LRegs × 32 lanes × 32 bits and a per-lane condition mask. There is no SFPEXP; exp() is composed from SFPLUTFP32 plus SFPMAD. Activations, softmax, stochastic dropout — everything pointwise — runs here."
        />

        <div className="grid lg:grid-cols-[1.2fr_1fr] gap-5 mb-5">
          <Panel
            eyebrow="32 lanes"
            title="Pick a lane to see what an SFP op does"
            right={<SrcRef path="src/tensix.cpp:3140-4296" />}
          >
            {/* 32 lanes as a 4x8 grid */}
            <div className="grid grid-cols-8 gap-1.5 mb-4">
              {Array.from({ length: 32 }).map((_, i) => {
                const active = activeLane === i;
                return (
                  <motion.button
                    key={i}
                    onClick={() => setActiveLane(active ? null : i)}
                    whileHover={{ scale: 1.06 }}
                    className={`aspect-[1.6/1] rounded ring-1 transition ${
                      active
                        ? "bg-violet-600 ring-violet-700"
                        : "bg-violet-100 ring-violet-300 hover:bg-violet-100"
                    }`}
                  >
                    <div className="mono text-[10px] text-violet-800">{i}</div>
                  </motion.button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              {activeLane != null && (
                <motion.div
                  key={activeLane}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="rounded-md bg-white ring-1 ring-violet-300 p-3 mb-4"
                >
                  <div className="mono text-[11px] text-violet-700">lane {activeLane}</div>
                  <p className="text-[13px] text-zinc-700 mt-1">
                    An <code className="mono text-violet-700">SFPMAD</code> would compute{" "}
                    <code className="mono">l_regs[c][{activeLane}] += l_regs[a][{activeLane}] * l_regs[b][{activeLane}]</code>{" "}
                    only if <code className="mono">{`(cc >> ${activeLane}) & 1`}</code> is set.
                    An <code className="mono text-violet-700">SFPLOAD</code> from Dst maps
                    this lane to face row{" "}
                    <code className="mono">(dst_row &amp; ~3) + {Math.floor(activeLane / 8)}</code>,
                    col <code className="mono">{2 * (activeLane % 8)}</code>.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* LRegs grid */}
            <div>
              <div className="flex items-baseline justify-between mb-2">
                <div>
                  <div className="mono text-[10px] uppercase tracking-wider text-zinc-500">
                    L Registers
                  </div>
                  <div className="text-[13px] text-zinc-700">
                    {lregs.count} × {lregs.lanes} × {lregs.bits_per_lane} bits
                  </div>
                </div>
                <div className="text-[11px] mono text-zinc-500">
                  {lregs.usable ?? 8} GP · 4..7 LUT · 8+ const
                </div>
              </div>
              <div className="grid gap-1" style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}>
                {Array.from({ length: 16 }).map((_, i) => {
                  const usable = i < ((lregs.usable as number) ?? 8);
                  return (
                    <div
                      key={i}
                      className={`aspect-square rounded-sm ring-1 flex items-center justify-center text-[9px] mono ${
                        usable
                          ? "bg-violet-100 ring-violet-400 text-violet-800"
                          : "bg-zinc-100 ring-zinc-300 text-zinc-500"
                      }`}
                    >
                      {i}
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-3 mt-2 text-[10px] mono text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-sm bg-violet-500/40" />
                  general-purpose (0..7)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-sm bg-zinc-200" />
                  LUT / constants (8..15)
                </span>
              </div>
            </div>
          </Panel>

          <Panel
            eyebrow="instructions"
            title="Key SFP* operations"
            right={<SrcRef path="src/tensix.cpp:3794-3886" />}
          >
            <ul className="space-y-2">
              {featured.map((mn, i) => (
                <motion.li
                  key={mn}
                  initial={{ opacity: 0, y: 4 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.04 }}
                  className="flex gap-3 items-start p-2 rounded-md bg-stone-100 ring-1 ring-zinc-200"
                >
                  <code className="mono text-[11px] text-violet-700 shrink-0 w-[112px] pt-0.5">
                    {mn}
                  </code>
                  <span className="text-[12px] text-zinc-600 leading-snug">
                    {SFP_DOCS[mn] ?? "—"}
                  </span>
                </motion.li>
              ))}
            </ul>
            <div className="mt-4 pt-3 border-t border-zinc-200">
              <div className="mono text-[10px] uppercase tracking-wider text-zinc-500 mb-2">
                what this enables
              </div>
              <p className="text-[12px] text-zinc-600 leading-relaxed">{goodFor}</p>
            </div>
          </Panel>
        </div>

        <Panel
          eyebrow="lookup tables · prng"
          title="Why there is no SFPEXP opcode"
        >
          <p className="text-sm text-zinc-700 leading-relaxed max-w-4xl">
            <code className="mono text-violet-700">exp()</code> in LLK is composed from{" "}
            <code className="mono text-violet-700">SFPLUTFP32</code> — which uses LRegs
            0..7 as piecewise polynomial coefficients keyed off LReg 3 — plus{" "}
            <code className="mono text-violet-700">SFPMAD</code> and{" "}
            <code className="mono text-violet-700">SFPMUL</code>. Stochastic rounding is
            driven by a per-lane PRNG <code className="mono text-zinc-600">prng_state[32]</code>.
            Lane constants come pre-loaded in LReg 8 (a LUT coefficient ≈ 0.8372),
            LReg 10 (1.0f), and LReg 15 (the per-lane index stride 0,2,4,…).
          </p>
          <div className="mt-2 text-[11px] mono text-zinc-500">
            <SrcRef path="src/tensix.cpp:19-33" />{" "}
            <span className="text-zinc-700">·</span>{" "}
            <SrcRef path="src/tensix.cpp:4272-4296" />
          </div>
        </Panel>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {(sfpu.key_instructions ?? []).slice(0, 24).map((mn) => (
            <Pill key={mn} tone="violet">
              {mn}
            </Pill>
          ))}
          <span className="text-[11px] mono text-zinc-500 self-center">
            …{(sfpu.key_instructions?.length ?? 0) - 24} more in the ISA
          </span>
        </div>
      </div>
    </section>
  );
}
