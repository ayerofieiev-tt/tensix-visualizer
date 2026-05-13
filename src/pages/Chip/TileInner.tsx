import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { chip, fabric, riscv, tensix, TileKind } from "@/data";

/** Mini-diagram showing what's inside the selected tile kind. */
export default function TileInner({ kind }: { kind: TileKind }) {
  switch (kind) {
    case "tensix":
      return <TensixInner />;
    case "ethernet":
      return <EthernetInner />;
    case "dram":
      return <DramInner />;
    case "pcie":
      return <PcieInner />;
    default:
      return null;
  }
}

/* -------------------- T-tile -------------------- */

function TensixInner() {
  const cores = riscv.cores_per_t_tile;
  const sramKb = fabric.sram.per_t_tile_kb;
  const pipes = tensix.pipes;

  // Ordered 5 cores around the engine. BRISC top, NCRISC bottom; T0/T1/T2 down the side.
  const coreOrder = ["BRISC", "TRISC0", "TRISC1", "TRISC2", "NCRISC"];
  const ordered = coreOrder
    .map((id) => cores.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => !!c);

  return (
    <div className="rounded-lg border border-zinc-200 bg-stone-50 p-3">
      <div className="grid grid-cols-[1fr_1.4fr] gap-3">
        {/* Left column: 5 RISC-V pills stacked */}
        <div className="space-y-1.5">
          {ordered.map((c, i) => (
            <motion.div
              key={c.id}
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04 }}
              className="flex items-center justify-between px-2 py-1.5 rounded-md bg-gradient-to-r from-amber-500/10 to-amber-500/0 ring-1 ring-amber-300"
            >
              <span className="mono text-[10.5px] text-amber-800 font-semibold">{c.id}</span>
              <span className="mono text-[9.5px] text-zinc-500">{c.local_mem_kb} KB</span>
            </motion.div>
          ))}
        </div>

        {/* Right column: Tensix engine block + pipes */}
        <div className="space-y-2">
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-md ring-1 ring-teal-500/30 bg-teal-100 p-2"
          >
            <div className="text-[10px] mono uppercase tracking-wider text-teal-700/80 mb-1">Tensix engine</div>
            <div className="grid grid-cols-3 gap-1">
              {pipes.map((p, i) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.05 + i * 0.04 }}
                  className="rounded-sm bg-teal-500/15 ring-1 ring-teal-400/30 px-1.5 py-1.5 text-center"
                >
                  <div className="mono text-[9px] text-teal-800/80">pipe {p.id}</div>
                  <div className="mono text-[10px] font-semibold text-teal-100">{p.name}</div>
                </motion.div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 text-[9.5px] mono text-teal-100/80">
              <SubBlock label="FPU">
                {tensix.fpu.src_a.rows} × {tensix.fpu.src_a.cells_per_row}
              </SubBlock>
              <SubBlock label="Dst">
                {tensix.fpu.dst.rows} × {tensix.fpu.dst.cells_per_row}
              </SubBlock>
              <SubBlock label="SFPU LRegs">
                {tensix.sfpu.lregs.count} × {tensix.sfpu.lregs.lanes}
              </SubBlock>
              <SubBlock label="Fidelity">{tensix.fpu.fidelity_levels.length} levels</SubBlock>
            </div>
          </motion.div>

          {/* SRAM bar */}
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="rounded-md ring-1 ring-amber-400 bg-amber-100 px-2 py-1.5 flex items-center justify-between"
          >
            <div>
              <div className="text-[10px] mono uppercase tracking-wider text-amber-700">L1 SRAM</div>
              <div className="text-[10.5px] text-amber-100 mono font-semibold">{sramKb} KB</div>
            </div>
            <SramBar fraction={sramKb / 2048} tint="amber" />
          </motion.div>
        </div>
      </div>
    </div>
  );
}

function SubBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-sm bg-white/40 px-1.5 py-1 flex flex-col items-start">
      <span className="text-zinc-500 text-[8.5px] uppercase tracking-wider">{label}</span>
      <span>{children}</span>
    </div>
  );
}

/* -------------------- E-tile -------------------- */

function EthernetInner() {
  const cores = riscv.cores_per_e_tile;
  const sramKb = fabric.sram.per_e_tile_kb;
  const queues = (fabric.ethernet?.tx_rx_queues_per_tile as number | undefined) ?? 3;

  return (
    <div className="rounded-lg border border-zinc-200 bg-stone-50 p-3">
      <div className="grid grid-cols-[1fr_1.4fr] gap-3">
        <div className="space-y-1.5">
          {cores.map((c, i) => (
            <motion.div
              key={c.id}
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04 }}
              className="px-2 py-1.5 rounded-md bg-gradient-to-r from-violet-500/10 to-violet-500/0 ring-1 ring-violet-500/25"
            >
              <div className="mono text-[10.5px] text-violet-800 font-semibold leading-tight">
                {c.id.replace(/\s*\([^)]*\)/, "")}
              </div>
              <div className="mono text-[9px] text-zinc-500">{c.local_mem_kb} KB local</div>
            </motion.div>
          ))}
        </div>

        <div className="space-y-2">
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-md ring-1 ring-violet-300 bg-violet-100 p-2"
          >
            <div className="text-[10px] mono uppercase tracking-wider text-violet-700 mb-1">MAC queues</div>
            <div className="grid grid-cols-3 gap-1">
              {Array.from({ length: queues }).map((_, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.05 + i * 0.04 }}
                  className="rounded-sm bg-violet-500/15 ring-1 ring-violet-400/30 px-1.5 py-1.5 text-center"
                >
                  <div className="mono text-[9px] text-violet-800/80">queue {i}</div>
                  <div className="mono text-[10px] font-semibold text-violet-100">TX/RX</div>
                </motion.div>
              ))}
            </div>
            <div className="mt-2 text-[9.5px] mono text-violet-100/80 flex items-center justify-between">
              <span>TX header table</span>
              <span className="text-violet-800">
                {(fabric.ethernet?.tx_header_table_entries as number | undefined) ?? 10} entries
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="rounded-md ring-1 ring-amber-400 bg-amber-100 px-2 py-1.5 flex items-center justify-between"
          >
            <div>
              <div className="text-[10px] mono uppercase tracking-wider text-amber-700">ETH SRAM</div>
              <div className="text-[10.5px] text-amber-100 mono font-semibold">{sramKb} KB</div>
            </div>
            <SramBar fraction={sramKb / 2048} tint="amber" />
          </motion.div>
        </div>
      </div>
    </div>
  );
}

/* -------------------- DRAM -------------------- */

function DramInner() {
  const dram = fabric.dram;
  const channelGb = dram.channel_size_gb;
  const totalGb = dram.total_gb;

  // Memory bar with vertical "DDR ranks" for visual flair.
  const banks = 8;
  return (
    <div className="rounded-lg border border-zinc-200 bg-stone-50 p-3">
      <div className="flex gap-3 items-stretch">
        {/* Tall memory bar */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative w-16 rounded-md ring-1 ring-amber-500 bg-gradient-to-b from-amber-500/15 to-amber-500/30 overflow-hidden flex flex-col"
        >
          <div className="absolute inset-0 flex flex-col">
            {Array.from({ length: banks }).map((_, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.1 + i * 0.04 }}
                className="flex-1 border-b border-amber-300/15 last:border-0"
              />
            ))}
          </div>
          <div className="relative z-10 mt-auto mb-2 mx-auto">
            <div className="text-amber-100 mono text-base font-bold leading-none">{channelGb}</div>
            <div className="text-amber-800/70 mono text-[9px] text-center mt-0.5">GB</div>
          </div>
          <div className="absolute top-1.5 left-0 right-0 text-center text-amber-700 mono text-[9px] uppercase tracking-wider">
            GDDR
          </div>
        </motion.div>

        <div className="flex-1 space-y-1.5">
          <StatRow label="Channel" value={`${channelGb} GB`} />
          <StatRow label="Channels on chip" value={String(dram.channels)} />
          <StatRow label="Chip total" value={`${totalGb} GB`} />
          <StatRow label="NOC endpoints" value={`3 per channel`} />
          <div className="mt-2 text-[10.5px] text-zinc-600 leading-snug">
            Each channel surfaces at 3 separate NOC coordinates — the simulator aliases them to one backing buffer.
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------- PCIe -------------------- */

type PciBar = { name: string; size_mb?: number; size_gb?: number; purpose?: string };
type PciInterface = {
  vendor_id?: string;
  device_id?: string;
  bars?: PciBar[];
};

function PcieInner() {
  // BARs from chip.pci_interface if present; else fall back to a simple host-link.
  const pci = chip.pci_interface as unknown as PciInterface | undefined;
  const bars: PciBar[] = pci?.bars ?? [];

  return (
    <div className="rounded-lg border border-zinc-200 bg-stone-50 p-3">
      <div className="flex items-center gap-2 mb-2">
        <span className="mono text-[10px] uppercase tracking-wider text-pink-300/80">PCIe controller</span>
        {pci?.vendor_id && pci?.device_id && (
          <span className="mono text-[9.5px] text-zinc-500">
            VID {pci.vendor_id} · DID {pci.device_id}
          </span>
        )}
      </div>

      {bars.length > 0 ? (
        <div className="grid grid-cols-3 gap-2">
          {bars.map((bar, i) => {
            const size = bar.size_gb != null ? `${bar.size_gb} GB` : `${bar.size_mb ?? "?"} MB`;
            return (
              <motion.div
                key={bar.name}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="rounded-md ring-1 ring-pink-500/30 bg-pink-500/10 p-2 text-center"
              >
                <div className="mono text-[10.5px] font-semibold text-pink-100">{bar.name}</div>
                <div className="mono text-[9.5px] text-pink-200/80 mt-0.5">{size}</div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <HostLinkSimple />
      )}

      {/* The single chip-host link visual */}
      <div className="mt-3 flex items-center gap-2 text-[10.5px] text-zinc-600 mono">
        <span className="rounded-sm bg-pink-500/20 ring-1 ring-pink-500/40 px-1.5 py-0.5 text-pink-100">CHIP</span>
        <DottedLink />
        <span className="rounded-sm bg-zinc-200/40 ring-1 ring-zinc-600/40 px-1.5 py-0.5 text-zinc-800">HOST</span>
        <span className="ml-auto text-zinc-500">DMA via libttsim</span>
      </div>
    </div>
  );
}

function HostLinkSimple() {
  const [px, py] = chip.tile_grid.pcie_coord_xy;
  return (
    <div className="rounded-md ring-1 ring-pink-500/30 bg-pink-500/10 p-3 text-center">
      <div className="mono text-[10.5px] font-semibold text-pink-100">Host MMIO + DMA</div>
      <div className="mono text-[9.5px] text-pink-200/80 mt-1">PCIE @ NOC ({px}, {py})</div>
    </div>
  );
}

function DottedLink() {
  return (
    <svg viewBox="0 0 100 8" className="flex-1 h-2">
      <line
        x1="0"
        y1="4"
        x2="100"
        y2="4"
        stroke="currentColor"
        className="text-pink-400/60 flow-dash"
        strokeWidth={1.5}
      />
    </svg>
  );
}

/* -------------------- Shared bits -------------------- */

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1 border-b border-zinc-100/60 last:border-0 text-[11.5px]">
      <span className="text-zinc-500">{label}</span>
      <span className="mono text-amber-800">{value}</span>
    </div>
  );
}

function SramBar({ fraction, tint }: { fraction: number; tint: "amber" | "teal" }) {
  const clamped = Math.max(0.05, Math.min(1, fraction));
  const tone = tint === "amber" ? "bg-amber-500" : "bg-teal-400";
  return (
    <div className="w-20 h-2 rounded-full bg-zinc-100/80 overflow-hidden">
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${clamped * 100}%` }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className={`h-full ${tone}`}
      />
    </div>
  );
}
