import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ZoomIn, ZoomOut, Home, ArrowRight, Cpu, Layers, Eye, Network, Play, Pause, SkipBack, SkipForward, RotateCcw } from "lucide-react";
import Canvas, { CanvasHandle } from "./Canvas";
import { NOC_COLORS } from "./layers/NocLayer";
import { STEPS, ScenarioStep, resolveCamera, CoreId, UnitId } from "./scenario";
import MiniMap from "./MiniMap";
import { Box, fitChip, fitRect, tensixBox, tileBox } from "./world";
import { chip, fabric, getTileKindAt, riscv, tensix, tileInfoForKind } from "@/data";
import { Pill, SrcRef } from "@/components/ui";

const LEVEL_LABEL: Record<string, string> = {
  chip: "Chip",
  tileGlyph: "Chip · zoomed",
  tileInside: "Inside tile",
  tensix: "Tensix engine",
  tensixDeep: "Tensix · functional units",
};

const LEVEL_BLURB: Record<string, string> = {
  chip: "The whole die — 140 Tensix compute tiles surrounded by 14 Ethernet, 8 DRAM channels, and one PCIe link. Scroll to zoom, click any tile to fly in.",
  tileGlyph: "Hover a tile to inspect; click to dive inside. Scroll up to keep zooming.",
  tileInside: "Each T-tile pairs 5 RISC-V cores with the Tensix engine and 1.5 MB of L1 SRAM. The yellow band is the SRAM. Click a Tensix block to enter it.",
  tensix: "Three pipes (UNPACK · MATH · PACK), an FPU with SrcA/SrcB/Dst, and a 32-lane SFPU with 16 LRegs. Each pipe FIFO holds 512 instructions.",
  tensixDeep: "Now you can see individual SFPU lanes and LReg cells. SrcA/SrcB live in two banks of 64 rows × 16 cells; Dst is 1024 × 16.",
};

export default function ExplorerPage() {
  const handleRef = useRef<CanvasHandle | null>(null);
  const [selectedXY, setSelectedXY] = useState<[number, number] | null>(null);
  const [showNoc, setShowNoc] = useState({ noc0: true, noc1: true });
  const [info, setInfo] = useState<{ level: string; pxPerUnit: number; vb: Box }>({
    level: "chip",
    pxPerUnit: 0.5,
    vb: fitChip(),
  });

  // ---- Scenario playback ----
  const [scenarioActive, setScenarioActive] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const step: ScenarioStep | undefined = STEPS[stepIdx];

  // Helper: arrayify the optional core/unit fields on a step
  const stepCores = (s?: ScenarioStep): CoreId[] | undefined => {
    if (!s?.highlightCore) return undefined;
    return Array.isArray(s.highlightCore) ? s.highlightCore : [s.highlightCore];
  };
  const stepUnits = (s?: ScenarioStep): UnitId[] | undefined => {
    if (!s?.highlightUnit) return undefined;
    return Array.isArray(s.highlightUnit) ? s.highlightUnit : [s.highlightUnit];
  };

  // Fly the camera + reset selection when step changes during playback.
  useEffect(() => {
    if (!scenarioActive || !step) return;
    handleRef.current?.flyTo(resolveCamera(step.camera));
    // Auto-select the primary highlighted tile so the side rail context follows
    const first = step.highlightTiles?.[0];
    if (first) setSelectedXY(first);
  }, [scenarioActive, stepIdx, step]);

  // Auto-advance when playing.
  useEffect(() => {
    if (!playing || !step) return;
    const id = setTimeout(() => {
      setStepIdx((i) => {
        if (i + 1 >= STEPS.length) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, step.durationMs);
    return () => clearTimeout(id);
  }, [playing, step, stepIdx]);

  function startScenario() {
    setScenarioActive(true);
    setStepIdx(0);
    setPlaying(true);
  }
  function stopScenario() {
    setScenarioActive(false);
    setPlaying(false);
  }
  function togglePlay() {
    setPlaying((p) => !p);
  }
  function nextStep() {
    setStepIdx((i) => Math.min(STEPS.length - 1, i + 1));
  }
  function prevStep() {
    setStepIdx((i) => Math.max(0, i - 1));
  }
  function resetScenario() {
    setStepIdx(0);
    setPlaying(false);
  }

  const scenarioProps = {
    active: scenarioActive,
    highlightTile: scenarioActive ? step?.highlightTiles?.[0] ?? null : null,
    highlightTiles: scenarioActive ? step?.highlightTiles : undefined,
    highlightCores: scenarioActive ? stepCores(step) : undefined,
    highlightUnits: scenarioActive ? stepUnits(step) : undefined,
    packets: scenarioActive ? step?.packets : undefined,
  };

  const handleLevelChange = useCallback((next: { level: string; pxPerUnit: number; vb: Box }) => {
    setInfo(next);
  }, []);

  const registerHandle = useCallback((h: CanvasHandle) => {
    handleRef.current = h;
  }, []);

  function zoomBy(factor: number) {
    if (!handleRef.current) return;
    const vb = info.vb;
    const cx = vb.x + vb.w / 2;
    const cy = vb.y + vb.h / 2;
    const newW = Math.max(5, Math.min(4000, vb.w / factor));
    const newH = newW * (vb.h / vb.w);
    handleRef.current.flyTo({ x: cx - newW / 2, y: cy - newH / 2, w: newW, h: newH });
  }

  function jumpToWorld(wx: number, wy: number) {
    if (!handleRef.current) return;
    const vb = info.vb;
    handleRef.current.flyTo({ x: wx - vb.w / 2, y: wy - vb.h / 2, w: vb.w, h: vb.h });
  }

  const selectedKind = selectedXY ? getTileKindAt(selectedXY[0], selectedXY[1]) : null;
  const selectedInfo = selectedKind ? tileInfoForKind(selectedKind) : null;

  return (
    <div className="max-w-[1500px] mx-auto px-6 py-6">
      <div className="flex items-start justify-between gap-6 mb-4 flex-wrap">
        <div>
          <div className="text-[10px] uppercase tracking-[0.22em] text-amber-700 mono mb-1">
            00 · explorer
          </div>
          <h1 className="text-3xl md:text-4xl font-bold text-zinc-900">
            One canvas, four levels of zoom
          </h1>
          <p className="text-sm text-zinc-600 mt-1 max-w-2xl">
            Scroll to zoom. Drag to pan. Click any tile to fly into it. Keep zooming to see
            the 5 baby RISC-Vs, the Tensix engine, and the FPU/SFPU functional units inside.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={info.level === "chip" ? "amber" : "zinc"}>chip</Pill>
          <Pill tone={info.level === "tileGlyph" ? "amber" : "zinc"}>grid</Pill>
          <Pill tone={info.level === "tileInside" ? "amber" : "zinc"}>tile</Pill>
          <Pill tone={info.level === "tensix" ? "amber" : "zinc"}>tensix</Pill>
          <Pill tone={info.level === "tensixDeep" ? "amber" : "zinc"}>units</Pill>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5">
        {/* Canvas */}
        <div className="relative h-[78vh] min-h-[640px] rounded-xl ring-1 ring-zinc-300 overflow-hidden bg-stone-50 shadow-sm">
          <Canvas
            onSelectTile={setSelectedXY}
            onLevelChange={handleLevelChange}
            selectedXY={selectedXY}
            registerHandle={registerHandle}
            showNoc={showNoc}
            scenario={scenarioProps}
          />

          {/* HUD: top-left tour buttons */}
          <div className="absolute top-3 left-3 flex flex-col gap-1.5">
            <TourButton
              label="Whole chip"
              icon={<Home size={12} />}
              onClick={() => handleRef.current?.reset()}
            />
            <TourButton
              label="One T-tile"
              icon={<Layers size={12} />}
              onClick={() => handleRef.current?.flyTo(fitRect(tileBox(3, 4), 8))}
            />
            <TourButton
              label="Inside Tensix"
              icon={<Cpu size={12} />}
              onClick={() => handleRef.current?.flyTo(fitRect(tensixBox(3, 4), 3))}
            />
            <TourButton
              label="DRAM channel"
              icon={<Eye size={12} />}
              onClick={() => handleRef.current?.flyTo(fitRect(tileBox(0, 6), 8))}
            />
          </div>

          {/* HUD: top-right zoom + NoC toggle controls */}
          <div className="absolute top-3 right-3 flex flex-col gap-1.5">
            <button
              onClick={() => zoomBy(1.5)}
              className="w-8 h-8 rounded-md bg-white/95 ring-1 ring-zinc-300 backdrop-blur shadow-sm text-zinc-800 hover:text-amber-700 hover:ring-amber-500 flex items-center justify-center"
              aria-label="Zoom in"
            >
              <ZoomIn size={14} />
            </button>
            <button
              onClick={() => zoomBy(1 / 1.5)}
              className="w-8 h-8 rounded-md bg-white/95 ring-1 ring-zinc-300 backdrop-blur shadow-sm text-zinc-800 hover:text-amber-700 hover:ring-amber-500 flex items-center justify-center"
              aria-label="Zoom out"
            >
              <ZoomOut size={14} />
            </button>
            <div className="h-1" />
            <NocToggle
              label="NOC0"
              active={showNoc.noc0}
              color={NOC_COLORS.noc0}
              onClick={() => setShowNoc((s) => ({ ...s, noc0: !s.noc0 }))}
            />
            <NocToggle
              label="NOC1"
              active={showNoc.noc1}
              color={NOC_COLORS.noc1}
              onClick={() => setShowNoc((s) => ({ ...s, noc1: !s.noc1 }))}
            />
          </div>

          {/* HUD: bottom-left — scenario caption when playing, else level pill */}
          <div className="absolute bottom-3 left-3 max-w-[62%]">
            <AnimatePresence mode="wait">
              {scenarioActive && step ? (
                <motion.div
                  key={`scn-${stepIdx}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.18 }}
                  className="rounded-lg bg-white/95 ring-2 ring-amber-500 px-3 py-2 backdrop-blur shadow-sm"
                >
                  <div className="text-[10px] mono uppercase tracking-wider text-amber-700 mb-0.5">
                    kernel walkthrough · step {stepIdx + 1} of {STEPS.length}
                  </div>
                  <div className="text-sm font-semibold text-zinc-900">{step.title}</div>
                  <p className="text-[12px] text-zinc-700 leading-snug mt-1 max-w-[60ch]">
                    {step.caption}
                  </p>
                  {/* Progress dots */}
                  <div className="flex items-center gap-1 mt-2">
                    {STEPS.map((_, i) => (
                      <span
                        key={i}
                        className={`block h-1 rounded-full transition-all ${
                          i === stepIdx ? "bg-amber-600 w-5" : i < stepIdx ? "bg-amber-500 w-2" : "bg-zinc-300 w-2"
                        }`}
                      />
                    ))}
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key={info.level}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.18 }}
                  className="rounded-lg bg-white/95 ring-1 ring-zinc-300 px-3 py-2 backdrop-blur shadow-sm"
                >
                  <div className="text-[10px] mono uppercase tracking-wider text-amber-700">
                    {LEVEL_LABEL[info.level]}
                  </div>
                  <p className="text-[12px] text-zinc-700 leading-snug mt-0.5 max-w-[40ch]">
                    {LEVEL_BLURB[info.level]}
                  </p>
                  <div className="mono text-[10px] text-zinc-500 mt-1">
                    zoom · {info.pxPerUnit.toFixed(2)} px / world-unit
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* HUD: top-center — scenario controls */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
            {!scenarioActive ? (
              <button
                onClick={startScenario}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-amber-600 text-white font-semibold text-[12px] hover:bg-amber-500 transition shadow-md shadow-amber-600/30"
              >
                <Play size={12} fill="currentColor" />
                <span>Play kernel walkthrough</span>
              </button>
            ) : (
              <div className="flex items-center gap-1 rounded-md bg-white/95 ring-1 ring-zinc-300 backdrop-blur shadow-sm px-1.5 py-1">
                <CtrlButton onClick={prevStep} disabled={stepIdx === 0} title="Previous">
                  <SkipBack size={12} />
                </CtrlButton>
                <CtrlButton onClick={togglePlay} title={playing ? "Pause" : "Play"}>
                  {playing ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
                </CtrlButton>
                <CtrlButton onClick={nextStep} disabled={stepIdx >= STEPS.length - 1} title="Next">
                  <SkipForward size={12} />
                </CtrlButton>
                <span className="w-px h-4 bg-zinc-200 mx-0.5" />
                <CtrlButton onClick={resetScenario} title="Reset">
                  <RotateCcw size={12} />
                </CtrlButton>
                <CtrlButton onClick={stopScenario} title="Exit walkthrough">
                  <span className="mono text-[10px] px-1">exit</span>
                </CtrlButton>
              </div>
            )}
          </div>

          {/* HUD: bottom-right minimap */}
          <div className="absolute bottom-3 right-3">
            <MiniMap viewBox={info.vb} onJump={jumpToWorld} />
          </div>
        </div>

        {/* Side rail */}
        <aside className="space-y-4">
          {/* Selected tile info */}
          <div className="rounded-xl ring-1 ring-zinc-200 bg-white shadow-sm">
            <div className="px-4 pt-3 pb-2 border-b border-zinc-100">
              <div className="text-[10px] uppercase tracking-[0.2em] text-amber-700 mono">
                selection
              </div>
              <div className="text-sm font-semibold text-zinc-900">
                {selectedXY
                  ? `(${selectedXY[0]},${selectedXY[1]}) · ${selectedKind}`
                  : "Nothing selected"}
              </div>
            </div>
            <div className="px-4 py-3 text-[13px] text-zinc-700">
              {!selectedXY && (
                <p className="text-zinc-500">
                  Click any tile in the canvas to fly into it. The side panel will show what
                  the simulator models inside.
                </p>
              )}
              {selectedXY && selectedKind === "tensix" && (
                <>
                  <p className="mb-2">{selectedInfo?.purpose}</p>
                  <ul className="space-y-1 mono text-[12px] text-zinc-600">
                    <li>5 RV32 cores: BRISC · TRISC0/1/2 · NCRISC</li>
                    <li>Tensix: {tensix.pipes.length} pipes · FPU + SFPU</li>
                    <li>SrcA · SrcB · Dst: {tensix.fpu.src_a.banks} banks × {tensix.fpu.src_a.rows} × {tensix.fpu.src_a.cells_per_row}</li>
                    <li>SFPU: {tensix.sfpu.lregs.count} LRegs × {tensix.sfpu.lregs.lanes} lanes</li>
                    <li>L1 SRAM: {fabric.sram.per_t_tile_kb} KB</li>
                  </ul>
                  <button
                    onClick={() => handleRef.current?.zoomToTensix(selectedXY[0], selectedXY[1])}
                    className="mt-3 inline-flex items-center gap-1 text-amber-700 hover:underline text-[12px] mono"
                  >
                    Zoom into the Tensix <ArrowRight size={12} />
                  </button>
                </>
              )}
              {selectedXY && selectedKind === "ethernet" && (
                <>
                  <p className="mb-2">{selectedInfo?.purpose}</p>
                  <ul className="space-y-1 mono text-[12px] text-zinc-600">
                    <li>{riscv.cores_per_e_tile.length} ERISC RV32 cores</li>
                    <li>3 TX queues + 3 RX queues</li>
                    <li>10-entry TX header table</li>
                    <li>SRAM: {fabric.sram.per_e_tile_kb} KB</li>
                  </ul>
                </>
              )}
              {selectedXY && selectedKind === "dram" && (
                <>
                  <p className="mb-2">{selectedInfo?.purpose}</p>
                  <ul className="space-y-1 mono text-[12px] text-zinc-600">
                    <li>{fabric.dram.channel_size_gb} GB per channel</li>
                    <li>{fabric.dram.channels} channels total · {fabric.dram.total_gb} GB</li>
                    <li>Reached via NOC writes/reads from any tile</li>
                  </ul>
                </>
              )}
              {selectedXY && selectedKind === "pcie" && (
                <>
                  <p className="mb-2">{selectedInfo?.purpose}</p>
                  <ul className="space-y-1 mono text-[12px] text-zinc-600">
                    <li>3 BARs (BAR0 / BAR2 / BAR4)</li>
                    <li>BAR0 · 512 MiB · TLB MMIO</li>
                    <li>BAR4 · 32 GiB · 8 × 4 GiB DRAM windows</li>
                    <li>Coord (2, 0)</li>
                  </ul>
                </>
              )}
            </div>
            {selectedInfo?.source_refs && selectedInfo.source_refs.length > 0 && (
              <div className="px-4 pb-3 -mt-1 flex flex-wrap gap-2">
                {selectedInfo.source_refs.slice(0, 3).map((s, i) => (
                  <SrcRef key={i} path={s} />
                ))}
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="rounded-xl ring-1 ring-zinc-200 bg-white shadow-sm px-4 py-3">
            <div className="text-[10px] uppercase tracking-[0.2em] text-amber-700 mono mb-2">
              legend
            </div>
            <div className="space-y-1.5 text-[12px]">
              <LegendRow color="#0d9488" label="Tensix tile" count={chip.tile_counts.tensix} />
              <LegendRow color="#7c3aed" label="Ethernet tile" count={chip.tile_counts.ethernet} />
              <LegendRow color="#ea580c" label="DRAM channel" count={chip.tile_counts.dram} />
              <LegendRow color="#db2777" label="PCIe" count={1} />
              <div className="h-2" />
              <LegendRow color="#d97706" label="BRISC · dispatch" />
              <LegendRow color="#0891b2" label="TRISC0 · UNPACK" />
              <LegendRow color="#7c3aed" label="TRISC1 · MATH" />
              <LegendRow color="#e11d48" label="TRISC2 · PACK" />
              <LegendRow color="#2563eb" label="NCRISC · NOC mover" />
              <LegendRow color="#16a34a" label="ERISC" />
            </div>
          </div>

          {/* Tip */}
          <div className="rounded-xl ring-1 ring-zinc-200 bg-white shadow-sm px-4 py-3">
            <div className="text-[10px] uppercase tracking-[0.2em] text-amber-700 mono mb-1">
              tip
            </div>
            <ul className="text-[12px] text-zinc-600 space-y-1 list-disc list-inside">
              <li>scroll · zoom</li>
              <li>drag · pan</li>
              <li>click a tile · fly in</li>
              <li>arrow keys · pan · esc · reset</li>
            </ul>
            <div className="mt-3 text-[11px] text-zinc-500">
              Prefer dedicated views?{" "}
              <Link to="/tensix" className="text-amber-700 hover:underline">Tensix</Link>
              {" · "}
              <Link to="/noc" className="text-amber-700 hover:underline">NOC</Link>
              {" · "}
              <Link to="/isa" className="text-amber-700 hover:underline">ISA</Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function TourButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/95 ring-1 ring-zinc-300 backdrop-blur shadow-sm text-[11px] mono text-zinc-700 hover:text-amber-700 hover:ring-amber-500 transition"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function CtrlButton({
  onClick,
  children,
  disabled,
  title,
}: {
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="px-1.5 py-1 rounded text-zinc-700 hover:text-amber-700 disabled:text-zinc-700 disabled:cursor-not-allowed transition flex items-center justify-center min-w-[24px]"
    >
      {children}
    </button>
  );
}

function NocToggle({
  label,
  active,
  color,
  onClick,
}: {
  label: string;
  active: boolean;
  color: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-[72px] h-7 rounded-md backdrop-blur text-[10px] mono uppercase tracking-wider flex items-center justify-center gap-1.5 transition ring-1 shadow-sm ${
        active
          ? "bg-white/95 text-zinc-900 ring-zinc-300"
          : "bg-stone-100/90 text-zinc-600 ring-zinc-200"
      }`}
      aria-pressed={active}
    >
      <Network size={10} style={{ color: active ? color : undefined, opacity: active ? 1 : 0.4 }} />
      <span>{label}</span>
    </button>
  );
}

function LegendRow({ color, label, count }: { color: string; label: string; count?: number }) {
  return (
    <div className="flex items-center gap-2 text-zinc-700">
      <span className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />
      <span className="flex-1">{label}</span>
      {count != null && <span className="mono text-zinc-500">{count}</span>}
    </div>
  );
}
