import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { tensix } from "@/data";
import { Panel, Pill, SectionTitle, SrcRef } from "@/components/ui";

const PIPE_TONES: Record<string, { ring: string; bg: string; text: string; arrow: string; pill: "teal" | "amber" | "violet" }> = {
  UNPACK: {
    ring: "ring-teal-500/40",
    bg: "from-teal-500/10 to-teal-500/0",
    text: "text-teal-800",
    arrow: "text-teal-400/70",
    pill: "teal",
  },
  MATH: {
    ring: "ring-violet-400",
    bg: "from-violet-500/10 to-violet-500/0",
    text: "text-violet-800",
    arrow: "text-violet-400/70",
    pill: "violet",
  },
  PACK: {
    ring: "ring-amber-500",
    bg: "from-amber-500/10 to-amber-500/0",
    text: "text-amber-800",
    arrow: "text-amber-700/70",
    pill: "amber",
  },
};

const PIPE_TRISC: Record<string, string> = {
  UNPACK: "TRISC0",
  MATH: "TRISC1",
  PACK: "TRISC2",
};

/** A small animated FIFO ring buffer with chasing rd/wr pointers. */
function FifoStrip({ depth, accent }: { depth: number; accent: string }) {
  // 32 visual ticks even though hardware FIFO is 512 deep; show a representative bar.
  const ticks = 32;
  const [wr, setWr] = useState(0);
  const [rd, setRd] = useState(0);
  const raf = useRef<number | null>(null);
  const last = useRef<number>(0);
  useEffect(() => {
    const step = (t: number) => {
      if (t - last.current > 110) {
        setWr((w) => (w + 1) % ticks);
        if (Math.random() > 0.35) setRd((r) => (r + 1) % ticks);
        last.current = t;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => {
      if (raf.current != null) cancelAnimationFrame(raf.current);
    };
  }, []);

  // occupancy view: fill ticks between rd and wr
  const isFilled = (i: number) => {
    if (wr === rd) return false;
    if (wr > rd) return i >= rd && i < wr;
    return i >= rd || i < wr;
  };

  return (
    <div className="mt-3">
      <div className="flex items-center justify-between text-[10px] mono text-zinc-500 mb-1">
        <span>FIFO · depth {depth}</span>
        <span className="text-zinc-600">rd→ ←wr</span>
      </div>
      <div className="relative h-7 rounded bg-stone-100/70 ring-1 ring-zinc-200 overflow-hidden px-1.5 flex items-center gap-[2px]">
        {Array.from({ length: ticks }).map((_, i) => (
          <div
            key={i}
            className={`flex-1 h-3 rounded-sm transition-colors duration-200 ${
              isFilled(i) ? accent : "bg-zinc-100"
            }`}
          />
        ))}
        {/* rd pointer */}
        <motion.div
          className="absolute top-0 bottom-0 w-[2px] bg-emerald-400/90"
          style={{ left: `calc(${(rd / ticks) * 100}% + 4px)` }}
          animate={{ opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
        {/* wr pointer */}
        <motion.div
          className="absolute top-0 bottom-0 w-[2px] bg-rose-400/90"
          style={{ left: `calc(${(wr / ticks) * 100}% + 4px)` }}
          animate={{ opacity: [1, 0.5, 1] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
      </div>
    </div>
  );
}

/** Decorative dashed-arrow connector between stages (uses the flow-dash CSS keyframe). */
function FlowArrow({ tone = "amber" }: { tone?: "amber" | "teal" | "violet" }) {
  const color =
    tone === "teal" ? "text-teal-400/70" : tone === "violet" ? "text-violet-400/70" : "text-amber-700/70";
  return (
    <svg
      viewBox="0 0 100 24"
      preserveAspectRatio="none"
      className={`w-full h-6 ${color}`}
      aria-hidden
    >
      <line x1={2} y1={12} x2={92} y2={12} stroke="currentColor" strokeWidth={1.6} className="flow-dash" />
      <polygon points="92,6 100,12 92,18" fill="currentColor" />
    </svg>
  );
}

/** L1 / register-bank pill shown between pipes. */
function StageNode({
  label,
  sub,
  tone,
}: {
  label: string;
  sub?: string;
  tone: "amber" | "teal" | "violet";
}) {
  const tones: Record<string, string> = {
    amber: "ring-amber-500 bg-amber-500/5 text-amber-800",
    teal: "ring-teal-500/40 bg-teal-500/5 text-teal-800",
    violet: "ring-violet-400 bg-violet-500/5 text-violet-800",
  };
  return (
    <div className={`rounded-lg ring-1 ${tones[tone]} px-3 py-3 text-center min-w-[80px]`}>
      <div className="mono text-[10px] uppercase tracking-wider opacity-70">{sub}</div>
      <div className="text-sm font-semibold mt-0.5">{label}</div>
    </div>
  );
}

export default function PipesSection() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section className="border-t border-zinc-100 bg-white/40">
      <div className="max-w-[1400px] mx-auto px-6 py-14">
        <SectionTitle
          eyebrow="three pipes"
          title="Three FIFOs become one dataflow"
          blurb="Each TRISC pushes Tensix instructions into its own 512-entry FIFO. The pipe scheduler round-robins through them every clock; each step decodes one instruction and may stall on SrcA/SrcB validity, a semaphore, or a mutex. The pipes never share a FIFO — but they share state through Src banks and the Dst array."
        />

        {/* The horizontal flow */}
        <div className="relative">
          {/* row of stages with arrows between them */}
          <div className="hidden md:grid grid-cols-[80px_24px_1fr_24px_72px_24px_1fr_24px_64px_24px_1fr_24px_80px] gap-x-2 items-center mb-5">
            <StageNode label="L1" sub="SRAM" tone="amber" />
            <FlowArrow tone="amber" />
            <PipeCard
              pipe={tensix.pipes[0]}
              tone="teal"
              expanded={open === 0}
              onToggle={() => setOpen(open === 0 ? null : 0)}
            />
            <FlowArrow tone="teal" />
            <StageNode label="SrcA/B" sub="banks" tone="teal" />
            <FlowArrow tone="violet" />
            <PipeCard
              pipe={tensix.pipes[1]}
              tone="violet"
              expanded={open === 1}
              onToggle={() => setOpen(open === 1 ? null : 1)}
            />
            <FlowArrow tone="violet" />
            <StageNode label="Dst" sub="1024×16" tone="violet" />
            <FlowArrow tone="amber" />
            <PipeCard
              pipe={tensix.pipes[2]}
              tone="amber"
              expanded={open === 2}
              onToggle={() => setOpen(open === 2 ? null : 2)}
            />
            <FlowArrow tone="amber" />
            <StageNode label="L1" sub="SRAM" tone="amber" />
          </div>

          {/* mobile fallback: stacked vertically */}
          <div className="md:hidden grid gap-4">
            {tensix.pipes.map((p, i) => (
              <PipeCard
                key={p.id}
                pipe={p}
                tone={i === 0 ? "teal" : i === 1 ? "violet" : "amber"}
                expanded={open === i}
                onToggle={() => setOpen(open === i ? null : i)}
              />
            ))}
          </div>
        </div>

        {/* detail panel for the open pipe */}
        <AnimatePresence mode="wait">
          {open != null && (
            <motion.div
              key={open}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="mt-6"
            >
              <Panel
                eyebrow={`pipe ${tensix.pipes[open].id} · ${PIPE_TRISC[tensix.pipes[open].name]}`}
                title={
                  <span>
                    {tensix.pipes[open].name}{" "}
                    <span className="text-zinc-500 font-normal">— role</span>
                  </span>
                }
                right={
                  <SrcRef
                    path={String(
                      ((tensix.pipes[open] as unknown) as { source_refs?: string[] })
                        .source_refs?.[0] ?? ""
                    )}
                  />
                }
              >
                <p className="text-sm text-zinc-700 leading-relaxed max-w-3xl">
                  {tensix.pipes[open].role}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {tensix.pipes[open].key_instructions.slice(0, 14).map((mn) => (
                    <Pill key={mn} tone={PIPE_TONES[tensix.pipes[open].name].pill}>
                      {mn}
                    </Pill>
                  ))}
                  {tensix.pipes[open].key_instructions.length > 14 && (
                    <span className="text-[11px] mono text-zinc-500 self-center">
                      +{tensix.pipes[open].key_instructions.length - 14} more
                    </span>
                  )}
                </div>
              </Panel>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scheduling footnote */}
        <p className="mt-6 text-[12px] text-zinc-500 max-w-3xl">
          The scheduler round-robins active pipes; one dequeue per step. If the
          instruction stalls on SrcA/B validity or a semaphore, the read pointer
          is not advanced. <SrcRef path="src/libttsim.cpp:367-380" />
          {"  "}
          <span className="text-zinc-600">·</span>
          {"  "}
          Back-pressure kicks in at 52 of 512 entries.{" "}
          <SrcRef path="src/tensix.cpp:174-180" />
        </p>
      </div>
    </section>
  );
}

function PipeCard({
  pipe,
  tone,
  expanded,
  onToggle,
}: {
  pipe: (typeof tensix.pipes)[number];
  tone: "teal" | "amber" | "violet";
  expanded: boolean;
  onToggle: () => void;
}) {
  const t = PIPE_TONES[pipe.name];
  const accent =
    tone === "teal"
      ? "bg-teal-400/80"
      : tone === "violet"
      ? "bg-violet-400/80"
      : "bg-amber-500/80";

  return (
    <button
      onClick={onToggle}
      className={`relative text-left rounded-xl ring-1 ${t.ring} bg-gradient-to-b ${t.bg} bg-stone-100 p-4 transition hover:ring-2 ${
        expanded ? "ring-2" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
            pipe {pipe.id} · {PIPE_TRISC[pipe.name]}
          </div>
          <div className={`text-lg font-semibold ${t.text} mt-0.5`}>{pipe.name}</div>
        </div>
        <Pill tone={t.pill}>{pipe.fifo_depth}</Pill>
      </div>

      <FifoStrip depth={pipe.fifo_depth} accent={accent} />

      <div className="mt-3 flex flex-wrap gap-1">
        {pipe.key_instructions.slice(0, 3).map((mn) => (
          <code
            key={mn}
            className="mono text-[10px] px-1.5 py-0.5 rounded bg-stone-100/80 ring-1 ring-zinc-200 text-zinc-700"
          >
            {mn}
          </code>
        ))}
      </div>
    </button>
  );
}
