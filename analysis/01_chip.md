# Blackhole at the Chip Level

Blackhole (BH) is Tenstorrent's second-generation AI accelerator. Where a CPU has one big core and a GPU has thousands of lanes, Blackhole is a **tile array**: a 2D grid of independent, NOC-addressable blocks. The `ttsim` repo ships a software model of one BH chip. Compile-time configuration lives in `src/config.h:47-80` under `#if TT_VERSION == 1 // BH`. The chip is exactly:

- **140 Tensix tiles** (T-tiles) — compute workhorses.
- **14 Ethernet tiles** (E-tiles) — chip-to-chip links.
- **8 DRAM channels** — 4 GiB each, 32 GiB total.
- **1 PCIE tile** — host interface.

These surface as three globals: `g_t_tiles[140]`, `g_e_tiles[14]`, `g_dram[8]` (`src/sim.cpp:7-9`).

## What lives in each tile?

A **T-tile** (`struct TensixTile`, `src/sim.h:505-589`) couples five RV32 "baby RISC" cores — BRISC, NCRISC, TRISC0/1/2 (`src/config.h:52-57`) — to one Tensix engine and **1.5 MiB of L1 SRAM** (`src/config.h:63`). BRISC/NCRISC each get 8 KiB of local data RAM; TRISCs each get 4 KiB. Baby cores drive the Tensix engine and NOC; the Tensix engine does FPU/SFPU math. Each RV32 is independently held in reset by bits of `SOFT_RESET_0` (`src/tile.cpp:416-453`).

An **E-tile** (`struct EthTile`, `src/sim.h:591-656`) holds **two ERISC RV32 cores**, **512 KiB SRAM**, 3 TX/RX queues, and a 10-entry TX header table (`src/config.h:61-80`). Doubled ERISC and bigger SRAM are BH deltas (WH had 1 ERISC, 256 KiB).

A **DRAM channel** (`src/sim.h:658-660`) is just a pointer; ttsim allocates 4 GiB per channel via anonymous `mmap` (`src/sim.cpp:57-65`).

## The tile grid

Tiles live in a 6-bit×6-bit NOC coordinate space packed as `x | (y << 6)`. Mappings are hardwired in `src/tile.cpp` (`tile_to_coord` at line 96, `coord_to_tile` at 151):

- **E-tiles** sit on row `y == 1`, interleaved across `x ∈ {1..7, 10..16}` (`src/tile.cpp:132-141`).
- **T-tiles** form a 14×10 block on `x ∈ {1..7, 10..16}`, `y ∈ {2..11}` (`src/tile.cpp:105-110, 271-285`). The x=8,9 gap leaves space for DRAM/infra.
- **DRAM channels** sit on `x ∈ {0, 9}`. Each surfaces at **three** distinct (x,y) coordinates (`src/tile.cpp:185-216`) — multiple NOC entry points into the same backing memory.
- The **PCIE tile** is at `(2, 0)` (`src/tile.cpp:217-218`). A second slot at `(11, 0)` is commented out.

Two NOC instances per chip, each 64 bits wide, up to 16 KiB packets, 4 command buffers per NOC, 16 outstanding transaction IDs (`src/config.h:71-77`).

## How the host talks to the chip

PCIE config space advertises vendor `0x1E52`, device `0xB140`, and three BARs (`src/libttsim.cpp:60-79`):

- **BAR0** at `0x1_0000_0000`, 512 MiB. The bottom region (up to `0x193FFFFF`) is split into 210 windows of 2 MiB; each is described by a 3×u32 TLB config word at offset `0x1FC00000` (`src/libttsim.cpp:119-135`). A host MMIO is "TLB-translated" into a `(noc_coord, address)` pair and routed by `tile_rd_bytes`/`tile_wr_bytes` (`src/tile.cpp:2004-2121`).
- **BAR2** at `0x1_2000_0000`, 1 MiB. Reserved; not implemented.
- **BAR4** at `0x8_0000_0000`, 32 GiB. Eight 4 GiB sub-windows, one TLB each (`src/libttsim.cpp:138-154`) — used to map a full tile's address space (e.g. an entire DRAM channel) into the host.

For NOC-to-host traffic, packets hitting the PCIE tile are forwarded to host memory via `libttsim_pci_dma_mem_{rd,wr}_bytes` callbacks (`src/tile.cpp:2039-2041`). The NOC-side window is `[1<<60, (1<<60)+(1<<58))` (`src/tile.cpp:1993-1998`).

## Waking the chip up

`ttsim_init()` (`src/sim.cpp:50-66`) calls `t_tile_init` 140 times (each T-tile resets its 5 RV32s, Tensix engine, and `SOFT_RESET_0` — **all RV32 cores start in reset**, `src/tile.cpp:13-41`), `e_tile_init` 14 times (each E-tile sets `SOFT_RESET_0 = 0x1800`, stubs out BH "base FW" entry points in SRAM, `src/tile.cpp:43-94`), and `mmap`s 8 × 4 GiB anonymous regions for DRAM.

The rest is **host-driven**. The host writes TLB configurations through BAR0, then writes `SOFT_RESET_0` of each T-tile to lift specific RV32 cores out of reset. Reset PCs are role-based: BRISC = 0; TRISC0/1/2 default to `0x6000/0xA000/0xE000` unless `trisc_reset_pc_override` selects a programmable value; NCRISC uses `ncrisc_reset_pc` (`src/tile.cpp:419-450`). E-tile bring-up is analogous (`src/tile.cpp:1862-1900`); ERISC0 can also be started via the `ETH_MAILBOX` `ETH_MSG_CALL` mechanism (`src/tile.cpp:2070-2092`).

Once cores are live, `libttsim_clock(n)` advances `g_clock` n times, round-robining active RV32 cores, draining Tensix instructions, and stepping active ERISCs (`src/libttsim.cpp:347-399`). AICLK / DRAM / ARC clock domains are not modeled.

## What is *not* modeled

`ttsim` skips infrastructure that doesn't affect functional behavior: no ARC system-management tile for BH (only WH has it at `src/tile.cpp:183`), no clock-tree, no thermal/power, no harvesting (`src/tile.cpp:547`). The authoritative tile-coordinate map lives in `tt_metal/soc_descriptors/blackhole_140_arch.yaml` (`README.md:69-71`).
