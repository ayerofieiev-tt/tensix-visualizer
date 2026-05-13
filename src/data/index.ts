// Re-exports the four analysis JSON blobs so pages can import strongly-typed data
// without touching the analysis/ folder layout directly. The analysis files are
// produced by exploration agents reading the ttsim source.

import chipRaw from "@analysis/01_chip.json";
import tensixRaw from "@analysis/02_tensix.json";
import riscvRaw from "@analysis/03_riscv.json";
import fabricRaw from "@analysis/04_fabric.json";
import isaRaw from "@analysis/isa_index.json";

export type TileKind = "tensix" | "ethernet" | "dram" | "pcie" | "empty";

export interface TileInfo {
  kind: string;
  label: string;
  purpose: string;
  count: number;
  sram_kb?: number;
  rv32_cores?: number;
  rv64_cores?: number;
  tensix_engines?: number;
  capacity_gb?: number;
  source_refs?: string[];
  [k: string]: unknown;
}

export interface ChipData {
  chip: string;
  tt_version: number;
  tile_counts: Record<string, number>;
  tiles: TileInfo[];
  tile_grid: {
    shape_xy: [number, number];
    description: string;
    tensix_x_columns: number[];
    tensix_y_rows: number[];
    ethernet_y_row: number;
    dram_x_columns: number[];
    pcie_coord_xy: [number, number];
    source_refs?: string[];
  };
  noc_summary: Record<string, unknown>;
  memory_summary: Record<string, unknown>;
  pci_interface?: Record<string, unknown>;
  boot_flow: string[];
  global_resources?: unknown;
  clock_domains?: unknown;
  open_questions: string[];
}

export interface TensixPipe {
  id: number;
  name: string;
  thread: number;
  fifo_depth: number;
  role: string;
  key_instructions: string[];
}

export interface TensixData {
  chip: string;
  pipes: TensixPipe[];
  pipe_dispatch?: unknown;
  fpu: {
    src_a: { banks: number; rows: number; cells_per_row: number; bits_per_cell: number };
    src_b: { banks: number; rows: number; cells_per_row: number; bits_per_cell: number };
    dst: { rows: number; cells_per_row: number; bits_per_cell: number; dst_32bit_mode?: boolean };
    fidelity_levels: (string | number)[];
    matrix_op_examples?: string[];
    [k: string]: unknown;
  };
  sfpu: {
    lregs: { count: number; usable?: number; lanes: number; bits_per_lane: number };
    key_instructions: string[];
    [k: string]: unknown;
  };
  mop_replay: Record<string, unknown>;
  sync: Record<string, unknown>;
  addr_counters: Record<string, unknown>;
  isa_categories: string[];
  instruction_count_bh: number;
  open_questions: string[];
  [k: string]: unknown;
}

export interface RiscvCore {
  id: string;
  rv32_id?: number;
  role: string;
  local_mem_kb: number;
  isa?: string;
  tensix_pipe?: number | null;
  noc?: string;
  notes?: string;
  [k: string]: unknown;
}

export interface RiscvData {
  chip: string;
  summary?: Record<string, unknown>;
  cores_per_t_tile: RiscvCore[];
  cores_per_e_tile: RiscvCore[];
  isa_extensions: { base: string; fp?: boolean; compressed?: boolean; custom_tensix?: boolean; details?: string };
  reset_flow: string[];
  open_questions: string[];
  [k: string]: unknown;
}

export interface FabricData {
  noc: {
    instances: number;
    link_width_bits: number;
    max_packet_bytes: number;
    cmd_bufs_per_tile_per_noc: number;
    transaction_ids: number;
    overlay_streams_per_tensix_tile: number;
    overlay_streams_per_eth_tile: number;
    address_fields: string[];
    [k: string]: unknown;
  };
  dram: { channels: number; channel_size_gb: number; total_gb: number; [k: string]: unknown };
  sram: { per_t_tile_kb: number; per_e_tile_kb: number; per_core_local_kb: Record<string, number> };
  ethernet: Record<string, unknown>;
  host_interface: Record<string, unknown>;
  memory_hierarchy_levels: Array<{ level: string; size_per: string; scope: string; [k: string]: unknown }>;
  open_questions: string[];
}

export interface IsaInstruction {
  mnemonic: string;
  opcode: number;
  unsupported: boolean;
  arg_count: number;
  arg_fields: string[];
}
export interface IsaData {
  chip: string;
  total_instructions: number;
  supported: number;
  unsupported: number;
  categories: Record<string, IsaInstruction[]>;
}

export const chip = chipRaw as unknown as ChipData;
export const tensix = tensixRaw as unknown as TensixData;
export const riscv = riscvRaw as unknown as RiscvData;
export const fabric = fabricRaw as unknown as FabricData;
export const isa = isaRaw as unknown as IsaData;

/* ---------- Derived helpers ---------- */

export function getTileKindAt(x: number, y: number): TileKind {
  const g = chip.tile_grid;
  if (x === g.pcie_coord_xy[0] && y === g.pcie_coord_xy[1]) return "pcie";
  if (g.dram_x_columns.includes(x) && y >= 2 && y <= 11) return "dram";
  if (y === g.ethernet_y_row && g.tensix_x_columns.includes(x)) return "ethernet";
  if (g.tensix_x_columns.includes(x) && g.tensix_y_rows.includes(y)) return "tensix";
  return "empty";
}

export function tileInfoForKind(kind: TileKind): TileInfo | null {
  if (kind === "empty") return null;
  return chip.tiles.find((t) => t.kind === kind) ?? null;
}
