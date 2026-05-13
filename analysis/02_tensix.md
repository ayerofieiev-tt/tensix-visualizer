# Tensix engine - Blackhole functional units

## Why the Tensix exists

The Tensix is the compute heart of every T-tile. Each T-tile pairs one Tensix
engine with five RV32 "baby RISC" cores (BRISC, TRISC0/1/2, NCRISC) and 1.5MB of
L1 SRAM (`src/sim.h:505-589`). The baby RISCs are deliberately small - their job
is not arithmetic, but feeding the Tensix. Real numeric work lands on two
arrays inside the Tensix: the **FPU** (a 16x16 matrix engine with fp32
accumulation) and the **SFPU** (a 32-lane vector engine for activations,
scaling and special functions). All 140 Blackhole T-tiles run in parallel.

## The 3-pipe pipeline

The Tensix exposes three instruction pipes (`TENSIX_INST_PIPES = 3`,
`src/sim.h:208-213`), each fed by an independent 512-entry FIFO
(`TENSIX_INST_FIFO_SIZE = 512`, `inst[3][512]`, `inst_rd_ptr/wr_ptr` at
`src/sim.h:421-423`). The TRISC-to-pipe mapping is positional:
`pipe = riscv_id - RV32_ID_TRISC0`, so TRISC0->pipe 0, TRISC1->pipe 1,
TRISC2->pipe 2 (`src/riscv_impl.h:1138-1145`). By Tenstorrent convention:

- **Pipe 0 (UNPACK, TRISC0)** - `UNPACR` reads tiles from L1 and streams them
  into the SrcA/SrcB banks; `SETADC*/INCADC*/ADDRCR*` walk the address
  counters (`src/tensix.cpp:2443-2772`, `src/tensix.cpp:2871-3041`).
- **Pipe 1 (MATH, TRISC1)** - the FPU matrix ops (`MVMUL`, `ELWADD`, `ELWMUL`,
  `GMPOOL`, `GAPOOL`) and the entire SFPU instruction set. Matrix entry at
  `src/tensix.cpp:1410-1550`; SFPU at `src/tensix.cpp:3140-4296`.
- **Pipe 2 (PACK, TRISC2)** - `PACR` reads Dst and writes packed tiles back to
  L1 (`src/tensix.cpp:1963`), with optional fp32/bf16 L1 accumulation
  (`src/tensix.cpp:1921-1955`).

Each pipe is otherwise homogeneous - `tensix_decode_and_execute` dispatches any
opcode on any pipe (`src/tensix.cpp:4800-4841`). The role split is software
convention. The scheduler (`src/libttsim.cpp:367-380`) round-robins active
pipes; a `false` return from execute means stall (e.g. SrcA not valid yet).

## TRISC -> MOP expander -> Replay buffer -> FIFO

Matmul kernels emit millions of micro-ops. BH avoids forcing the TRISC to fetch
each one with two front-end compression stages, both per-pipe:

- **MOP expander** (`mop_cfg[3][9]`, `mop_zmask_hi16[3]`, `src/sim.h:425-426`):
  the TRISC programs 9 cfg words and issues one `MOP` opcode; `mop_expander`
  (`src/tensix.cpp:98-172`) unrolls it into up to 16x64 iterations
  (mop_type=1) or a 32-bit z-mask sequence (mop_type=0).
- **Replay buffer** (`replay_buf[3][32]`, `replay_index/_left`,
  `src/sim.h:427-430`): `REPLAY` with `load_mode=1` captures up to 32
  subsequent instructions; later `REPLAY` calls push len entries starting at
  `start_idx` into the pipe FIFO (`src/tensix.cpp:48-91`). A kernel records one
  inner loop once and replays it thousands of times.

A single 32-bit `MOP` on the MMIO aperture schedules hundreds of ops while the
TRISC walks counters or posts a semaphore.

## FPU matrix engine

The FPU operates on three blocks (`src/sim.h:437-440`):

- **SrcA** `src_a[2][64][16]` - 2 banks, 64 rows, 16 cells, 19 real bits per
  cell (low 13 bits of the 32-bit word are zero: sign[18], exp[17:10],
  mantissa[9:0]). Bank ownership is split: `src_a_unpack_bank` is what UNPACK
  fills, `src_a_matrix_bank` is what MATH reads. `SETDVALID/CLEARDVALID` flip
  them.
- **SrcB** - same shape and double-bank policy.
- **Dst** `dst[1024][16]` - 16 tiles of 64 rows of 16 cells (8 tiles when
  `dst_32bit_addr_en` pairs rows for fp32). `dst_row_valid[1024]` is per-row.

`MVMUL` consumes one 16x16 SrcA col-slice and one 8x16 SrcB row-slice,
producing 8 dst rows via 16-wide dot products. The per-cell FMA is
`fma_model_bh` (`src/fma.cpp:102-189`): denormals flushed, round-to-nearest-even,
IEEE NaN/Inf handling.

**Fidelity** is a 2-bit per-pipe counter (`fidelity[3]`, `src/sim.h:453`).
Phase bits pick which 5 mantissa bits of SrcA and which 7 bits of SrcB to
multiply (`src/tensix.cpp:1325-1333`). Phase 0 is fast and lossy; running all
four phases (`& 3` in `src/tensix.cpp:555`) reconstructs the full product at 4x
cost. `FidelityIncr` in the addr-mode auto-walks the phase, so a kernel just
emits four MVMULs for HiFi4. `bias[3]` is unused on BH.

## SFPU vector engine

The SFPU is a 32-lane SIMD with `l_regs[16][32]` (`src/sim.h:454`). LRegs 0..7
are general; 8..15 hold preloaded LUT constants and are not writable by SFP*.
`tensix_init` seeds `l_regs[8]=0x3F56594B`, `l_regs[10]=1.0f`,
`l_regs[15]=lane<<1` (`src/tensix.cpp:22-30`).

Per-lane predication: `cc` (32-bit lane mask), `cc_en`, and an 8-deep stack
`cc_stack[8] / cc_en_stack[8] / cc_sp` (`src/sim.h:461-465`). `SFPLE`, `SFPGT`,
`SFPSETCC` update `cc`; `SFPPUSHC/SFPPOPC/SFPCOMPC/SFPENCC` manipulate the
stack. The SFPU is built for activations (GELU/SiLU/exp via `SFPLUTFP32` +
`SFPMAD`, `src/tensix.cpp:4272-4296`), reciprocal (`SFPARECIP`), stochastic
rounding (`SFP_STOCH_RND` using `prng_state[32]`), and cross-lane shuffles
(`SFPSWAP/SFPTRANSP`). `SFPLOAD/SFPSTORE` map 32 lanes to a 16x16 Dst face
using `row = (dst_row & ~3) + lane/8`, `col = 2*(lane&7) + ((dst_row & 2)>>1)`
(`src/tensix.cpp:3170-3173`).

## Synchronization

- **Semaphores** `sem[8]` with ceilings `sem_max[8]` (`src/sim.h:433-434`).
  `SEMPOST` increments, `SEMGET` decrements, `SEMWAIT` stalls while zero or
  while max (`src/tensix.cpp:4503-4560`). UNPACK signals "SrcA ready" to MATH;
  PACK signals "Dst tile written" so UNPACK can refill the other bank.
- **Mutexes** `mutex[5]` on BH vs `mutex[8]` on WH (per `src/sim.h:432`). The
  cell stores `pipe+1` of the owner so re-acquire by the same pipe is detected.
  `ATGETM`/`ATRELM` are the ops (`src/tensix.cpp:4416-4445`). Mutex index 1 is
  reserved; in tests only mutex 0 is exercised.
- **Per-lane cc** (above) - a third synchronization primitive at the vector
  level rather than the pipe level.

`STALLWAIT` (`src/tensix.cpp:4448-4501`) is a coarse "wait for SrcA/SrcB
matrix-bank valid"; on BH only bits 0x80 / 0x100 are honored.

## Cfg registers

Tensix configuration is memory-mapped via `TensixConfigState`. Two banks
(`config[2]`) hold the bulk, double-buffered so a TRISC can stage the next
layer's config while the current layer runs; each pipe selects its bank with
`thread[pipe].CFG_STATE_ID_StateID` (`src/sim.h:474`, `src/tensix.cpp:1426`).
Per-pipe state lives in `thread[3]` (`TensixThreadState`, `src/sim.h:469`) and
holds the `ADDR_MOD_AB/DST/BIAS` modes that drive post-matmul RWC walks.

The BH `TensixConfigState` (the `TT_VERSION == 1` branch in
`src/sim.h:354-394`) covers CFG indices 0..3, 12, 13, 18, 20, 21, 24, 25, 28,
50, 56..59, 62, 64, 65, 68..73, 76, 77, 84, 86, 92, 93, 97, 112, 113, 117,
120, 121, 124, 125, 140, 141, 145. Seven *global* cfg registers live directly
on `TensixState` - **CFG180, CFG181, CFG182, CFG183, CFG209, CFG210, CFG220**
(`src/sim.h:482-488`) - because they describe engine-wide behavior (e.g.
packer destination addresses) and are not state-banked.

`WRCFG`/`RDCFG` move data between the per-pipe `dma_regs[3][64]` GPR file and
the cfg state (`src/tensix.cpp:4562-4590`). `SETC16` writes a 16-bit value
into a THREAD_CFG register; `RMWCIB0..3` do per-byte masked rmw. The 64-deep
`dma_regs[pipe]` array also backs `STOREREG`/`LOADREG`/`SETDMAREG`/etc.,
acting as the staging register file between TRISC writes and Tensix control.

Together, the three pipes, the MOP/replay front-end, the SrcA/SrcB double
banks, the 1024-row Dst, the 32-lane LReg file, and the cfg-state pair form
the complete data-flow contract that LLKs target on a Blackhole tile.
