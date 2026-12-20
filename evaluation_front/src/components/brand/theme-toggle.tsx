"use client";

import { Moon, Sun } from "lucide-react";
import { useLanguage, useTheme } from "@/app/providers";

/** Switches the whole site, sky included, between white and dark. */
export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const label = theme === "dark" ? t("Light mode", "ផ្ទៃភ្លឺ") : t("Dark mode", "ផ្ទៃងងឹត");
  return (
    <button
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className="p-2.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10"
    >
      {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}
