import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, X, ChevronDown, ChevronRight, CheckCircle2, AlertTriangle, Cpu, FileText } from "lucide-react";
import { isa, type IsaInstruction } from "@/data";
import { Panel, Pill, Stat, SectionTitle, SrcRef } from "@/components/ui";

/* ============================================================
 * ISA browser
 * ============================================================ */

const CATEGORY_TONE: Record<string, "amber" | "teal" | "violet" | "rose" | "sky" | "zinc"> = {
  Config: "amber",
  ControlFlow: "rose",
  DataMove: "sky",
  FPU: "teal",
  L1Access: "amber",
  MetaOp: "violet",
  Other: "zinc",
  PACK: "teal",
  SFPU: "violet",
  Sync: "rose",
  UNPACK: "teal",
};

const CATEGORY_BAR_COLOR: Record<string, string> = {
  Config: "bg-amber-500",
  ControlFlow: "bg-rose-400",
  DataMove: "bg-sky-400",
  FPU: "bg-teal-400",
  L1Access: "bg-amber-300",
  MetaOp: "bg-violet-400",
  Other: "bg-zinc-500",
  PACK: "bg-emerald-400",
  SFPU: "bg-fuchsia-400",
  Sync: "bg-rose-300",
  UNPACK: "bg-cyan-400",
};

/** Heuristic: assign a Tensix pipe to an instruction. */
function pipeForMnemonic(mn: string): { pipe: string; tone: "amber" | "teal" | "violet" | "rose" | "sky" | "zinc"; note: string } {
  if (mn.startsWith("SFP")) return { pipe: "MATH (SFPU)", tone: "violet", note: "Vector lane execution on the SFPU's LRegs." };
  if (mn.startsWith("UNPACR")) return { pipe: "UNPACK", tone: "teal", note: "TRISC0 stages SrcA/SrcB from L1." };
  if (mn.startsWith("PACR")) return { pipe: "PACK", tone: "teal", note: "TRISC2 writes Dst back to L1." };
  if (mn === "SEM" || mn === "MUTEX" || mn === "STALLWAIT" || mn.startsWith("SEMINIT") || mn.startsWith("SEMPOST") || mn.startsWith("SEMGET") || mn.startsWith("SEMWAIT") || mn.startsWith("STALL")) {
    return { pipe: "ALL pipes", tone: "rose", note: "Synchronization barrier crosses all three pipelines." };
  }
  return { pipe: "MATH (FPU)", tone: "amber", note: "Dispatched via the math pipeline on TRISC1." };
}

interface FlatInstr extends IsaInstruction {
  category: string;
}

function flattenIsa(): FlatInstr[] {
  const out: FlatInstr[] = [];
  for (const [cat, list] of Object.entries(isa.categories)) {
    for (const i of list) out.push({ ...i, category: cat });
  }
  return out;
}

/* ---------- Card ---------- */

function InstructionCard({
  inst,
  expanded,
  onToggle,
}: {
  inst: FlatInstr;
  expanded: boolean;
  onToggle: () => void;
}) {
  const tone = CATEGORY_TONE[inst.category] ?? "zinc";
  const pipe = pipeForMnemonic(inst.mnemonic);
  const supportColor = inst.unsupported
    ? "ring-rose-500/30 hover:ring-rose-500/50"
    : "ring-zinc-200 hover:ring-amber-500";

  return (
    <motion.button
      layout
      onClick={onToggle}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className={`group text-left rounded-lg ring-1 bg-white/60 transition relative ${supportColor} ${
        expanded ? "ring-2 ring-amber-500/50" : ""
      }`}
    >
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="mono text-base font-semibold text-zinc-900 leading-none break-all">
              {inst.mnemonic}
            </div>
            <div className="mono text-[11px] text-zinc-500 mt-1.5">
              0x{inst.opcode.toString(16).toUpperCase().padStart(2, "0")} <span className="text-zinc-700">·</span>{" "}
              <span className="text-zinc-600">{inst.opcode}</span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            {inst.unsupported ? (
              <span className="inline-flex items-center gap-1 text-[9px] mono uppercase tracking-wider text-rose-700/90 ring-1 ring-rose-500/30 bg-rose-500/10 rounded-full px-1.5 py-0.5">
                <AlertTriangle size={9} /> unsup
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[9px] mono uppercase tracking-wider text-emerald-300/90 ring-1 ring-emerald-500/30 bg-emerald-500/10 rounded-full px-1.5 py-0.5">
                <CheckCircle2 size={9} /> ok
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 mt-3">
          <Pill tone={tone}>{inst.category}</Pill>
          <span className="text-[10px] mono text-zinc-500">
            args: <code className="text-zinc-700">{inst.arg_count}</code>
          </span>
          <ChevronDown
            size={14}
            className={`text-zinc-600 group-hover:text-zinc-600 transition ${expanded ? "rotate-180" : ""}`}
          />
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3 pt-1 border-t border-zinc-200 mt-1">
              <div className="flex items-center gap-2 mb-2 mt-1.5">
                <Cpu size={11} className="text-amber-700" />
                <span className="text-[10px] mono uppercase tracking-wider text-zinc-500">Pipe owner</span>
                <Pill tone={pipe.tone}>{pipe.pipe}</Pill>
              </div>
              <p className="text-[11px] text-zinc-600 leading-relaxed">{pipe.note}</p>

              {inst.arg_fields.length > 0 ? (
                <div className="mt-3">
                  <div className="text-[10px] mono uppercase tracking-wider text-zinc-500 mb-1.5">
                    Arg fields · {inst.arg_fields.length}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {inst.arg_fields.map((f) => (
                      <code
                        key={f}
                        className="mono text-[10px] text-zinc-700 bg-stone-100/80 ring-1 ring-zinc-200 rounded px-1.5 py-0.5"
                      >
                        {f}
                      </code>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-3 text-[10px] mono text-zinc-600 italic">no decoded arg fields</div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

/* ---------- Stacked bar chart by category ---------- */

function CategoryBars({ items }: { items: FlatInstr[] }) {
  const buckets = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of items) map.set(i.category, (map.get(i.category) ?? 0) + 1);
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [items]);
  const max = Math.max(1, ...buckets.map(([, n]) => n));

  return (
    <div className="space-y-1.5">
      {buckets.map(([cat, n]) => {
        const pct = (n / max) * 100;
        return (
          <div key={cat} className="text-[11px]">
            <div className="flex items-center justify-between mb-0.5">
              <span className="mono text-zinc-700">{cat}</span>
              <span className="mono text-zinc-500">{n}</span>
            </div>
            <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden">
              <motion.div
                key={`${cat}-${n}`}
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                className={`h-full rounded-full ${CATEGORY_BAR_COLOR[cat] ?? "bg-zinc-600"}`}
              />
            </div>
          </div>
        );
      })}
      {buckets.length === 0 && (
        <div className="text-[11px] text-zinc-500 italic">no instructions match the current filter</div>
      )}
    </div>
  );
}

/* ============================================================
 * Page
 * ============================================================ */

export default function IsaPage() {
  const all = useMemo(flattenIsa, []);
  const categoryKeys = useMemo(() => Object.keys(isa.categories), []);

  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showUnsupported, setShowUnsupported] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  function toggleCategory(c: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  }

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    return all.filter((i) => {
      if (!showUnsupported && i.unsupported) return false;
      if (selected.size > 0 && !selected.has(i.category)) return false;
      if (q && !i.mnemonic.toUpperCase().includes(q)) return false;
      return true;
    });
  }, [all, query, selected, showUnsupported]);

  const filteredSupported = useMemo(() => filtered.filter((i) => !i.unsupported).length, [filtered]);
  const filteredUnsupported = filtered.length - filteredSupported;

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-12 space-y-10">
      {/* Hero */}
      <section>
        <SectionTitle
          eyebrow="05 · isa"
          title={
            <>
              Tensix ISA · <span className="text-amber-700">{isa.total_instructions}</span> instructions
            </>
          }
          blurb={
            <>
              Every Tensix opcode decoded from <SrcRef path="data/bh/tensix_isa.json" /> &mdash; the source of truth that ttsim
              uses to dispatch macro-ops through the three pipes. Click any card to inspect arg fields and which Tensix pipe
              likely owns it.
            </>
          }
        />
        <div className="grid grid-cols-3 gap-6 pt-2">
          <Stat value={isa.total_instructions} label="Total instructions" tone="amber" />
          <Stat value={isa.supported} label="Supported in BH sim" tone="teal" />
          <Stat value={isa.unsupported} label="Unsupported / unimpl" tone="violet" />
        </div>
      </section>

      {/* Filters + grid */}
      <section className="grid lg:grid-cols-[1fr_320px] gap-6">
        <div>
          {/* Filters bar */}
          <div className="rounded-xl border border-zinc-200 bg-gradient-to-b from-white to-stone-50 p-4 mb-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search mnemonic, e.g. SFP, UNPACR, MOP..."
                  className="w-full mono text-sm bg-white/70 ring-1 ring-zinc-200 focus:ring-amber-500 focus:outline-none rounded-md pl-9 pr-9 py-2 text-zinc-900 placeholder:text-zinc-600"
                />
                {query && (
                  <button
                    onClick={() => setQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-800"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showUnsupported}
                  onChange={(e) => setShowUnsupported(e.target.checked)}
                  className="accent-amber-500"
                />
                Show unsupported
              </label>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {categoryKeys.map((c) => {
                const isOn = selected.has(c);
                const tone = CATEGORY_TONE[c] ?? "zinc";
                return (
                  <button
                    key={c}
                    onClick={() => toggleCategory(c)}
                    className={`text-[11px] mono uppercase tracking-wider px-2.5 py-1 rounded-full ring-1 transition ${
                      isOn
                        ? tone === "amber"
                          ? "bg-amber-500/20 ring-amber-500/50 text-amber-800"
                          : tone === "teal"
                          ? "bg-teal-500/20 ring-teal-500/50 text-teal-800"
                          : tone === "violet"
                          ? "bg-violet-100 ring-violet-500/50 text-violet-800"
                          : tone === "rose"
                          ? "bg-rose-500/20 ring-rose-500/50 text-rose-200"
                          : tone === "sky"
                          ? "bg-sky-500/20 ring-sky-500/50 text-sky-200"
                          : "bg-zinc-200/50 ring-zinc-600 text-zinc-800"
                        : "ring-zinc-200 text-zinc-600 hover:text-zinc-800 hover:ring-zinc-300"
                    }`}
                  >
                    {c} <span className="opacity-60">· {isa.categories[c].length}</span>
                  </button>
                );
              })}
              {selected.size > 0 && (
                <button
                  onClick={() => setSelected(new Set())}
                  className="text-[11px] mono px-2.5 py-1 rounded-full ring-1 ring-zinc-200 text-zinc-500 hover:text-zinc-800"
                >
                  clear
                </button>
              )}
            </div>
          </div>

          {/* Result count */}
          <div className="flex items-center justify-between mb-3 text-[11px] mono text-zinc-500">
            <span>
              <code className="text-amber-700">{filtered.length}</code> of{" "}
              <code className="text-zinc-700">{all.length}</code> shown
            </span>
            <span>click a card to expand</span>
          </div>

          {/* Grid */}
          <motion.div
            layout
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5"
          >
            <AnimatePresence mode="popLayout">
              {filtered.map((i) => {
                const id = `${i.category}-${i.mnemonic}-${i.opcode}`;
                return (
                  <InstructionCard
                    key={id}
                    inst={i}
                    expanded={expanded === id}
                    onToggle={() => setExpanded((cur) => (cur === id ? null : id))}
                  />
                );
              })}
            </AnimatePresence>
          </motion.div>

          {filtered.length === 0 && (
            <div className="rounded-lg ring-1 ring-zinc-200 bg-white/40 p-8 text-center text-sm text-zinc-500">
              No instructions match. Try clearing filters.
            </div>
          )}
        </div>

        {/* Side rail */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-zinc-200 bg-gradient-to-b from-white to-stone-50 p-4 lg:sticky lg:top-20">
            <div className="text-[10px] mono uppercase tracking-wider text-amber-700 mb-1">live filter</div>
            <div className="text-xs text-zinc-600 leading-relaxed mb-3">
              {query || selected.size > 0 || !showUnsupported ? (
                <>
                  {filtered.length} match{filtered.length === 1 ? "" : "es"}{" "}
                  {query && (
                    <>
                      for &ldquo;<code className="mono text-amber-700">{query}</code>&rdquo;
                    </>
                  )}
                </>
              ) : (
                <>Showing all {all.length} instructions.</>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="rounded-md ring-1 ring-emerald-500/30 bg-emerald-500/5 p-2">
                <div className="text-[10px] mono uppercase tracking-wider text-emerald-300/80">supported</div>
                <div className="mono text-lg font-bold text-emerald-200 mt-0.5">{filteredSupported}</div>
              </div>
              <div className="rounded-md ring-1 ring-rose-500/30 bg-rose-500/5 p-2">
                <div className="text-[10px] mono uppercase tracking-wider text-rose-700/80">unsupported</div>
                <div className="mono text-lg font-bold text-rose-200 mt-0.5">{filteredUnsupported}</div>
              </div>
            </div>

            <div className="border-t border-zinc-200 pt-3">
              <div className="text-[10px] mono uppercase tracking-wider text-zinc-500 mb-2">
                Breakdown by category
              </div>
              <CategoryBars items={filtered} />
            </div>
          </div>
        </aside>
      </section>

      {/* Footer: reading the ISA */}
      <section>
        <Panel
          eyebrow="reading the isa"
          title="Bit ranges, arg fields, and the source of truth"
          right={<FileText size={12} className="text-amber-700" />}
        >
          <div className="grid md:grid-cols-3 gap-4 text-sm text-zinc-700">
            <div>
              <div className="mono text-[11px] uppercase tracking-wider text-zinc-500 mb-1.5">Bit ranges</div>
              <p className="leading-relaxed text-[13px]">
                In <code className="mono text-amber-700">tensix_isa.json</code>, an arg field carries a bit range like{" "}
                <code className="mono text-amber-700">&quot;9:0&quot;</code>. The format is{" "}
                <code className="mono">hi:lo</code> &mdash; the field occupies bits <code className="mono">lo</code>{" "}
                through <code className="mono">hi</code> (inclusive) of the 32-bit instruction word. So
                <code className="mono text-amber-700"> &quot;9:0&quot;</code> = the low 10 bits.
              </p>
            </div>
            <div>
              <div className="mono text-[11px] uppercase tracking-wider text-zinc-500 mb-1.5">Instruction layout</div>
              <p className="leading-relaxed text-[13px]">
                The top 8 bits <code className="mono text-amber-700">[31:24]</code> hold the opcode (the value shown on
                each card). The remaining <code className="mono">[23:0]</code> are sliced into named arg fields,
                listed when you expand a card.
              </p>
            </div>
            <div>
              <div className="mono text-[11px] uppercase tracking-wider text-zinc-500 mb-1.5">Pipe ownership</div>
              <p className="leading-relaxed text-[13px]">
                The pipe shown when you expand a card is a heuristic from the mnemonic prefix &mdash;
                <code className="mono text-violet-700"> SFP*</code> → SFPU,{" "}
                <code className="mono text-teal-700">UNPACR</code> → UNPACK,{" "}
                <code className="mono text-teal-700">PACR</code> → PACK,{" "}
                <code className="mono text-rose-700">SEM/MUTEX/STALL</code> cross all three.
              </p>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-zinc-200 flex flex-wrap items-center gap-2 text-[11px] mono text-zinc-500">
            <ChevronRight size={11} />
            Source of truth: <SrcRef path="data/bh/tensix_isa.json" />
            <span className="w-1 h-1 rounded-full bg-zinc-200" />
            <span>derived by analysis agents into <code className="text-zinc-700">analysis/isa_index.json</code></span>
          </div>
        </Panel>
      </section>
    </div>
  );
}
