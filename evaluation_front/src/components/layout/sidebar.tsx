"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth, useLanguage } from "@/app/providers";
import { LogoMark } from "@/components/brand/logo";
import { isCurrent, navigationFor } from "./navigation";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  /** On phones the menu is a drawer over the page */
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ collapsed, onToggle, open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { t } = useLanguage();
  const narrow = collapsed && !open;

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-slate-900/50 md:hidden" onClick={onClose} aria-hidden />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex flex-col bg-night-900 text-white dark:border-r dark:border-slate-800 transition-all duration-200",
          "md:sticky md:top-0 md:h-screen md:z-30 md:translate-x-0 md:visible",
          open ? "translate-x-0" : "-translate-x-full invisible",
          narrow ? "w-64 md:w-20" : "w-64"
        )}
      >
        <div className="h-16 flex items-center justify-between gap-2 px-4">
          <Link href="/dashboard" onClick={onClose} className="flex items-center gap-3 min-w-0">
            <LogoMark className={cn("w-9 h-9", narrow && "md:ml-1.5")} />
            {!narrow && (
              <span className="font-semibold text-[15px] truncate">
                {t("Evaluation System", "ប្រព័ន្ធវាយតម្លៃ")}
              </span>
            )}
          </Link>
          <button
            onClick={onClose}
            aria-label={t("Close menu", "បិទម៉ឺនុយ")}
            className="md:hidden p-2 rounded-lg text-slate-300 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-3 py-4 space-y-5">
          {navigationFor(user).map((group, i) => (
            <div key={i} className="space-y-1">
              {group.title && !narrow && (
                <p className="px-3 pb-1 text-xs text-slate-400">
                  {t(group.title, group.titleKm!)}
                </p>
              )}
              {group.items.map((item) => {
                const active = isCurrent(item, pathname);
                const label = t(item.title, item.titleKm);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    title={narrow ? label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors focus-visible:outline-gold-500",
                      narrow && "md:justify-center",
                      active
                        ? "bg-white/10 text-white before:absolute before:left-0 before:inset-y-2.5 before:w-[3px] before:rounded-full before:bg-gold-500"
                        : "text-slate-300 hover:text-white hover:bg-white/5"
                    )}
                  >
                    <item.icon className={cn("w-5 h-5 shrink-0", active ? "text-gold-500" : "text-slate-400")} />
                    {!narrow && <span className="truncate">{label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <button
          onClick={onToggle}
          className="hidden md:flex items-center gap-3 px-6 py-3 border-t border-white/10 text-xs font-medium text-slate-400 hover:text-white"
          aria-label={collapsed ? t("Expand menu", "ពង្រីកម៉ឺនុយ") : t("Collapse menu", "បង្រួមម៉ឺនុយ")}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          {!collapsed && <span>{t("Collapse menu", "បង្រួមម៉ឺនុយ")}</span>}
        </button>
      </aside>
    </>
  );
}
