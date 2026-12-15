"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";

import { PwaRegister } from "@/components/pwa-register";
import { ToastProvider } from "@/components/ui/toast";

export type Theme = "light" | "dark" | "system";
export type ThemePalette =
  | "clinical-teal"
  | "modern-minimal"
  | "sage-garden"
  | "vercel";

interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: "light" | "dark";
  palette: ThemePalette;
  mounted: boolean;
  setTheme: (theme: Theme) => void;
  setPalette: (palette: ThemePalette) => void;
}

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: "light",
  resolvedTheme: "light",
  palette: "clinical-teal",
  mounted: false,
  setTheme: () => undefined,
  setPalette: () => undefined,
});

const emptySubscribe = () => () => {};

function subscribeSystemTheme(callback: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getSystemThemeSnapshot(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function subscribeStorageTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("caresense-theme-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("caresense-theme-change", callback);
  };
}

function getStoredThemeSnapshot(): Theme {
  const saved = window.localStorage.getItem("caresense-theme");
  if (saved === "light" || saved === "dark" || saved === "system") {
    return saved;
  }
  return "light";
}

function subscribeStoragePalette(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("caresense-palette-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("caresense-palette-change", callback);
  };
}

function getStoredPaletteSnapshot(): ThemePalette {
  const saved = window.localStorage.getItem("caresense-palette");
  if (
    saved === "clinical-teal" ||
    saved === "modern-minimal" ||
    saved === "sage-garden" ||
    saved === "vercel"
  ) {
    return saved;
  }
  return "clinical-teal";
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: false,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const theme = React.useSyncExternalStore<Theme>(
    subscribeStorageTheme,
    getStoredThemeSnapshot,
    () => "light"
  );
  const palette = React.useSyncExternalStore<ThemePalette>(
    subscribeStoragePalette,
    getStoredPaletteSnapshot,
    () => "clinical-teal"
  );
  const systemTheme = React.useSyncExternalStore<"light" | "dark">(
    subscribeSystemTheme,
    getSystemThemeSnapshot,
    () => "light"
  );

  const resolvedTheme = theme === "system" ? systemTheme : theme;

  React.useEffect(() => {
    if (!mounted) return;
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(resolvedTheme);
    root.setAttribute("data-palette", palette);
  }, [mounted, resolvedTheme, palette]);

  const setTheme = React.useCallback((next: Theme) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("caresense-theme", next);
      window.dispatchEvent(new Event("caresense-theme-change"));
    }
  }, []);

  const setPalette = React.useCallback((next: ThemePalette) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("caresense-palette", next);
      window.dispatchEvent(new Event("caresense-palette-change"));
    }
  }, []);

  const themeValue = React.useMemo(
    () => ({ theme, resolvedTheme, palette, mounted, setTheme, setPalette }),
    [theme, resolvedTheme, palette, mounted, setTheme, setPalette]
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeContext.Provider value={themeValue}>
        <MotionConfig reducedMotion="user">
          <PwaRegister />
          <ToastProvider>{children}</ToastProvider>
        </MotionConfig>
      </ThemeContext.Provider>
    </QueryClientProvider>
  );
}

export function useTheme() {
  return React.useContext(ThemeContext);
}
