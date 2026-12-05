import { create } from "zustand";
import { persist } from "zustand/middleware";

export const ROLE_DASHBOARD_PATH = {
  SUPER_ADMIN: "/super-admin",
  HOSPITAL_ADMIN: "/hospital-admin",
  DOCTOR: "/doctor",
  PATIENT: "/patient",
};

export const useAuthStore = create(
  persist(
    (set) => ({
      access: null,
      refresh: null,
      user: null,
      language: "en",
      setSession: ({ access, refresh, user }) =>
        set((state) => ({
          access: access ?? state.access,
          refresh: refresh ?? state.refresh,
          user: user ?? state.user,
          language: user?.preferred_language || state.language,
        })),
      setUser: (user) => set({ user }),
      setLanguage: (language) => set({ language }),
      clearSession: () => set({ access: null, refresh: null, user: null }),
    }),
    {
      name: "swasthik-auth-session",
      partialize: (state) => ({
        access: state.access,
        refresh: state.refresh,
        user: state.user,
        language: state.language,
      }),
    }
  )
);
