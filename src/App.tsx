/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BrandMark } from '@/src/components/common/BrandMark';
import { ErrorBoundary } from '@/src/components/common/ErrorBoundary';
import { ToastContainer } from '@/src/components/common/ToastContainer';
import { TopNav } from '@/src/components/layout/TopNav';
import { AuthProvider, useAuth } from '@/src/contexts/AuthContext';
import { GhostGridProvider, useGhostGrid } from '@/src/contexts/GhostGridContext';
import { ActivityLogsPage } from '@/src/pages/ActivityLogs/ActivityLogsPage';
import { DashboardPage } from '@/src/pages/Dashboard/DashboardPage';
import { DecoySessionsPage } from '@/src/pages/DecoySessions/DecoySessionsPage';
import { SessionDetailsPage } from '@/src/pages/DecoySessions/SessionDetailsPage';
import { LoginPage } from '@/src/pages/Login/LoginPage';
import { RegisterPage } from '@/src/pages/Register/RegisterPage';
import { ReportsPage } from '@/src/pages/Reports/ReportsPage';
import { SettingsPage } from '@/src/pages/Settings/SettingsPage';
import { SystemHealthPage } from '@/src/pages/SystemHealth/SystemHealthPage';
import { ThreatIntelligencePage } from '@/src/pages/ThreatIntelligence/ThreatIntelligencePage';

function AuthenticatedShell() {
  const { page, dataError } = useGhostGrid();

  const renderPage = () => {
    switch (page) {
      case 'dashboard':
        return <DashboardPage />;
      case 'sessions':
        return <DecoySessionsPage />;
      case 'session-details':
        return <SessionDetailsPage />;
      case 'logs':
        return <ActivityLogsPage />;
      case 'intelligence':
        return <ThreatIntelligencePage />;
      case 'reports':
        return <ReportsPage />;
      case 'health':
        return <SystemHealthPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F16] text-[#E7EDF5] flex flex-col">
      <TopNav />
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5">
        {dataError && (
          <div
            role="alert"
            className="mb-4 px-4 py-3 text-xs text-[#EF6464] bg-[#EF6464]/10 border border-[#EF6464]/35 rounded-md"
          >
            Firestore synchronization error: {dataError}
          </div>
        )}
        <AnimatePresence mode="wait">
          <motion.div
            key={page}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            {renderPage()}
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="border-t border-[#263345] py-3.5 px-4 sm:px-6 text-[11px] text-[#657386]">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>GHOSTGRID — Controlled Cybersecurity Deception Simulation</span>
          <span>All sessions, logs, and files are fictional training data.</span>
        </div>
      </footer>
      <ToastContainer />
    </div>
  );
}

function AppGate() {
  const { user, authReady } = useAuth();
  const [authView, setAuthView] = useState<'login' | 'register'>('login');

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B0F16] text-[#E7EDF5] flex flex-col items-center justify-center gap-3">
        <BrandMark size={36} />
        <p className="text-xs font-mono text-[#8996A8]">Initializing GHOSTGRID...</p>
      </div>
    );
  }

  if (!user) {
    return authView === 'login' ? (
      <LoginPage onGoRegister={() => setAuthView('register')} />
    ) : (
      <RegisterPage onGoLogin={() => setAuthView('login')} />
    );
  }

  return (
    <GhostGridProvider>
      <AuthenticatedShell />
    </GhostGridProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppGate />
      </AuthProvider>
    </ErrorBoundary>
  );
}
