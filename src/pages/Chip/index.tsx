import { useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  chip,
  fabric,
  riscv,
  getTileKindAt,
  tileInfoForKind,
  TileKind,
} from "@/data";
import { Panel, Pill, Stat, SectionTitle } from "@/components/ui";
import FloorPlan, { TILE_COLORS } from "./FloorPlan";
import SidePanel from "./SidePanel";

export type SelectedTile = {
  x: number;
  y: number;
  kind: TileKind;
} | null;

/** Render the chip floor plan with side-panel drill-down. */
export default function ChipPage() {
  const [w, h] = chip.tile_grid.shape_xy;
  const [selected, setSelected] = useState<SelectedTile>(null);
  const [hovered, setHovered] = useState<SelectedTile>(null);

  // Pre-compute per-kind counts from the grid so we don't hardcode numbers.
  const kindCounts = useMemo(() => {
    const counts: Record<TileKind, number> = {
      tensix: 0,
      ethernet: 0,
      dram: 0,
      pcie: 0,
      empty: 0,
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        counts[getTileKindAt(x, y)] += 1;
      }
    }
    return counts;
  }, [w, h]);

  // Stats derived from the data — never hardcode.
  const tensixInfo = tileInfoForKind("tensix");
  const ethInfo = tileInfoForKind("ethernet");
  const dramInfo = tileInfoForKind("dram");

  const totalCompute = chip.tile_counts.tensix ?? kindCounts.tensix;
  const totalRiscvCores =
    riscv.cores_per_t_tile.length * (chip.tile_counts.tensix ?? kindCounts.tensix) +
    riscv.cores_per_e_tile.length * (chip.tile_counts.ethernet ?? kindCounts.ethernet);
  const totalTensixSramMb =
    Math.round(((tensixInfo?.sram_kb ?? 0) * (chip.tile_counts.tensix ?? 0)) / 1024);
  const totalEthSramMb =
    Math.round(((ethInfo?.sram_kb ?? 0) * (chip.tile_counts.ethernet ?? 0)) / 1024);
  const totalSramMb = totalTensixSramMb + totalEthSramMb;
  const dramTotalGb =
    (dramInfo?.capacity_gb ?? fabric.dram.channel_size_gb) * (chip.tile_counts.dram ?? kindCounts.dram);

  return (
    <div>
      {/* Header */}
      <section className="max-w-[1400px] mx-auto px-6 pt-12 pb-6">
        <SectionTitle
          eyebrow="01 · chip"
          title="The Blackhole floor plan"
          blurb={
            <>
              Blackhole is a {w} &times; {h} grid of tiles arranged on two NOCs. {chip.tile_counts.tensix}{" "}
              Tensix compute tiles do the math; {chip.tile_counts.ethernet} Ethernet tiles glue chips together;{" "}
              {chip.tile_counts.dram} DRAM channels surface {dramTotalGb} GB of memory; and a single PCIe tile talks
              to the host. Click any cell to inspect what the simulator models inside.
            </>
          }
        />

        <div className="flex flex-wrap items-center gap-2 mb-2">
          <Pill tone="amber">grid · {w} &times; {h}</Pill>
          <Pill tone="teal">{kindCounts.tensix} T-tiles</Pill>
          <Pill tone="violet">{kindCounts.ethernet} E-tiles</Pill>
          <Pill tone="amber">{kindCounts.dram} DRAM endpoints · {chip.tile_counts.dram} channels</Pill>
          <Pill tone="rose">{kindCounts.pcie} PCIe</Pill>
        </div>
      </section>

      {/* Floor plan + side panel */}
      <section className="max-w-[1400px] mx-auto px-6 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-6 items-start">
          {/* Floor plan card */}
          <Panel
            eyebrow="floor plan"
            title="Click any tile"
            right={
              <span className="mono">
                {hovered
                  ? `(${hovered.x},${hovered.y}) · ${hovered.kind}`
                  : selected
                  ? `(${selected.x},${selected.y}) · ${selected.kind}`
                  : "hover to inspect"}
              </span>
            }
          >
            <FloorPlan
              selected={selected}
              onSelect={setSelected}
              onHover={setHovered}
            />
            <div className="flex flex-wrap items-center gap-3 mt-4 pt-3 border-t border-zinc-200/70">
              <LegendDot kind="tensix" count={kindCounts.tensix} label="Tensix" />
              <LegendDot kind="ethernet" count={kindCounts.ethernet} label="Ethernet" />
              <LegendDot kind="dram" count={kindCounts.dram} label={`DRAM · ${chip.tile_counts.dram} ch`} />
              <LegendDot kind="pcie" count={kindCounts.pcie} label="PCIe" />
              <LegendDot kind="empty" count={kindCounts.empty} label="reserved" />
              <span className="ml-auto text-[10px] mono uppercase tracking-wider text-zinc-500">
                NOC coords · x = column, y = row
              </span>
            </div>
          </Panel>

          {/* Side panel */}
          <div className="lg:sticky lg:top-20 self-start">
            <SidePanel
              selected={selected}
              onClear={() => setSelected(null)}
              kindCounts={kindCounts}
            />
          </div>
        </div>
      </section>

      {/* Key numbers strip */}
      <section className="border-y border-zinc-100 bg-white/60">
        <div className="max-w-[1400px] mx-auto px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-6">
          <Stat value={totalCompute} label="Tensix compute tiles" tone="teal" />
          <Stat value={totalRiscvCores} label="RISC-V cores · per die" tone="violet" />
          <Stat value={`${totalSramMb} MB`} label="L1 SRAM on chip" tone="amber" />
          <Stat value={`${dramTotalGb} GB`} label={`DRAM · ${chip.tile_counts.dram} channels`} tone="amber" />
        </div>
      </section>

      {/* Boot flow + grid description */}
      <section className="max-w-[1400px] mx-auto px-6 py-12">
        <div className="grid md:grid-cols-2 gap-5">
          <Panel eyebrow="grid layout" title="How tiles sit in the mesh">
            <p className="text-[13px] text-zinc-600 leading-relaxed">
              {chip.tile_grid.description}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-[12px]">
              <Row label="Tensix x columns">
                <code className="mono text-amber-700">{chip.tile_grid.tensix_x_columns.join(", ")}</code>
              </Row>
              <Row label="Tensix y rows">
                <code className="mono text-amber-700">{chip.tile_grid.tensix_y_rows.join(", ")}</code>
              </Row>
              <Row label="Ethernet y row">
                <code className="mono text-amber-700">{chip.tile_grid.ethernet_y_row}</code>
              </Row>
              <Row label="DRAM x columns">
                <code className="mono text-amber-700">{chip.tile_grid.dram_x_columns.join(", ")}</code>
              </Row>
              <Row label="PCIe (x, y)">
                <code className="mono text-amber-700">
                  ({chip.tile_grid.pcie_coord_xy[0]}, {chip.tile_grid.pcie_coord_xy[1]})
                </code>
              </Row>
              <Row label="NOC instances">
                <code className="mono text-amber-700">
                  {fabric.noc.instances} &times; {fabric.noc.link_width_bits}b
                </code>
              </Row>
            </div>
          </Panel>

          <Panel eyebrow="boot" title="From power-on to running kernels">
            <ol className="text-[12.5px] text-zinc-700 space-y-2 list-decimal list-outside ml-4">
              {chip.boot_flow.slice(0, 5).map((step, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, x: -4 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.04 }}
                >
                  {/* Strip parenthetical source refs to keep prose readable. */}
                  {step.replace(/\s*\([^)]*src\/[^)]*\)/g, "")}
                </motion.li>
              ))}
            </ol>
          </Panel>
        </div>
      </section>

      {/* Open questions */}
      <section className="max-w-[1400px] mx-auto px-6 pb-16">
        <Panel eyebrow="caveats" title="What the simulator does NOT model">
          <p className="text-[12px] text-zinc-500 mb-3">
            The floor plan above is reconstructed from <code className="mono text-amber-700">ttsim</code>. These are the
            open questions the simulator itself flags — places where silicon and simulator diverge.
          </p>
          <ul className="grid md:grid-cols-2 gap-x-6 gap-y-2 text-[12.5px] text-zinc-600 list-disc list-outside ml-4">
            {chip.open_questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </Panel>
      </section>

    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 py-1 border-b border-zinc-100/60 last:border-0">
      <span className="text-zinc-500">{label}</span>
      <span>{children}</span>
    </div>
  );
}

function LegendDot({ kind, count, label }: { kind: TileKind; count: number; label: string }) {
  const c = TILE_COLORS[kind];
  return (
    <div className="flex items-center gap-1.5 text-[11px] mono">
      <span className={`inline-block w-3 h-3 rounded-sm ring-1 ${c.swatch}`} />
      <span className="text-zinc-700">{label}</span>
      <span className="text-zinc-500">· {count}</span>
    </div>
  );
}
