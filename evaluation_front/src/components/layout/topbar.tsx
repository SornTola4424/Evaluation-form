"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Sun,
  Moon,
  Globe,
  LogOut,
  User,
  Settings,
  Menu,
  CheckCircle2,
} from "lucide-react";
import { useAuth, useTheme } from "@/app/providers";
import { UserAvatar } from "@/components/ui/avatar";

interface TopbarProps {
  onMobileMenuToggle?: () => void;
}

export function Topbar({ onMobileMenuToggle }: TopbarProps) {
  const router = useRouter();
  const { user, setUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [currentLocale, setCurrentLocale] = useState("en");

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      router.push("/login");
      router.refresh();
    } catch {
      router.push("/login");
    }
  };

  const toggleLanguage = () => {
    const nextLocale = currentLocale === "en" ? "km" : "en";
    setCurrentLocale(nextLocale);
    document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000`;
    router.refresh();
  };

  return (
    <header className="h-16 px-6 bg-card/80 backdrop-blur-md border-b border-border sticky top-0 z-20 flex items-center justify-between">
      {/* Left: Mobile Toggle & Page Title */}
      <div className="flex items-center gap-4">
        {onMobileMenuToggle && (
          <button
            onClick={onMobileMenuToggle}
            className="p-2 rounded-lg text-muted-foreground hover:bg-accent md:hidden"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div>
          <h1 className="font-semibold text-foreground text-base">
            Annual Performance & 360° Review
          </h1>
          <p className="text-xs text-muted-foreground hidden sm:block">
            Academic Year 2026-2027 • Free Edition
          </p>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-3">
        {/* Language Switcher */}
        <button
          onClick={toggleLanguage}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-border text-foreground hover:bg-accent transition-colors"
          title="Switch Language (English / ភាសាខ្មែរ)"
        >
          <Globe className="w-3.5 h-3.5 text-blue-600" />
          <span>{currentLocale === "en" ? "English" : "ភាសាខ្មែរ"}</span>
        </button>

        {/* Dark Mode Toggle */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-lg border border-border text-foreground hover:bg-accent transition-colors"
          title={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
        >
          {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-400" />}
        </button>

        {/* Notification Bell */}
        <div className="relative">
          <button
            onClick={() => setNotifDropdownOpen(!notifDropdownOpen)}
            className="p-2 rounded-lg border border-border text-foreground hover:bg-accent transition-colors relative"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-600" />
          </button>

          {notifDropdownOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-card rounded-2xl shadow-xl border border-border p-4 z-50">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <span className="font-semibold text-sm">Notifications</span>
                <span className="text-xs text-blue-600 cursor-pointer hover:underline">
                  Mark all read
                </span>
              </div>
              <div className="py-3 space-y-3">
                <div className="flex gap-3 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-foreground">Schema Verified</p>
                    <p className="text-muted-foreground text-[11px]">
                      PKG_EVALUATION is valid and compiled with 0 errors.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Menu */}
        <div className="relative">
          <button
            onClick={() => setUserDropdownOpen(!userDropdownOpen)}
            className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full border border-border hover:bg-accent transition-colors"
          >
            <UserAvatar userId={user?.id} name={user?.full_name || user?.username} size={30} />
            <span className="text-xs font-medium text-foreground hidden sm:block max-w-[120px] truncate">
              {user?.full_name || user?.username || "Account"}
            </span>
          </button>

          {userDropdownOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-card rounded-2xl shadow-xl border border-border p-2 z-50">
              <div className="px-3 py-2 border-b border-border">
                <p className="text-sm font-semibold text-foreground truncate">{user?.full_name || user?.username}</p>
                <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {user?.roles?.map((r) => (
                    <span
                      key={r}
                      className="px-1.5 py-0.5 bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 rounded text-[10px] font-medium"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>

              <div className="py-1">
                <button
                  onClick={() => router.push("/profile")}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl hover:bg-accent text-foreground text-left"
                >
                  <User className="w-4 h-4 text-muted-foreground" />
                  My Profile
                </button>
                <button
                  onClick={() => router.push("/settings")}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl hover:bg-accent text-foreground text-left"
                >
                  <Settings className="w-4 h-4 text-muted-foreground" />
                  Preferences
                </button>
              </div>

              <div className="pt-1 border-t border-border">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl hover:bg-red-50 text-red-600 dark:hover:bg-red-950/40 text-left"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
