import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { DatasetProvider } from './context/DatasetContext';
import { AdvisoryPage } from './pages/AdvisoryPage';
import { AgentPage } from './pages/AgentPage';
import { CareersPage } from './pages/CareersPage';
import { ExperiencePage } from './pages/ExperiencePage';
import { ExplorerPage } from './pages/ExplorerPage';
import { IntelligencePage } from './pages/IntelligencePage';
import { MacroPage } from './pages/MacroPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { OverviewPage } from './pages/OverviewPage';
import { SalaryPage } from './pages/SalaryPage';
import { SkillsPage } from './pages/SkillsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <DatasetProvider>
        <BrowserRouter>
          <AppShell>
            <Routes>
              <Route path="/" element={<Navigate to="/overview" replace />} />
              <Route path="/overview" element={<OverviewPage />} />
              <Route path="/careers" element={<CareersPage />} />
              <Route path="/skills" element={<SkillsPage />} />
              <Route path="/salary" element={<SalaryPage />} />
              <Route path="/experience" element={<ExperiencePage />} />
              <Route path="/macro" element={<MacroPage />} />
              <Route path="/advisory" element={<AdvisoryPage />} />
              <Route path="/explorer" element={<ExplorerPage />} />
              <Route path="/intelligence" element={<IntelligencePage />} />
              <Route path="/agent" element={<AgentPage />} />
              <Route path="/monitoring" element={<MonitoringPage />} />
            </Routes>
          </AppShell>
        </BrowserRouter>
      </DatasetProvider>
    </QueryClientProvider>
  );
}

export default App;
