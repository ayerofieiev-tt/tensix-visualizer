import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Cpu, Grid3x3, Layers, Network, ListTree, Home, Telescope } from "lucide-react";
import { motion } from "framer-motion";

const NAV = [
  { to: "/", label: "Overview", icon: Home },
  { to: "/explore", label: "Explore", icon: Telescope },
  { to: "/chip", label: "Chip", icon: Grid3x3 },
  { to: "/tensix", label: "Tensix", icon: Cpu },
  { to: "/riscv", label: "RISC-V", icon: Layers },
  { to: "/noc", label: "NOC & Memory", icon: Network },
  { to: "/isa", label: "ISA", icon: ListTree },
];

export default function Layout() {
  const loc = useLocation();
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 backdrop-blur bg-white/85 border-b border-zinc-200">
        <div className="max-w-[1400px] mx-auto px-6 py-3 flex items-center gap-6">
          <NavLink to="/" className="flex items-center gap-2 group">
            <div className="relative w-8 h-8">
              <div className="absolute inset-0 rounded-md bg-gradient-to-br from-amber-400 to-orange-600" />
              <div className="absolute inset-[3px] rounded-sm bg-white grid grid-cols-3 grid-rows-3 gap-[2px] p-[2px]">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="bg-amber-500/90" />
                ))}
              </div>
            </div>
            <div className="flex flex-col leading-tight">
              <span className="text-xs uppercase tracking-[0.18em] text-amber-600 mono">Blackhole</span>
              <span className="text-sm font-semibold text-zinc-900">Architecture Explorer</span>
            </div>
          </NavLink>

          <nav className="flex items-center gap-1 ml-2">
            {NAV.map((n) => {
              const active = loc.pathname === n.to || (n.to !== "/" && loc.pathname.startsWith(n.to));
              const Icon = n.icon;
              return (
                <NavLink
                  key={n.to}
                  to={n.to}
                  className={`relative px-3 py-1.5 text-sm rounded-md flex items-center gap-1.5 transition ${
                    active ? "text-amber-700" : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  <Icon size={14} />
                  <span>{n.label}</span>
                  {active && (
                    <motion.div
                      layoutId="nav-pill"
                      className="absolute inset-0 -z-10 bg-amber-100 ring-1 ring-amber-300 rounded-md"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    />
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-3 text-[11px] text-zinc-500 mono">
            <span>TT_VERSION = 1</span>
            <span className="w-1 h-1 rounded-full bg-zinc-400" />
            <a href="https://github.com/tenstorrent/ttsim" className="hover:text-zinc-800" target="_blank" rel="noreferrer">
              ttsim source
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-zinc-200 mt-12">
        <div className="max-w-[1400px] mx-auto px-6 py-6 text-xs text-zinc-500 flex flex-wrap items-center gap-4 mono">
          <span>Generated from <code className="text-zinc-700">ttsim-private/src</code> by a team of Claude exploration agents.</span>
          <span className="ml-auto">Click any tile, unit, or instruction for details from the simulator source.</span>
        </div>
      </footer>
    </div>
  );
}
