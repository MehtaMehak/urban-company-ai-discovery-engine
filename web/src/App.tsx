import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { AIAnalysisPage } from './pages/AIAnalysisPage'
import { DashboardPage } from './pages/DashboardPage'
import { FeedbackExplorerPage } from './pages/FeedbackExplorerPage'
import { GoldenSetPage } from './pages/GoldenSetPage'
import { InvestigationPage } from './pages/InvestigationPage'
import { MethodologyPage } from './pages/MethodologyPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="feedback" element={<FeedbackExplorerPage />} />
          <Route path="ai-analysis" element={<AIAnalysisPage />} />
          <Route path="golden-set" element={<GoldenSetPage />} />
          <Route path="investigation" element={<InvestigationPage />} />
          <Route path="methodology" element={<MethodologyPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
