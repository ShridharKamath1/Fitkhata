import { Navigate, Route, Routes } from 'react-router-dom';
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

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/join/:gymSlug" element={<JoinPage />} />
        <Route path="/pay/:token" element={<CheckoutPage />} />

        {/* Protected multi-tenant owner dashboard */}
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
