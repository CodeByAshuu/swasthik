import { useAuthStore } from "../../store/authStore";
import SuperAdminDashboardPage from "./SuperAdminDashboardPage";
import HospitalAdminDashboardPage from "./HospitalAdminDashboardPage";

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  if (user?.role === "SUPER_ADMIN") {
    return <SuperAdminDashboardPage />;
  }
  return <HospitalAdminDashboardPage />;
}
