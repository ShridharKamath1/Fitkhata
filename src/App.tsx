import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DashboardLayout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { JoinPage } from './pages/JoinPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OverviewPage } from './pages/OverviewPage';
import { MembersPage } from './pages/MembersPage';
import { QrOnboardingPage } from './pages/QrOnboardingPage';
import { WhatsAppSimulatorPage } from './pages/WhatsAppSimulatorPage';
import { AutomationPage } from './pages/AutomationPage';
import { PlansSettingsPage } from './pages/PlansSettingsPage';
import { SuperAdminProvider } from './context/SuperAdminContext';
import { SuperAdminLoginPage } from './pages/SuperAdminLoginPage';
import { SuperAdminDashboardPage } from './pages/SuperAdminDashboardPage';
import { useSuperAdmin } from './context/SuperAdminContext';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { owner, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-slate-500">
        Loading FitKhata...
      </div>
    );
  }
  if (!owner) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function SuperAdminProtectedRoute({ children }: { children: React.ReactNode }) {
  const { admin, loading } = useSuperAdmin();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f7f6] text-sm text-slate-500">
        Loading administration console…
      </div>
    );
  }
  if (!admin) return <Navigate to="/super-admin/login" replace />;
  return <>{children}</>;
}

function GymOwnerApp() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/join/:gymSlug" element={<JoinPage />} />
        <Route path="/pay/:token" element={<CheckoutPage />} />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<OverviewPage />} />
          <Route path="members" element={<MembersPage />} />
          <Route path="qr" element={<QrOnboardingPage />} />
          <Route path="whatsapp" element={<WhatsAppSimulatorPage />} />
          <Route path="automation" element={<AutomationPage />} />
          <Route path="plans" element={<PlansSettingsPage />} />
        </Route>

        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  );
}

function SuperAdminApp() {
  return (
    <SuperAdminProvider>
      <Routes>
        <Route path="/super-admin/login" element={<SuperAdminLoginPage />} />
        <Route
          path="/super-admin"
          element={
            <SuperAdminProtectedRoute>
              <SuperAdminDashboardPage />
            </SuperAdminProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/super-admin" replace />} />
      </Routes>
    </SuperAdminProvider>
  );
}

export default function App() {
  const location = useLocation();
  return location.pathname.startsWith('/super-admin') ? <SuperAdminApp /> : <GymOwnerApp />;
}
