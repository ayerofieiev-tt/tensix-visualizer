# The Blackhole Data-Movement Fabric

Blackhole (BH) is a 2D grid of compute tiles glued together by a Network-on-Chip (NOC). Everything that matters from a programmer's perspective -- moving a tensor from DRAM to L1, pushing a result from one Tensix tile to a neighbor, getting numbers in and out of the host -- is one or more NOC transactions plus some local memory access. This note maps that fabric as `ttsim` models it.

## Two NOCs, not one

BH exposes **two NOC instances** (`NUM_NOCS = 2`, `src/config.h:71`). At first glance that looks redundant, but it's really about parallelism and deadlock avoidance: each NOC is a 2D torus of routers, and sending packets "up" on NOC0 and "down" on NOC1 lets two independent flows coexist without head-of-line blocking. Software conventionally uses NOC0 for one routing direction (low-X-low-Y -> high-X-high-Y) and NOC1 for the inverse. On WH the simulator explicitly mirrors coordinates on NOC1 (`src/tile.cpp:537-540`). On BH the NOC1 mirror is implemented only at the multicast level (`src/tile.cpp:922-930`); the rest is a TODO.

Each NOC link is **64 bits wide on BH** (vs 32 on WH; `src/config.h:43,76`) and a single packet can carry **up to 16 KB** (`src/config.h:77`, double the WH limit). Per tile per NOC, software has **4 command buffers** and the NIU tracks **16 outstanding transaction IDs** (`src/config.h:72,75`).

## Anatomy of a NOC packet

A transaction is built by programming a contiguous **command buffer** register block. On BH the addresses widen to 64 bits and the destination coordinate moves into a dedicated `_hi` register, a clean delta from WH where the coord was stuffed into the upper bits of `_mid`:

- `noc_targ_addr_lo / mid / hi` -- source address + source NOC coord.
- `noc_ret_addr_lo / mid / hi` -- return address + return coord (or multicast start coord).
- `noc_packet_tag` -- only bits [13:10] (transaction ID) are honored in ttsim (`src/tile.cpp:1117`).
- `noc_ctrl` -- opcode + flags: write/read/atomic/inline/multicast, posted/nonposted, path-reserve, virtual channel. Bit assignments and unsupported combinations are listed at `src/tile.cpp:847-872`.
- `noc_at_len_be` -- payload bytes, or atomic opcode (e.g. `0x107C` for incr-get).
- `noc_at_data` -- atomic increment / inline write data.

The complete BH field set lives on `TensixTile` at `src/sim.h:528-547`. Software writes the registers, then writes `1` to `NOC_REGS_NOC_CMD_CTRL[cmd_buf]` to issue.

### Lifecycle in ttsim

The issue path is `noc_cmd_ctrl<tile_type>` (`src/tile.cpp:767-1060`). It:

1. Reassembles 64-bit source/destination addresses from `_lo|_mid` (`src/tile.cpp:874-882`).
2. Extracts source/destination NOC coords from `_hi` (`src/tile.cpp:884-890`).
3. Runs both coords through `remap_virtual_coordinate` (`src/tile.cpp:899-901`) -- see below.
4. Dispatches via `coord_to_tile` (`src/tile.cpp:151-288`) to identify the destination kind (`'T'`, `'E'`, `'D'`, `'P'`).
5. Branches on `noc_ctrl` bits and performs the actual data movement synchronously with `tile_rd_bytes` / `tile_wr_bytes` (`src/tile.cpp:2004-2121`).
6. Bumps the **`niu_mst_*` counters** that real software polls for completion: `niu_mst_wr_ack_received`, `niu_mst_rd_resp_received`, `niu_mst_atomic_resp_received`, plus the per-txn-ID gauge `niu_mst_reqs_outstanding[16]` (`src/sim.h:552-560`; increments at `src/tile.cpp:832, 842, 950-960, 982, 1013-1032, 1057`).

ttsim does **not** model hops, virtual channels, or router queues. Ordering of side effects and counter behavior is correct; latency is not.

## Memory hierarchy from a kernel's seat

From inside a single RV32 core, addresses fall into bands (`src/riscv_impl.h:496-547`, `src/tile.cpp:1658-1812`):

1. **Core local mem**: 8 KB for BRISC/NCRISC/ERISC, 4 KB for TRISC (`src/config.h:64-67`), mapped at `RISCV_LOCAL_MEM_BASE` (`src/riscv_impl.h:67-82`). Fast scratchpad, invisible to other cores via load/store but reachable through NOC inline-write (`src/tile.cpp:990-1009`).
2. **T-tile L1 SRAM** -- 1536 KB -- a flat byte array (`TensixTile::sram`, `src/sim.h:516`) shared by all five RV32s and the Tensix engine on the tile. Addresses `[0, 1.5 MB)` go here directly.
3. **MMIO**: addresses above L1 fall through to `tile_mmio_rd32`/`wr32` (`src/tile.cpp:1948-1982`), which routes by base address to NOC config regs, overlay streams, Tensix config/instruction queue, debug regs, mailboxes, PC buffer, etc.
4. **Remote tile L1** via NOC.
5. **DRAM**: 8 channels x 4 GB = **32 GB** (`src/config.h:48,69`). Each channel is one anonymous `mmap` (`src/sim.cpp:57-65`); a NOC packet to `tile_type == 'D'` does a flat memcpy after a 4 GB bound check (`src/tile.cpp:2004-2051`). BH requires 64-byte src/dst alignment on DRAM reads (`src/tile.cpp:1042-1044`); WH required 32 B. Each BH channel exposes **three** NOC coords (`src/tile.cpp:185-216`), aliased to the same backing buffer.
6. **Host DRAM** via the PCIE tile -- see below.

## Overlay streams

Each T-tile has **64** overlay streams; each E-tile has **32** (`src/config.h:73-74`). In silicon these are DMA-like state machines that move ring-buffer data over the NOC without per-packet CPU babysitting -- the way multi-tile pipelines stitch together. ttsim shadows only four state fields per stream (`overlay_stream_remote_src`, `_dest_buf_start`, `_size`, `_space_available`, `src/sim.h:561-564`) with register accesses dispatched through `NOC_OVERLAY_BASE` (`src/tile.cpp:1186-1226`). The streaming engine itself is not modeled.

## Virtual vs physical coordinates

Software uses **logical** (virtual) coordinates so the same binary works across chips with different harvest patterns. The NIU translates logical to physical at the NOC entry. `remap_virtual_coordinate` (`src/tile.cpp:507-582`) implements only what we've needed: BH passes Tensix rows through unchanged; logical Ethernet tiles at `y == 25` remap to physical row `y == 1`; logical DRAM at `x in {17,18}, y in [12,23]` remaps to physical columns `x in {0,9}`; PCIE at logical `(19,24)` becomes `(2,0)`. Harvesting is not modeled (`src/tile.cpp:547`).

## Ethernet (E-tile)

Each BH E-tile has **3 TX/RX queues** (WH had 2) and a **10-entry TX header table** (`src/config.h:79-80`). The TXQ register block (`src/tile.cpp:1374-1459`) holds per-queue `control`, `cmd`, `status`, `transfer_start_addr`, `transfer_size_bytes`, `dest_addr`, `remote_reg_data`, and BH-specific `txpkt_cfg_sel_{sw,hw}` selectors that pick which TX-header entry to use (`src/sim.h:631-646`). RX-side routing (`eth_mac_rx_routing`, `eth_mac_rx_addr_routing`) lives at `ETH_CTRL_REGS_BASE` (`src/tile.cpp:1507-1543`). On BH there are **two ERISC RV32 cores per tile**: "IERISC" (reset PC in `ierisc_reset_pc`) and "subordinate IERISC" (BH-only, `subordinate_ierisc_reset_pc`, `src/sim.h:651-655`). The primary erisc is taken out of reset only if its reset PC is nonzero -- a guard for the absence of BH base firmware (`src/tile.cpp:1870-1888`). Actual packet transmission (`eth_txq_cmd == 2` or `4`) raises `UnimplementedFunctionality` (`src/tile.cpp:1417, 1425`); the register state is shadowed so bring-up code runs, but no traffic crosses between two `ttsim` instances. BH is single-chip in the simulator today; the Ethernet plumbing is here for future scale-out.

## Host (PCIE)

The PCIE tile lives at NOC coord `(2,0)` (`src/tile.cpp:217-218`). Three BARs are exposed (`src/libttsim.cpp:11-23`):

- **BAR0** (512 MB): the bottom region is sliced into **210 windows of 2 MiB** each. Each window's `(NOC coord, addr-base)` is described by three 32-bit cfg words at BAR0 offset `0x1FC00000 + 12*i`. A host MMIO is decoded by `tlb_translate` (`src/libttsim.cpp:119-135`), passed through `remap_virtual_coordinate`, then routed via `tile_rd_bytes`/`wr_bytes` -- so the host can poke any tile's L1, any MMIO register, or any DRAM byte.
- **BAR2** (1 MB): reserved.
- **BAR4** (32 GB): 8 dedicated 4 GB windows (TLB indices 202..209), perfect for mapping a whole DRAM channel into the host (`src/libttsim.cpp:138-154`).

Chip-to-host goes through the inverse path: a NOC packet whose destination resolves to `tile_type == 'P'` is forwarded via `libttsim_pci_dma_mem_{rd,wr}_bytes` callbacks (`src/tile.cpp:2039-2041, 2115-2117`). The expected NOC-side window is hardwired at `[1<<60, (1<<60)+(1<<58))` because ttsim assumes outbound iATU passthrough (`src/tile.cpp:1993-2002`). The host installs DMA hooks at startup via `libttsim_set_pci_dma_mem_callbacks` (`src/libttsim.cpp:51-58`); `libttsim_syscall` (`src/libttsim.cpp:458-470`) is a final escape hatch that lets semihosting tests forward `write/close/fstat/exit/brk` to the host kernel.
