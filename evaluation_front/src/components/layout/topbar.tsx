"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bell, CheckCircle2, Globe, LogOut, Menu, Moon, Sun, User } from "lucide-react";
import { useAuth, useLanguage, useTheme } from "@/app/providers";
import { UserAvatar } from "@/components/ui/avatar";
import { isAdminUser } from "@/lib/labels";
import { isCurrent, navigationFor, profileItem } from "./navigation";

interface InAppNotification {
  id: number;
  title: string;
  message: string;
  link_url?: string;
  status: string;
  created_at: string;
}

const iconButton =
  "p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors";
const menuPanel =
  "absolute right-0 mt-2 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 z-50";

export function Topbar({ onMenuOpen }: { onMenuOpen: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, setUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { locale, toggleLanguage, t } = useLanguage();
  const [openMenu, setOpenMenu] = useState<"user" | "notifications" | null>(null);
  const [avatarTimestamp, setAvatarTimestamp] = useState(0);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const menus = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onAvatarUpdated = () => setAvatarTimestamp(Date.now());
    window.addEventListener("avatar-updated", onAvatarUpdated);
    return () => window.removeEventListener("avatar-updated", onAvatarUpdated);
  }, []);

  // An open menu closes on a click elsewhere, or Escape
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!menus.current?.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenMenu(null);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/proxy/v1/notifications/");
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch {
      // Try again at the next refresh
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sets state only after the request returns
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 20000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  const roles = user?.roles || [];
  const roleLabel = isAdminUser(user)
    ? t("Admin", "អ្នកគ្រប់គ្រង")
    : user?.user_type === "TEACHER"
      ? t("Teacher", "គ្រូបង្រៀន")
      : user?.has_team || roles.includes("MANAGER")
        ? t("Manager", "អ្នកគ្រប់គ្រងក្រុម")
        : user?.user_type === "STUDENT"
          ? t("Student", "សិស្សនិស្សិត")
          : user
            ? t("Staff", "បុគ្គលិក")
            : "";

  const currentPage = [...navigationFor(user).flatMap((g) => g.items), profileItem].find((item) =>
    isCurrent(item, pathname)
  );

  const markAllRead = async () => {
    const res = await fetch("/api/proxy/v1/notifications/mark-all-read/", { method: "POST" }).catch(() => null);
    if (!res?.ok) return;
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, status: "READ" })));
  };

  const openNotification = (notif: InAppNotification) => {
    if (notif.status !== "READ") {
      fetch(`/api/proxy/v1/notifications/${notif.id}/read/`, { method: "POST" }).catch(() => {});
      setUnreadCount((c) => Math.max(0, c - 1));
      setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, status: "READ" } : n)));
    }
    setOpenMenu(null);
    if (notif.link_url) router.push(notif.link_url);
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    router.push("/login");
    router.refresh();
  };

  const toggle = (menu: "user" | "notifications") => setOpenMenu(openMenu === menu ? null : menu);

  return (
    <header className="h-16 px-4 sm:px-6 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 sticky top-0 z-20 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <button onClick={onMenuOpen} aria-label={t("Open menu", "បើកម៉ឺនុយ")} className={`${iconButton} md:hidden`}>
          <Menu className="w-4 h-4" />
        </button>
        <p className="font-semibold text-sm text-slate-700 dark:text-slate-200 truncate">
          {currentPage && t(currentPage.title, currentPage.titleKm)}
        </p>
      </div>

      <div ref={menus} className="flex items-center gap-2 shrink-0">
        <button
          onClick={toggleLanguage}
          className={`${iconButton} flex items-center gap-1.5 text-xs font-medium`}
          title={locale === "en" ? "ប្តូរទៅភាសាខ្មែរ" : "Switch to English"}
        >
          <Globe className="w-4 h-4" />
          <span className="hidden sm:inline">{locale === "en" ? "English" : "ភាសាខ្មែរ"}</span>
        </button>

        <button
          onClick={toggleTheme}
          className={`${iconButton} hidden sm:block`}
          aria-label={theme === "light" ? t("Dark mode", "ផ្ទៃងងឹត") : t("Light mode", "ផ្ទៃភ្លឺ")}
        >
          {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>

        <div className="sm:relative">
          <button
            onClick={() => toggle("notifications")}
            className={`${iconButton} relative`}
            title={t("Notifications", "ការជូនដំណឹង")}
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-[11px] font-bold text-white flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {openMenu === "notifications" && (
            <div className={`${menuPanel} left-4 right-4 sm:left-auto sm:right-0 sm:w-96 p-4`}>
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <span className="font-semibold text-sm">{t("Notifications", "ការជូនដំណឹង")}</span>
                {unreadCount > 0 && (
                  <button onClick={markAllRead} className="text-xs text-blue-600 dark:text-blue-400 hover:underline">
                    {t("Mark all as read", "សម្គាល់ថាបានអានទាំងអស់")}
                  </button>
                )}
              </div>
              <div className="pt-2 max-h-80 overflow-y-auto">
                {notifications.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    {t("No notifications yet.", "មិនទាន់មានការជូនដំណឹងទេ។")}
                  </p>
                )}
                {notifications.map((notif) => (
                  <button
                    key={notif.id}
                    onClick={() => openNotification(notif)}
                    className="w-full text-left py-2.5 px-2 rounded-xl flex items-start gap-3 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    {notif.status !== "READ" ? (
                      <span className="w-2 h-2 rounded-full bg-blue-600 mt-1.5 mx-[3px] shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                    )}
                    <span className="min-w-0">
                      <span className={`block text-xs ${notif.status !== "READ" ? "font-semibold" : "text-slate-600 dark:text-slate-400"}`}>
                        {notif.title}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                        {notif.message}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            onClick={() => toggle("user")}
            aria-label={t("Account menu", "ម៉ឺនុយគណនី")}
            className="flex items-center gap-2 p-1 sm:pr-3 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <UserAvatar userId={user?.id} name={user?.full_name || user?.username} size={30} timestamp={avatarTimestamp} />
            <span className="hidden sm:flex flex-col items-start text-left leading-tight">
              <span className="text-xs font-semibold max-w-[120px] truncate">{user?.full_name || user?.username}</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{roleLabel}</span>
            </span>
          </button>

          {openMenu === "user" && (
            <div className={`${menuPanel} w-56 p-2`}>
              <div className="px-3 py-2 mb-1 border-b border-slate-200 dark:border-slate-800">
                <p className="text-sm font-semibold truncate">{user?.full_name || user?.username}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user?.email}</p>
              </div>
              <button
                onClick={() => {
                  setOpenMenu(null);
                  router.push("/profile");
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <User className="w-4 h-4 text-slate-400" />
                {t("Profile & password", "គណនី និងពាក្យសម្ងាត់")}
              </button>
              <button
                onClick={toggleTheme}
                className="sm:hidden w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {theme === "light" ? <Moon className="w-4 h-4 text-slate-400" /> : <Sun className="w-4 h-4 text-slate-400" />}
                {theme === "light" ? t("Dark mode", "ផ្ទៃងងឹត") : t("Light mode", "ផ្ទៃភ្លឺ")}
              </button>
              <button
                onClick={logout}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <LogOut className="w-4 h-4" />
                {t("Sign Out", "ចាកចេញ")}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
