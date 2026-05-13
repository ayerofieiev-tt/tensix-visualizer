import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import Overview from "./pages/Overview";
import ExplorerPage from "./pages/Explorer";
import ChipPage from "./pages/Chip";
import TensixPage from "./pages/Tensix";
import RiscvPage from "./pages/Riscv";
import NocPage from "./pages/Noc";
import IsaPage from "./pages/Isa";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Overview />} />
        <Route path="explore" element={<ExplorerPage />} />
        <Route path="chip" element={<ChipPage />} />
        <Route path="tensix" element={<TensixPage />} />
        <Route path="riscv" element={<RiscvPage />} />
        <Route path="noc" element={<NocPage />} />
        <Route path="isa" element={<IsaPage />} />
      </Route>
    </Routes>
  );
}
