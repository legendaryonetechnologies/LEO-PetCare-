import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { AppShell } from '@/components/AppShell';
import { canAccess, ROLE_LABELS } from '@/lib/permissions';
import { usePetCareStore } from '@/store/usePetCareStore';
import type { ModuleKey } from '@/types';
import { DashboardPage } from '@/pages/DashboardPage';
import { CustomersPage } from '@/pages/CustomersPage';
import { AppointmentsPage } from '@/pages/AppointmentsPage';
import { PackagesPage } from '@/pages/PackagesPage';
import { InventoryPage } from '@/pages/InventoryPage';
import { BillingPage } from '@/pages/BillingPage';
import { GroomingNotesPage } from '@/pages/GroomingNotesPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { SettingsPage } from '@/pages/SettingsPage';

function RoleGuard({ moduleKey, children }: { moduleKey: ModuleKey; children: React.ReactNode }) {
  const role = usePetCareStore((s) => s.preferences.activeRole);
  if (!canAccess(role, moduleKey, 'view')) {
    return (
      <div className="surface-card rounded-2xl p-10 text-center max-w-lg mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-600 flex items-center justify-center mx-auto mb-3">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="font-display font-bold text-lg text-ink">Access Restricted (Demo Role)</h2>
        <p className="text-sm text-ink-secondary mt-1.5">
          The simulated role <strong>{ROLE_LABELS[role]}</strong> does not have view access to this module. Switch roles in the header to explore other views.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
          <div className="surface-card rounded-2xl p-8 max-w-md text-center space-y-3">
            <h1 className="font-display font-bold text-xl text-ink">Something went wrong</h1>
            <p className="text-sm text-ink-secondary">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-lavender-600 text-white text-sm font-semibold cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <BrowserRouter>
          <AppShell>
            <Routes>
              <Route path="/" element={<RoleGuard moduleKey="dashboard"><DashboardPage /></RoleGuard>} />
              <Route path="/customers" element={<RoleGuard moduleKey="customers"><CustomersPage /></RoleGuard>} />
              <Route path="/appointments" element={<RoleGuard moduleKey="appointments"><AppointmentsPage /></RoleGuard>} />
              <Route path="/packages" element={<RoleGuard moduleKey="packages"><PackagesPage /></RoleGuard>} />
              <Route path="/inventory" element={<RoleGuard moduleKey="inventory"><InventoryPage /></RoleGuard>} />
              <Route path="/billing" element={<RoleGuard moduleKey="billing"><BillingPage /></RoleGuard>} />
              <Route path="/grooming-notes" element={<RoleGuard moduleKey="groomingNotes"><GroomingNotesPage /></RoleGuard>} />
              <Route path="/reports" element={<RoleGuard moduleKey="reports"><ReportsPage /></RoleGuard>} />
              <Route path="/settings" element={<RoleGuard moduleKey="settings"><SettingsPage /></RoleGuard>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppShell>
        </BrowserRouter>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
