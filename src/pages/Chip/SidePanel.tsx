import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import {
  chip,
  fabric,
  riscv,
  tensix,
  tileInfoForKind,
  TileKind,
  TileInfo,
} from "@/data";
import { Panel, Pill, SrcRef } from "@/components/ui";
import { TILE_COLORS } from "./FloorPlan";
import TileInner from "./TileInner";
import type { SelectedTile } from "./index";

export default function SidePanel({
  selected,
  onClear,
  kindCounts,
}: {
  selected: SelectedTile;
  onClear: () => void;
  kindCounts: Record<TileKind, number>;
}) {
  return (
    <AnimatePresence mode="wait">
      {selected ? (
        <motion.div
          key={`sel-${selected.x}-${selected.y}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
        >
          <SelectionDetail selected={selected} onClear={onClear} />
        </motion.div>
      ) : (
        <motion.div
          key="default"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
        >
          <DefaultSummary kindCounts={kindCounts} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* -------------------- Default state -------------------- */

function DefaultSummary({ kindCounts }: { kindCounts: Record<TileKind, number> }) {
  const kinds: TileKind[] = ["tensix", "ethernet", "dram", "pcie"];
  return (
    <Panel eyebrow="legend" title="Tile kinds at a glance">
      <p className="text-[12.5px] text-zinc-600 mb-4">
        Click any tile in the floor plan to inspect what the simulator models inside it. Coordinates are 6-bit X and
        6-bit Y, packed as <code className="mono text-amber-700">x | (y &lt;&lt; 6)</code>.
      </p>
      <div className="space-y-2">
        {kinds.map((k) => {
          const info = tileInfoForKind(k);
          const col = TILE_COLORS[k];
          if (!info) return null;
          return (
            <div
              key={k}
              className="flex items-start gap-3 p-2.5 rounded-lg bg-stone-100 border border-zinc-200"
            >
              <div
                className={`shrink-0 w-9 h-9 rounded-md ring-1 flex items-center justify-center mono font-bold ${col.swatch} text-zinc-950`}
              >
                {col.glyph}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <div className="text-[13px] font-semibold text-zinc-900">{info.label}</div>
                  <Pill tone="zinc">{kindCounts[k]} on grid</Pill>
                </div>
                <div className="text-[11.5px] text-zinc-500 leading-snug mt-0.5 line-clamp-2">{info.purpose}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 pt-3 border-t border-zinc-200/70 text-[11px] text-zinc-500 mono">
        DRAM appears at 3 NOC endpoints per channel, so {chip.tile_counts.dram} channels show up as{" "}
        {kindCounts.dram} cells on the grid.
      </div>
    </Panel>
  );
}

/* -------------------- Selection detail -------------------- */

function SelectionDetail({ selected, onClear }: { selected: NonNullable<SelectedTile>; onClear: () => void }) {
  const info = tileInfoForKind(selected.kind);
  const col = TILE_COLORS[selected.kind];

  return (
    <Panel
      eyebrow={`(${selected.x}, ${selected.y}) · NOC coord`}
      title={info?.label ?? "Reserved"}
      right={
        <button
          onClick={onClear}
          className="text-zinc-500 hover:text-zinc-800 transition flex items-center gap-1"
          aria-label="Clear selection"
        >
          <X size={14} />
        </button>
      }
    >
      <div className="flex items-center gap-2 mb-3">
        <span
          className={`inline-flex items-center gap-1 w-7 h-7 rounded-md ring-1 mono font-bold justify-center ${col.swatch} text-zinc-950`}
        >
          {col.glyph}
        </span>
        <Pill tone={pillToneFor(selected.kind)}>{col.name}</Pill>
        {info?.count != null && <Pill tone="zinc">{info.count} on chip</Pill>}
      </div>

      {info ? (
        <>
          <p className="text-[12.5px] text-zinc-700 leading-relaxed">{info.purpose}</p>

          {/* Spec readout */}
          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
            <SpecRows info={info} kind={selected.kind} />
          </div>

          {/* What's inside diagram */}
          <div className="mt-5">
            <div className="text-[10px] uppercase tracking-[0.22em] text-amber-700 mono mb-2">
              what&apos;s inside
            </div>
            <TileInner kind={selected.kind} />
          </div>

          {/* Source refs */}
          {info.source_refs && info.source_refs.length > 0 && (
            <div className="mt-5 pt-3 border-t border-zinc-200/70">
              <div className="text-[10px] uppercase tracking-[0.22em] text-zinc-500 mono mb-1.5">source</div>
              <ul className="space-y-1">
                {info.source_refs.map((s, i) => (
                  <li key={i}>
                    <SrcRef path={s} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <ReservedHelp x={selected.x} y={selected.y} />
      )}
    </Panel>
  );
}

function ReservedHelp({ x, y }: { x: number; y: number }) {
  return (
    <p className="text-[12.5px] text-zinc-600">
      No tile is mapped to ({x}, {y}). On Blackhole the only inhabited rows are <code className="mono text-amber-700">y=0</code>{" "}
      (PCIe), <code className="mono text-amber-700">y=1</code> (Ethernet), and{" "}
      <code className="mono text-amber-700">y=2..11</code> (Tensix/DRAM). Empty cells are reserved by the floor plan
      and not modelled in the simulator.
    </p>
  );
}

/* -------------------- Spec rows per kind -------------------- */

/** Pull a numeric field off an object-shaped record with a safe fallback. */
function numField(obj: Record<string, unknown> | undefined, key: string, fallback: number): number {
  const v = obj?.[key];
  return typeof v === "number" ? v : fallback;
}
function strArrField(obj: Record<string, unknown>, key: string): string[] | null {
  const v = obj[key];
  return Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : null;
}

function SpecRows({ info, kind }: { info: TileInfo; kind: TileKind }) {
  // Each row is a label/value pair, rendered into the parent grid-cols-2 grid.
  switch (kind) {
    case "tensix":
      return (
        <>
          <Row label="L1 SRAM" value={`${info.sram_kb ?? 0} KB`} />
          <Row label="Tensix engines" value={String(info.tensix_engines ?? 1)} />
          <Row label="RV32 cores" value={String(info.rv32_cores ?? riscv.cores_per_t_tile.length)} />
          <Row
            label="Cores"
            value={strArrField(info as Record<string, unknown>, "rv32_roles")?.join(" · ") ?? "BRISC · TRISC0..2 · NCRISC"}
            full
          />
          <Row label="Pipes (inst FIFOs)" value={`${tensix.pipes.length} × ${tensix.pipes[0]?.fifo_depth ?? 512}`} />
        </>
      );
    case "ethernet": {
      const eth = fabric.ethernet as Record<string, unknown>;
      const queues = numField(info as Record<string, unknown>, "tx_rx_queues", numField(eth, "tx_rx_queues_per_tile", 3));
      const headers = numField(info as Record<string, unknown>, "tx_header_table_entries", numField(eth, "tx_header_table_entries", 10));
      const localMem = numField(info as Record<string, unknown>, "local_mem_kb", 8);
      return (
        <>
          <Row label="L1 SRAM" value={`${info.sram_kb ?? 0} KB`} />
          <Row label="ERISC cores" value={String(info.rv32_cores ?? riscv.cores_per_e_tile.length)} />
          <Row label="TX/RX queues" value={String(queues)} />
          <Row label="TX header table" value={`${headers} entries`} />
          <Row label="Local mem / core" value={`${localMem} KB`} />
        </>
      );
    }
    case "dram": {
      const cap = info.capacity_gb ?? fabric.dram.channel_size_gb;
      return (
        <>
          <Row label="Capacity" value={`${cap} GB`} />
          <Row
            label="NOC endpoints / channel"
            value={String(numField(info as Record<string, unknown>, "noc_endpoints_per_channel", 3))}
          />
          <Row label="Channels on chip" value={String(chip.tile_counts.dram)} />
          <Row label="Total DRAM" value={`${cap * chip.tile_counts.dram} GB`} />
        </>
      );
    }
    case "pcie": {
      const coordRaw = (info as Record<string, unknown>).noc_coord_xy;
      const coord =
        Array.isArray(coordRaw) && coordRaw.length === 2 && typeof coordRaw[0] === "number" && typeof coordRaw[1] === "number"
          ? (coordRaw as [number, number])
          : null;
      return (
        <>
          <Row label="NOC coord" value={coord ? `(${coord[0]}, ${coord[1]})` : `(${chip.tile_grid.pcie_coord_xy[0]}, ${chip.tile_grid.pcie_coord_xy[1]})`} />
          <Row label="Count" value={String(info.count)} />
        </>
      );
    }
    default:
      return null;
  }
}

function Row({ label, value, full }: { label: string; value: string; full?: boolean }) {
  return (
    <>
      <div className={`text-zinc-500 ${full ? "col-span-2" : ""}`}>{label}</div>
      <div className={`text-right text-zinc-800 mono text-[11.5px] ${full ? "col-span-2 text-left mt-0.5 mb-1" : ""}`}>
        {value}
      </div>
    </>
  );
}

function pillToneFor(kind: TileKind): "teal" | "violet" | "amber" | "rose" | "zinc" {
  switch (kind) {
    case "tensix":
      return "teal";
    case "ethernet":
      return "violet";
    case "dram":
      return "amber";
    case "pcie":
      return "rose";
    default:
      return "zinc";
  }
}
