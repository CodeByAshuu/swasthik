import { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "../../services/api";
import { useAuthStore } from "../../store/authStore";
import BrandLogo from "./BrandLogo";

export default function PortalShell({
  title,
  subtitle,
  badge,
  navItems = [],
  activeTab,
  onTabChange,
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, clearSession } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await api.post("/auth/logout/");
    } catch {
      // Clear local session regardless
    } finally {
      clearSession();
      toast.success("Signed out securely");
      navigate("/login", { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-surface-container-lowest/95 backdrop-blur border-b border-outline-variant px-4 py-3 sm:px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-outline-variant bg-surface-container-low text-on-surface cursor-pointer shrink-0"
              aria-label="Toggle navigation menu"
            >
              <span className="material-symbols-outlined text-title-lg">
                {mobileMenuOpen ? "close" : "menu"}
              </span>
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo />
              {badge && (
                <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-variant text-primary font-mono text-label-sm">
                  {badge}
                </span>
              )}
              {subtitle && (
                <p className="hidden md:block font-label text-label-md text-on-surface-variant truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex flex-col items-end">
              <span className="font-label text-label-lg text-on-surface">{user?.full_name}</span>
              <span className="font-mono text-label-md text-primary">{user?.login_id}</span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-surface-container-low hover:bg-surface-container text-on-surface border border-outline-variant font-label text-label-md transition-colors duration-150 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md">logout</span>
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 sm:px-6 flex flex-col lg:flex-row gap-6">
        {/* Sidebar Navigation */}
        <aside
          className={`${
            mobileMenuOpen ? "block" : "hidden"
          } lg:block w-full lg:w-64 shrink-0`}
        >
          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-3 flex flex-col gap-1 sticky top-24">
            <div className="px-3 py-2 border-b border-outline-variant mb-1">
              <p className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                {title}
              </p>
              <p className="font-mono text-label-md text-primary mt-0.5">{user?.login_id}</p>
            </div>
            {navItems.map((item) => {
              const active = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onTabChange(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md font-label text-label-lg text-left transition-colors duration-150 cursor-pointer ${
                    active
                      ? "bg-surface-variant text-primary border border-primary/30"
                      : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-title-md">{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === "number" && item.count > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary text-label-sm font-mono">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Content Area */}
        <main className="flex-1 min-w-0 flex flex-col gap-6">{children}</main>
      </div>
    </div>
  );
}
