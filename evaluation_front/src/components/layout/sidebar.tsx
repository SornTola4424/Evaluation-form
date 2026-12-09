"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ClipboardList,
  Award,
  Users,
  FileSpreadsheet,
  RotateCw,
  SlidersHorizontal,
  BarChart3,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  User as UserNavIcon,
  UserCog,
  Settings
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth, useLanguage } from "@/app/providers";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

interface NavItem {
  title: string;
  titleKm: string;
  href: string;
  icon: React.ElementType;
  roles?: string[];
}

export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { locale } = useLanguage();
  const userRoles = user?.roles || [];
  const isSuperAdmin = user?.is_superuser || user?.is_staff || userRoles.includes("SUPER_ADMIN") || userRoles.includes("ADMIN");
  const isHRAdmin = isSuperAdmin || userRoles.includes("HR_ADMIN");
  const isTeacher = user?.user_type === "TEACHER" || userRoles.includes("TEACHER");

  const navItems: NavItem[] = [
    {
      title: "Dashboard",
      titleKm: "ផ្ទាំងគ្រប់គ្រង",
      href: "/dashboard",
      icon: LayoutDashboard,
    },
    {
      title: "My Evaluations",
      titleKm: "ការវាយតម្លៃរបស់ខ្ញុំ",
      href: "/my-evaluations",
      icon: ClipboardList,
    },
    {
      title: "My Results",
      titleKm: "លទ្ធផលរបស់ខ្ញុំ",
      href: "/my-results",
      icon: Award,
    },
    {
      title: isHRAdmin ? "Teacher Reports" : "Student Reports",
      titleKm: isHRAdmin ? "របាយការណ៍គ្រូបង្រៀន" : "របាយការណ៍សិស្សនិស្សិត",
      href: "/team-reviews",
      icon: Users,
      roles: ["ADMIN", "SUPER_ADMIN", "HR_ADMIN", "TEACHER"],
    },
    {
      title: "Calibration Board",
      titleKm: "កែតម្រូវពិន្ទុ",
      href: "/admin/calibration",
      icon: SlidersHorizontal,
      roles: ["ADMIN", "SUPER_ADMIN", "HR_ADMIN"],
    },
    {
      title: "Forms Builder",
      titleKm: "ទម្រង់វាយតម្លៃ",
      href: "/admin/forms",
      icon: FileSpreadsheet,
      roles: ["ADMIN", "SUPER_ADMIN", "HR_ADMIN", "TEACHER"],
    },
    {
      title: "Cycles & Scope",
      titleKm: "វដ្តវាយតម្លៃ",
      href: "/admin/cycles",
      icon: RotateCw,
      roles: ["ADMIN", "SUPER_ADMIN", "HR_ADMIN"],
    },
    {
      title: "Results & Reports",
      titleKm: "លទ្ធផល និងរបាយការណ៍",
      href: "/reports",
      icon: BarChart3,
      roles: ["ADMIN", "SUPER_ADMIN", "HR_ADMIN", "TEACHER"],
    },
    {
      title: "My Profile",
      titleKm: "គណនី និងរបាយការណ៍ផ្ទាល់ខ្លួន",
      href: "/profile",
      icon: UserNavIcon,
    },
    {
      title: "Settings",
      titleKm: "ការកំណត់គណនី",
      href: "/profile?tab=SETTINGS",
      icon: Settings,
    },
    {
      title: "User Management",
      titleKm: "គ្រប់គ្រងអ្នកប្រើប្រាស់",
      href: "/admin/users",
      icon: UserCog,
      roles: ["ADMIN", "SUPER_ADMIN", "HR_ADMIN"],
    },
    {
      title: "System Admin",
      titleKm: "ការគ្រប់គ្រងប្រព័ន្ធ",
      href: "/admin/settings",
      icon: ShieldCheck,
      roles: ["ADMIN", "SUPER_ADMIN"],
    },
  ];

  const filteredNavItems = navItems.filter((item) => {
    if (!item.roles) return true;
    if (isSuperAdmin) return true;
    if (isTeacher && item.roles.includes("TEACHER")) return true;
    return item.roles.some((r) => userRoles.includes(r));
  });

  return (
    <aside
      className={cn(
        "h-screen sticky top-0 z-30 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-300 shadow-sm",
        collapsed ? "w-20" : "w-64"
      )}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
        <Link href="/dashboard" className="flex items-center gap-3 overflow-hidden">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shrink-0">
            <GraduationCap className="w-6 h-6" />
          </div>
          {!collapsed && (
            <div className="flex flex-col truncate">
              <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100">
                Evaluation System
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-medium">
                Oracle 23ai Engine
              </span>
            </div>
          )}
        </Link>
        <button
          onClick={onToggle}
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-1.5">
        {filteredNavItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3.5 px-3 py-2.5 rounded-xl font-medium text-sm transition-all group relative",
                isActive
                  ? "bg-blue-600 text-white shadow-sm shadow-blue-600/20"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/70"
              )}
              title={collapsed ? (locale === "km" ? item.titleKm : item.title) : undefined}
            >
              <Icon className={cn("w-5 h-5 shrink-0", isActive ? "text-white" : "text-slate-400 group-hover:text-slate-700 dark:text-slate-400 dark:group-hover:text-slate-200")} />
              {!collapsed && (
                <span className="truncate">{locale === "km" ? item.titleKm : item.title}</span>
              )}
              {collapsed && isActive && (
                <div className="absolute right-1 w-1.5 h-1.5 rounded-full bg-blue-400" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer System Status */}
      {!collapsed && (
        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 flex items-center gap-3">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div className="text-xs">
              <p className="font-semibold text-slate-900 dark:text-slate-200">Oracle DB Free</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">PKG_EVALUATION Valid</p>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
