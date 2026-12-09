"use client";

import React, { useState, useEffect } from "react";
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
  AlertCircle,
  ExternalLink,
  Loader2,
  ShieldCheck,
  ChevronDown,
  LayoutDashboard,
  Users,
  RotateCw,
} from "lucide-react";
import { useAuth, useTheme, useLanguage } from "@/app/providers";
import { UserAvatar } from "@/components/ui/avatar";

interface TopbarProps {
  onMobileMenuToggle?: () => void;
}

interface InAppNotification {
  id: number;
  title: string;
  message: string;
  link_url?: string;
  status: string;
  created_at: string;
}

export function Topbar({ onMobileMenuToggle }: TopbarProps) {
  const router = useRouter();
  const { user, setUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { locale, toggleLanguage, t } = useLanguage();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [adminDropdownOpen, setAdminDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [avatarTimestamp, setAvatarTimestamp] = useState<number>(0);

  useEffect(() => {
    const onAvatarUpdated = () => setAvatarTimestamp(Date.now());
    window.addEventListener("avatar-updated", onAvatarUpdated);
    return () => window.removeEventListener("avatar-updated", onAvatarUpdated);
  }, []);

  const userRoles = user?.roles || [];
  const isAdminUser = Boolean(
    user?.is_superuser ||
      user?.is_staff ||
      userRoles.includes("ADMIN") ||
      userRoles.includes("SUPER_ADMIN") ||
      userRoles.includes("HR_ADMIN")
  );
  const roleLabel =
    user?.is_superuser ||
    user?.is_staff ||
    userRoles.includes("ADMIN") ||
    userRoles.includes("SUPER_ADMIN") ||
    userRoles.includes("HR_ADMIN")
      ? t("Admin", "អ្នកគ្រប់គ្រង")
      : user?.user_type === "TEACHER" || userRoles.includes("TEACHER")
      ? t("Teacher", "គ្រូបង្រៀន")
      : t("Student", "សិស្សនិស្សិត");

  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [notifLoading, setNotifLoading] = useState(false);

  const fetchNotifications = async () => {
    try {
      setNotifLoading(true);
      const res = await fetch("/api/proxy/v1/notifications/");
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unread_count || 0);
      }
    } catch {
      // ignore
    } finally {
      setNotifLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();

    // Auto-refresh notifications every 10 seconds in background
    const interval = setInterval(fetchNotifications, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await fetch("/api/proxy/v1/notifications/mark-all-read/", { method: "POST" });
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, status: "READ" })));
    } catch {
      // ignore
    }
  };

  const handleNotificationClick = async (notif: InAppNotification) => {
    if (notif.status !== "READ") {
      fetch(`/api/proxy/v1/notifications/${notif.id}/read/`, { method: "POST" }).catch(() => {});
      setUnreadCount((c) => Math.max(0, c - 1));
      setNotifications((prev) => prev.map((n) => n.id === notif.id ? { ...n, status: "READ" } : n));
    }
    setNotifDropdownOpen(false);
    if (notif.link_url) {
      router.push(notif.link_url);
    }
  };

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

  return (
    <header className="h-16 px-6 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 sticky top-0 z-20 flex items-center justify-between transition-colors">
      {/* Left: Mobile Toggle & Page Title */}
      <div className="flex items-center gap-4">
        {onMobileMenuToggle && (
          <button
            onClick={onMobileMenuToggle}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div>
          <h1 className="font-semibold text-slate-900 dark:text-white text-base">
            Annual Performance & 360° Review
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
            Academic Year 2026-2027 • Free Edition
          </p>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-3">
        {/* Language Switcher */}
        <button
          onClick={toggleLanguage}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title={locale === "en" ? "ប្តូរទៅភាសាខ្មែរ" : "Switch to English"}
        >
          <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span className="font-medium">{locale === "en" ? "English" : "ភាសាខ្មែរ"}</span>
        </button>

        {/* Dark Mode Toggle */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
        >
          {theme === "light" ? <Moon className="w-4 h-4 text-slate-700" /> : <Sun className="w-4 h-4 text-amber-400" />}
        </button>

        {/* Notification Bell */}
        <div className="relative">
          <button
            onClick={() => setNotifDropdownOpen(!notifDropdownOpen)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-[10px] font-bold text-white flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notifDropdownOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-4 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-slate-900 dark:text-white">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
                      {unreadCount} unread
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="py-2 max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {notifLoading && notifications.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1 text-blue-600" />
                    Loading notifications...
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No notifications yet.
                  </div>
                ) : (
                  notifications.map((notif) => (
                    <div
                      key={notif.id}
                      onClick={() => handleNotificationClick(notif)}
                      className={`py-2.5 px-2 rounded-xl flex items-start gap-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors ${
                        notif.status !== "READ" ? "bg-blue-50/50 dark:bg-blue-950/30" : ""
                      }`}
                    >
                      <div className="shrink-0 mt-0.5">
                        {notif.status !== "READ" ? (
                          <span className="w-2 h-2 rounded-full bg-blue-600 block mt-1" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`text-xs ${notif.status !== "READ" ? "font-semibold text-slate-900 dark:text-slate-100" : "text-slate-600 dark:text-slate-400"}`}>
                          {notif.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                          {notif.message}
                        </p>
                        {notif.link_url && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-blue-600 dark:text-blue-400 mt-1 font-medium">
                            <span>Open</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Admin Quick Dropdown */}
        {isAdminUser && (
          <div className="relative">
            <button
              onClick={() => setAdminDropdownOpen(!adminDropdownOpen)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t("Admin", "អ្នកគ្រប់គ្រង")}</span>
              <ChevronDown className="w-3 h-3 opacity-80" />
            </button>

            {adminDropdownOpen && (
              <div className="absolute right-0 mt-2 w-52 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-1.5 z-50">
                <button
                  onClick={() => {
                    setAdminDropdownOpen(false);
                    router.push("/dashboard");
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-blue-600" />
                  <span>{t("Go to Dashboard", "ទៅកាន់ផ្ទាំងគ្រប់គ្រង")}</span>
                </button>
                <button
                  onClick={() => {
                    setAdminDropdownOpen(false);
                    router.push("/admin/users");
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t("User Management", "គ្រប់គ្រងអ្នកប្រើប្រាស់")}</span>
                </button>
                <button
                  onClick={() => {
                    setAdminDropdownOpen(false);
                    router.push("/admin/cycles");
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RotateCw className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t("Cycles & Scope", "វដ្តវាយតម្លៃ")}</span>
                </button>
                <button
                  onClick={() => {
                    setAdminDropdownOpen(false);
                    router.push("/admin/settings");
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t("System Admin", "ការគ្រប់គ្រងប្រព័ន្ធ")}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* User Profile Menu */}
        <div className="relative">
          <button
            onClick={() => setUserDropdownOpen(!userDropdownOpen)}
            className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <UserAvatar
              userId={user?.id}
              name={user?.full_name || user?.username}
              size={32}
              timestamp={avatarTimestamp}
            />
            <div className="hidden sm:flex flex-col items-start text-left leading-tight">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 max-w-[120px] truncate">
                {user?.full_name || user?.username || "Account"}
              </span>
              <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                {roleLabel}
              </span>
            </div>
          </button>

          {userDropdownOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-2 z-50">
              <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{user?.full_name || user?.username}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user?.email}</p>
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
                  onClick={() => {
                    setUserDropdownOpen(false);
                    router.push("/profile");
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-left"
                >
                  <User className="w-4 h-4 text-slate-400" />
                  My Profile
                </button>
                <button
                  onClick={() => router.push("/settings")}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-left"
                >
                  <Settings className="w-4 h-4 text-slate-400" />
                  Preferences
                </button>
              </div>

              <div className="pt-1 border-t border-slate-200 dark:border-slate-800">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl hover:bg-rose-50 text-rose-600 dark:hover:bg-rose-950/40 text-left"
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
