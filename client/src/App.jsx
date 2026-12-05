import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import Landing from "./pages/public/Landing.jsx";
import LoginPage from "./pages/public/LoginPage";
import HospitalApplyPage from "./pages/public/HospitalApplyPage";
import ActivateAccountPage from "./pages/public/ActivateAccountPage";
import ForgotPasswordPage from "./pages/public/ForgotPasswordPage";
import SuperAdminDashboardPage from "./pages/admin/SuperAdminDashboardPage";
import HospitalAdminDashboardPage from "./pages/admin/HospitalAdminDashboardPage";
import DoctorDashboardPage from "./pages/doctor/DashboardPage";
import PatientDashboardPage from "./pages/patient/DashboardPage";
import DocumentsPage from "./pages/patient/DocumentsPage.jsx";
import { api } from "./services/api";
import { ROLE_DASHBOARD_PATH, useAuthStore } from "./store/authStore";

function RoleProtectedRoute({ allowedRoles, children }) {
  const { access, user } = useAuthStore();
  if (!access || !user) {
    return <Navigate to="/login" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={ROLE_DASHBOARD_PATH[user.role] || "/login"} replace />;
  }
  return children;
}

export default function App() {
  const { access, setUser, clearSession } = useAuthStore();

  useEffect(() => {
    if (!access) return;
    api
      .get("/auth/me/")
      .then(({ data }) => setUser(data))
      .catch(() => clearSession());
  }, [access, setUser, clearSession]);

  return (
    <BrowserRouter>
      <Toaster position="top-right" />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/hospital-apply" element={<HospitalApplyPage />} />
        <Route path="/for-hospitals" element={<HospitalApplyPage />} />
        <Route path="/activate" element={<ActivateAccountPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        <Route
          path="/super-admin"
          element={
            <RoleProtectedRoute allowedRoles={["SUPER_ADMIN"]}>
              <SuperAdminDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/hospital-admin"
          element={
            <RoleProtectedRoute allowedRoles={["HOSPITAL_ADMIN"]}>
              <HospitalAdminDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/doctor"
          element={
            <RoleProtectedRoute allowedRoles={["DOCTOR"]}>
              <DoctorDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/patient"
          element={
            <RoleProtectedRoute allowedRoles={["PATIENT"]}>
              <PatientDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/ocr"
          element={
            <RoleProtectedRoute allowedRoles={["PATIENT", "DOCTOR"]}>
              <DocumentsPage />
            </RoleProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
