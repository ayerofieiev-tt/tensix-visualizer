/**
 * Scripted walkthrough of a single Metal kernel — from host PCIe write to
 * host PCIe read, with each TRISC issuing instructions to its Tensix pipe.
 *
 * The simulator (ttsim) executes the exact same sequence on the real
 * binaries; this scenario is a *visual* narration of what's happening.
 */

import { Box, fitChip, fitRect, tensixBox, tileBox } from "./world";

/** Which "core" inside a T-tile to highlight (if any). */
export type CoreId = "BRISC" | "TRISC0" | "TRISC1" | "TRISC2" | "NCRISC";

/** Which inside-Tensix region to highlight (if any). */
export type UnitId =
  | "unpack"
  | "math"
  | "pack"
  | "srca"
  | "srcb"
  | "fpu"
  | "dst"
  | "sfpu"
  | "lregs"
  | "sram"
  | "niu";

/** Direction of a packet animation. */
export type PacketLink = "noc0" | "noc1" | "pcie";

export interface Packet {
  from: [number, number];
  to: [number, number];
  via: PacketLink;
  /** Optional override color; otherwise picked from the link kind. */
  color?: string;
  /** Optional caption rendered alongside the packet. */
  label?: string;
}

export type CameraTarget =
  | { kind: "chip" }
  | { kind: "tile"; tile: [number, number] }
  | { kind: "tensix"; tile: [number, number] }
  | { kind: "rect"; vb: Box };

export interface ScenarioStep {
  id: string;
  /** Short headline shown at top of the caption bar. */
  title: string;
  /** Longer one-or-two-sentence narration. */
  caption: string;
  /** Where the camera should fly. */
  camera: CameraTarget;
  /** Tile(s) to glow during this step. */
  highlightTiles?: [number, number][];
  /** Which core(s) inside the active tile to pulse. */
  highlightCore?: CoreId | CoreId[];
  /** Which functional unit inside the active tile to pulse. */
  highlightUnit?: UnitId | UnitId[];
  /** Animated packet(s) traveling across the chip during this step. */
  packets?: Packet[];
  /** Step duration in milliseconds (autoplay). */
  durationMs: number;
}

/**
 * Resolve a CameraTarget into a concrete viewBox. Padding is tuned so the
 * camera comfortably frames the requested region.
 */
export function resolveCamera(t: CameraTarget): Box {
  switch (t.kind) {
    case "chip":
      return fitChip();
    case "tile":
      return fitRect(tileBox(t.tile[0], t.tile[1]), 8);
    case "tensix":
      return fitRect(tensixBox(t.tile[0], t.tile[1]), 4);
    case "rect":
      return t.vb;
  }
}

/* ------------------------------------------------------------------ */
/* Story: a single matmul + activation kernel running on T-tile (3,4) */
/* ------------------------------------------------------------------ */

const WORKER: [number, number] = [3, 4];
const DRAM_NEAR: [number, number] = [0, 5];
const PCIE: [number, number] = [2, 0];

export const STEPS: ScenarioStep[] = [
  {
    id: "host-write",
    title: "1 · Host pushes input to DRAM",
    caption:
      "The host PC writes the input tensor across PCIe. Inside the chip the packet enters the PCIe tile at (2,0) and is forwarded across NOC0 to a DRAM channel on the left column.",
    camera: { kind: "chip" },
    highlightTiles: [PCIE, DRAM_NEAR],
    packets: [{ from: PCIE, to: DRAM_NEAR, via: "pcie", color: "#ec4899", label: "host → DRAM" }],
    durationMs: 4200,
  },
  {
    id: "ncrisc-read",
    title: "2 · NCRISC issues a NOC read",
    caption:
      "On the worker T-tile, NCRISC programs one of its 4 NIU command buffers to read a tile of data from DRAM. The packet hops along NOC0 routers to (3,4).",
    camera: { kind: "chip" },
    highlightTiles: [WORKER, DRAM_NEAR],
    packets: [{ from: DRAM_NEAR, to: WORKER, via: "noc0", label: "NOC read" }],
    durationMs: 4200,
  },
  {
    id: "fly-in",
    title: "3 · Arriving in L1 SRAM",
    caption:
      "The data has landed in the worker tile's 1.5 MB L1 SRAM. Now five baby RISC-V cores will coordinate the math.",
    camera: { kind: "tile", tile: WORKER },
    highlightTiles: [WORKER],
    highlightCore: "NCRISC",
    highlightUnit: "sram",
    durationMs: 4000,
  },
  {
    id: "brisc",
    title: "4 · BRISC kicks off the kernel",
    caption:
      "BRISC, the dispatch core, parses the launch message and brings the three TRISCs out of wait. It can even push a few setup TTIs straight to pipe 0, bypassing the MOP expander.",
    camera: { kind: "tile", tile: WORKER },
    highlightTiles: [WORKER],
    highlightCore: "BRISC",
    durationMs: 3500,
  },
  {
    id: "trisc0-unpack",
    title: "5 · TRISC0 → UNPACK pipe",
    caption:
      "TRISC0 issues UNPACR instructions into pipe 0. The 512-entry UNPACK FIFO fills. Each instruction streams a row from L1 SRAM into a bank of SrcA or SrcB.",
    camera: { kind: "tile", tile: WORKER },
    highlightTiles: [WORKER],
    highlightCore: "TRISC0",
    highlightUnit: ["unpack", "srca", "srcb"],
    durationMs: 4500,
  },
  {
    id: "trisc1-fpu",
    title: "6 · TRISC1 → MATH pipe → FPU",
    caption:
      "TRISC1 issues MVMUL into pipe 1. The FPU's FMA matrix engine multiplies SrcA × SrcB and accumulates into the Dst tile array, 1024 × 16 cells of accumulator state.",
    camera: { kind: "tensix", tile: WORKER },
    highlightTiles: [WORKER],
    highlightCore: "TRISC1",
    highlightUnit: ["math", "fpu", "dst"],
    durationMs: 5000,
  },
  {
    id: "trisc1-sfpu",
    title: "7 · TRISC1 → MATH pipe → SFPU",
    caption:
      "Same TRISC1, same MATH pipe — now an SFPMAD vector op runs across 32 SFPU lanes, applying the activation function element-wise on Dst rows using LRegs as scratch.",
    camera: { kind: "tensix", tile: WORKER },
    highlightTiles: [WORKER],
    highlightCore: "TRISC1",
    highlightUnit: ["sfpu", "lregs", "dst"],
    durationMs: 4500,
  },
  {
    id: "trisc2-pack",
    title: "8 · TRISC2 → PACK pipe",
    caption:
      "TRISC2 issues PACR into pipe 2. The PACK pipe drains the Dst tile array back into L1 SRAM in the requested data format, ready for the next consumer.",
    camera: { kind: "tile", tile: WORKER },
    highlightTiles: [WORKER],
    highlightCore: "TRISC2",
    highlightUnit: ["pack", "dst", "sram"],
    durationMs: 4500,
  },
  {
    id: "noc-write",
    title: "9 · NCRISC writes result back to DRAM",
    caption:
      "NCRISC programs another NIU command buffer to send the result tile across NOC1 to DRAM — using the opposite NoC keeps reads and writes on independent VCs.",
    camera: { kind: "chip" },
    highlightTiles: [WORKER, DRAM_NEAR],
    highlightCore: "NCRISC",
    packets: [{ from: WORKER, to: DRAM_NEAR, via: "noc1", label: "NOC write" }],
    durationMs: 4200,
  },
  {
    id: "host-read",
    title: "10 · Host pulls the result",
    caption:
      "The host PC reads the output tensor back over PCIe — end of one kernel. Multiply this by 140 worker tiles all doing similar tile-wise work to get a sense of Blackhole throughput.",
    camera: { kind: "chip" },
    highlightTiles: [PCIE, DRAM_NEAR],
    packets: [{ from: DRAM_NEAR, to: PCIE, via: "pcie", color: "#ec4899", label: "DRAM → host" }],
    durationMs: 4000,
  },
];
