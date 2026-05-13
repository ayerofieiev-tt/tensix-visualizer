# Tensix Visualizer

An interactive, zoomable architecture explorer for the Tenstorrent **Blackhole**
chip — one canvas that lets you pan from the whole die (17 × 12 grid of tiles)
all the way down to a single SFPU lane.

Built on facts reconstructed from the open-source
[`ttsim`](https://github.com/tenstorrent/ttsim) simulator. Numbers and labels
come from the C++ source, not from documentation that might drift.

## What's in it

- **Explorer** (`#/explore`) — single canvas, four levels of zoom:
  *chip → tile → tensix → functional units.* Drag to pan, scroll to zoom,
  click any tile to fly in. Includes a `Play kernel walkthrough` mode that
  scripts a full kernel lifecycle:
  host → DRAM → NCRISC → L1 SRAM → UNPACK → SrcA/SrcB → FPU → Dst → SFPU → LRegs → PACK → DRAM → host.
- **Chip** (`#/chip`) — static floor plan + per-tile drill-down.
- **Tensix** (`#/tensix`) — animated three-pipe pipeline, FPU + SFPU functional units.
- **RISC-V** (`#/riscv`) — BRISC / TRISC0–2 / NCRISC / ERISC roles and ISA extensions.
- **NOC & Memory** (`#/noc`) — animated NOC packet lifecycle + memory hierarchy + DRAM channels.
- **ISA** (`#/isa`) — searchable/filterable browser of all 137 BH Tensix opcodes.

## Stack

- Vite + React 18 + TypeScript
- Tailwind v4 (CSS-based config)
- framer-motion for animations
- lucide-react for icons
- No backend — all data is baked-in JSON under `analysis/`

## Data source

`analysis/*.json` is structured analysis produced by reading the ttsim source:

- `01_chip.json` — 140 T-tiles + 14 E-tiles + 8 DRAM channels + 1 PCIe, grid coordinates
- `02_tensix.json` — 3 pipes, FPU (SrcA/SrcB/Dst), 32-lane SFPU, 137 BH instructions
- `03_riscv.json` — 5 baby RISC-Vs per T-tile (BRISC, TRISC0/1/2, NCRISC), 2 ERISCs per E-tile
- `04_fabric.json` — 2 NOCs, 32 GB DRAM, Ethernet, PCIe BARs, memory hierarchy
- `isa_index.json` — 137 BH Tensix instructions categorized

Every number on the site can be traced back to a file/line in `ttsim/src/`.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173/
npm run build    # production bundle into dist/
npm run preview  # serve the production build
```

## Layout

```
src/
├── App.tsx                     # router
├── main.tsx                    # entry
├── components/                 # Layout, ui primitives (Panel, Pill, Stat, ...)
├── data/                       # typed re-exports of analysis/*.json
└── pages/
    ├── Overview.tsx
    ├── Explorer/               # the zoomable canvas
    │   ├── world.ts            # coord system, zoom thresholds, viewBox helpers
    │   ├── useViewBox.ts       # pan + zoom + smooth fly-to
    │   ├── Canvas.tsx          # SVG canvas + input handlers
    │   ├── MiniMap.tsx
    │   ├── scenario.ts         # kernel walkthrough step definitions
    │   └── layers/             # ChipLayer, TileInsideLayer, TensixDeepLayer,
    │                           # NocLayer, DispatchLayer, DataFlowLayer, AccentsLayer
    ├── Chip/                   # static floor plan
    ├── Tensix/                 # pipes / FPU / SFPU / sync
    ├── Riscv.tsx
    ├── Noc/                    # NOC packet animation
    └── Isa/                    # ISA browser
```

## License

MIT. See [LICENSE](./LICENSE).
