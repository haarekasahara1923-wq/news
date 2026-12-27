"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { SessionProvider } from "next-auth/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { dictionaries, type Dictionary, type Locale } from "@/lib/i18n/dictionaries";

type Theme = "light" | "dark";

interface AppContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: Dictionary;
  theme: Theme;
  toggleTheme: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const listeners = new Set<() => void>();
function subscribePrefs(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function notifyPrefs() {
  listeners.forEach((cb) => cb());
}

function getLocaleSnapshot(): Locale {
  const saved = localStorage.getItem("goonj_locale");
  return saved === "en" || saved === "hi" ? saved : "hi";
}

function getThemeSnapshot(): Theme {
  const saved = localStorage.getItem("goonj_theme");
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30 * 1000,
            retry: 1,
          },
        },
      })
  );

  const locale = useSyncExternalStore<Locale>(
    subscribePrefs,
    getLocaleSnapshot,
    () => "hi"
  );

  const theme = useSyncExternalStore<Theme>(
    subscribePrefs,
    getThemeSnapshot,
    () => "light"
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore SW registration failure in unsupported environments
      });
    }
  }, []);

  const setLocale = (loc: Locale) => {
    localStorage.setItem("goonj_locale", loc);
    document.cookie = `goonj_locale=${loc}; path=/; max-age=31536000; SameSite=Lax`;
    notifyPrefs();
    router.refresh();
  };

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    localStorage.setItem("goonj_theme", next);
    notifyPrefs();
  };

  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>
        <AppContext.Provider
          value={{
            locale,
            setLocale,
            t: dictionaries[locale],
            theme,
            toggleTheme,
          }}
        >
          {children}
        </AppContext.Provider>
      </QueryClientProvider>
    </SessionProvider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProviders");
  }
  return ctx;
}
