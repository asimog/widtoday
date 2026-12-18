"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { BAR_COLOUR, THEME_COOKIE, type ThemeMode } from "@/shared/theme";

const ThemeContext = createContext<{ mode: ThemeMode; setMode: (mode: ThemeMode) => void }>({ mode: "dark", setMode: () => {} });
export const useThemeMode = () => useContext(ThemeContext);

/** Holds the look chosen on this device. Changing it repaints at once and is remembered for a year. */
export function ThemeModeProvider({ initial, children }: { initial: ThemeMode; children: ReactNode }) {
  const [mode, set] = useState(initial);
  const setMode = useCallback((next: ThemeMode) => {
    set(next);
    const root = document.documentElement;
    root.dataset.theme = next;
    root.classList.toggle("dark", next === "dark");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR_COLOUR[next]);
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }, []);
  return <ThemeContext value={{ mode, setMode }}>{children}</ThemeContext>;
}

/** One press between dark and light. */
export function ThemeToggle({ className }: { className?: string }) {
  const { mode, setMode } = useThemeMode();
  const next = mode === "dark" ? "light" : "dark";
  return (
    <button type="button" className={className} role="switch" aria-checked={mode === "dark"} onClick={() => setMode(next)}>
      {mode === "dark" ? <Moon aria-hidden /> : <Sun aria-hidden />}
      <span>{mode === "dark" ? "Dark look" : "Light look"}</span>
      <small>Switch to {next}</small>
    </button>
  );
}
