import { Navigate, Route, Routes } from "react-router-dom";
import { Shell } from "./components/Shell";
import { ListPage } from "./pages/runs/ListPage";
import { NewRunPage } from "./pages/runs/NewRunPage";
import { ResultPage } from "./pages/runs/ResultPage";
import { SettingsPage } from "./pages/settings/SettingsPage";
import { Workspace } from "./pages/laboratories/Workspace";
import { SeguimientoDetailPage } from "./pages/seguimiento/SeguimientoDetailPage";
import { SeguimientoListPage } from "./pages/seguimiento/SeguimientoListPage";

export function App() {
  return <Routes>
    <Route path="/" element={<Navigate to="/laboratorios" replace />} />
    <Route path="/corridas/nueva" element={<Shell title="Nueva corrida"><NewRunPage /></Shell>} />
    <Route path="/corridas/:id" element={<Shell title="Resultado"><ResultPage /></Shell>} />
    <Route path="/corridas" element={<Shell title="Corridas"><ListPage /></Shell>} />
    <Route path="/laboratorios" element={<Shell title="Laboratorios"><Workspace /></Shell>} />
    <Route path="/laboratorios/:labId" element={<Shell title="Laboratorios"><Workspace /></Shell>} />
    <Route path="/seguimiento" element={<Shell title="Seguimiento"><SeguimientoListPage /></Shell>} />
    <Route path="/seguimiento/:id" element={<Shell title="Seguimiento"><SeguimientoDetailPage /></Shell>} />
    <Route path="/ajustes" element={<Shell title="Ajustes"><SettingsPage /></Shell>} />
    <Route path="*" element={<Navigate to="/laboratorios" replace />} />
  </Routes>;
}
