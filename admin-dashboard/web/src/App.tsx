/**
 * Admin Dashboard App - Main Router
 */
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./hooks/useAuth";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AppShell } from "./components/AppShell";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { UsersPage } from "./pages/UsersPage";
import { FarmsPage } from "./pages/FarmsPage";
import { AuditPage } from "./pages/AuditPage";
import { AlertsPage } from "./pages/AlertsPage";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/app"
            element={
              <ProtectedRoute>
                <AppShell>
                  <DashboardPage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/app/users"
            element={
              <ProtectedRoute>
                <AppShell>
                  <UsersPage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/app/farms"
            element={
              <ProtectedRoute>
                <AppShell>
                  <FarmsPage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/app/alerts"
            element={
              <ProtectedRoute>
                <AppShell>
                  <AlertsPage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/app/audit"
            element={
              <ProtectedRoute>
                <AppShell>
                  <AuditPage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route path="/" element={<Navigate to="/app" replace />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
