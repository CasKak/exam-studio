import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { ToastProvider } from './components/Toast';
import { Layout } from './components/Layout';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const MindMapPage = lazy(() =>
  import('./pages/MindMapPage').then((m) => ({ default: m.MindMapPage })),
);
const PracticeBuilderPage = lazy(() =>
  import('./pages/PracticeBuilderPage').then((m) => ({ default: m.PracticeBuilderPage })),
);
const ExamSessionPage = lazy(() =>
  import('./pages/ExamSessionPage').then((m) => ({ default: m.ExamSessionPage })),
);
const WrongBookPage = lazy(() =>
  import('./pages/WrongBookPage').then((m) => ({ default: m.WrongBookPage })),
);
const BankManagerPage = lazy(() =>
  import('./pages/BankManagerPage').then((m) => ({ default: m.BankManagerPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

const RouteFallback: React.FC = () => (
  <div className="mx-auto max-w-5xl p-8">
    <div className="surface-card p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
      页面加载中...
    </div>
  </div>
);

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppProvider>
          <Layout>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/mindmap" element={<MindMapPage />} />
                <Route path="/practice" element={<PracticeBuilderPage />} />
                <Route path="/exam/:sessionId" element={<ExamSessionPage />} />
                <Route path="/wrong-book" element={<WrongBookPage />} />
                <Route path="/banks" element={<BankManagerPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </Layout>
        </AppProvider>
      </ToastProvider>
    </BrowserRouter>
  );
};

export default App;
