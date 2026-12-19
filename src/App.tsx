import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/States';
import { AdminDashboardLayout } from './layouts/AdminDashboardLayout';
import { UserDashboardLayout } from './layouts/UserDashboardLayout';

import { LandingPage } from './pages/public/LandingPage';
import { LoginPage } from './pages/public/LoginPage';
import { SetupProfilePage } from './pages/public/SetupProfilePage';
import { NotFound } from './pages/NotFound';

import { AdminOverview } from './pages/admin/AdminOverview';
import { AdminDonations } from './pages/admin/AdminDonations';
import { AdminInventory } from './pages/admin/AdminInventory';
import { AdminRequests } from './pages/admin/AdminRequests';
import { AdminTasks } from './pages/admin/AdminTasks';
import { AdminDistributions } from './pages/admin/AdminDistributions';

import { UserOverview } from './pages/user/UserOverview';
import { NewDonation } from './pages/user/NewDonation';
import { MyDonations } from './pages/user/MyDonations';
import { AvailableTasks } from './pages/user/AvailableTasks';
import { MyTasks } from './pages/user/MyTasks';
import { TaskHistory } from './pages/user/TaskHistory';
import { NewRequest } from './pages/user/NewRequest';
import { MyRequests } from './pages/user/MyRequests';
import { ReceivedItems } from './pages/user/ReceivedItems';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';

function LoadingGate() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7FC]">
      <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#DBEAFE] border-t-[#1D5BF5]" />
    </div>
  );
}

function AuthRedirect() {
  const { authReady, firebaseUser, profile, needsProfileSetup } = useAuth();
  if (!authReady) return <LoadingGate />;
  if (!firebaseUser) return <Navigate to="/login" replace />;
  if (needsProfileSetup) return <Navigate to="/setup-profile" replace />;
  if (profile?.role === 'ngo_admin') return <Navigate to="/admin/dashboard" replace />;
  return <Navigate to="/dashboard" replace />;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, isRealAdmin, needsProfileSetup } = useAuth();
  if (!authReady) return <LoadingGate />;
  if (!firebaseUser) return <Navigate to="/login" replace />;
  if (needsProfileSetup) return <Navigate to="/setup-profile" replace />;
  if (!isRealAdmin) return <Navigate to="/dashboard" replace />;
  return <AdminDashboardLayout>{children}</AdminDashboardLayout>;
}

function ProtectedUserRoute({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, profile, needsProfileSetup } = useAuth();
  if (!authReady) return <LoadingGate />;
  if (!firebaseUser) return <Navigate to="/login" replace />;
  if (needsProfileSetup) return <Navigate to="/setup-profile" replace />;
  if (!profile) return <LoadingGate />;
  return <UserDashboardLayout>{children}</UserDashboardLayout>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<LoginPage defaultMode="register" />} />
            <Route path="/setup-profile" element={<SetupProfilePage />} />
            <Route path="/auth-redirect" element={<AuthRedirect />} />

            {/* Dashboard 1: NGO Admin Dashboard */}
            <Route
              path="/admin/dashboard"
              element={
                <AdminRoute>
                  <AdminOverview />
                </AdminRoute>
              }
            />
            <Route
              path="/admin/dashboard/donations"
              element={
                <AdminRoute>
                  <AdminDonations />
                </AdminRoute>
              }
            />
            <Route
              path="/admin/dashboard/inventory"
              element={
                <AdminRoute>
                  <AdminInventory />
                </AdminRoute>
              }
            />
            <Route
              path="/admin/dashboard/requests"
              element={
                <AdminRoute>
                  <AdminRequests />
                </AdminRoute>
              }
            />
            <Route
              path="/admin/dashboard/tasks"
              element={
                <AdminRoute>
                  <AdminTasks />
                </AdminRoute>
              }
            />
            <Route
              path="/admin/dashboard/distributions"
              element={
                <AdminRoute>
                  <AdminDistributions />
                </AdminRoute>
              }
            />
            <Route
              path="/admin/dashboard/profile"
              element={
                <AdminRoute>
                  <ProfilePage />
                </AdminRoute>
              }
            />

            {/* Dashboard 2: Shared User Dashboard (Donor / Volunteer / Shelter) */}
            <Route
              path="/dashboard"
              element={
                <ProtectedUserRoute>
                  <UserOverview />
                </ProtectedUserRoute>
              }
            />
            <Route
              path="/dashboard/new-donation"
              element={
                <ProtectedUserRoute>
                  <NewDonation />
                </ProtectedUserRoute>
              }
            />
            <Route
              path="/dashboard/my-donations"
              element={
                <ProtectedUserRoute>
                  <MyDonations />
                </ProtectedUserRoute>
              }
            />
            <Route
              path="/dashboard/available-tasks"
              element={
                <ProtectedUserRoute>
                  <AvailableTasks />
                </ProtectedUserRoute>
              }
            />
            <Route
              path="/dashboard/my-tasks"
              element={
                <ProtectedUserRoute>
                  <MyTasks />
                </ProtectedUserRoute>
              }
            />
            <Route
              path="/dashboard/task-history"
              element={
                <ProtectedUserRoute>
                  <TaskHistory />
                </ProtectedUserRoute>
              }
            />
            <Route
              path="/dashboard/new-request"
              element={
                <ProtectedUserRoute>
                  <NewRequest />
                </ProtectedUserRoute>
              }
            />
            <Route
              path="/dashboard/my-requests"
              element={
                <ProtectedUserRoute>
                  <MyRequests />
                </ProtectedUserRoute>
              }
            />
            <Route
              path="/dashboard/received-items"
              element={
                <ProtectedUserRoute>
                  <ReceivedItems />
                </ProtectedUserRoute>
              }
            />
            <Route
              path="/dashboard/notifications"
              element={
                <ProtectedUserRoute>
                  <NotificationsPage />
                </ProtectedUserRoute>
              }
            />
            <Route
              path="/dashboard/profile"
              element={
                <ProtectedUserRoute>
                  <ProfilePage />
                </ProtectedUserRoute>
              }
            />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-right" richColors closeButton />
      </AuthProvider>
    </ErrorBoundary>
  );
}
