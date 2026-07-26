import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell/AppShell'
import { CatalogPage } from './pages/CatalogPage/CatalogPage'
import { DemoPage } from './pages/DemoPage/DemoPage'
import { QuickPickPage } from './pages/QuickPickPage/QuickPickPage'
import { WatchPage } from './pages/WatchPage/WatchPage'

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<CatalogPage />} />
        <Route path="/quick-pick" element={<QuickPickPage />} />
        <Route path="/watch/:id" element={<WatchPage />} />
        <Route path="/demo" element={<DemoPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  )
}
