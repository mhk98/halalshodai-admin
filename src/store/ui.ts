import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Lang = 'bn' | 'en';

interface UiState {
  lang: Lang;
  sidebarOpen: boolean;
  setLang: (lang: Lang) => void;
  toggleSidebar: (open?: boolean) => void;
}

/** UI preferences (language) persist per browser; safe to lose. */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      lang: 'bn',
      sidebarOpen: false,
      setLang: (lang) => {
        document.documentElement.lang = lang;
        set({ lang });
      },
      toggleSidebar: (open) => set((s) => ({ sidebarOpen: open ?? !s.sidebarOpen })),
    }),
    { name: 'admin-ui', partialize: (s) => ({ lang: s.lang }) },
  ),
);
