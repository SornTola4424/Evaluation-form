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
  Target,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  GraduationCap
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/app/providers";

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
  const userRoles = user?.roles || [];
  const isSuperAdmin = user?.is_superuser || userRoles.includes("SUPER_ADMIN");
  const isHRAdmin = isSuperAdmin || userRoles.includes("HR_ADMIN");
  const isManager = isHRAdmin || userRoles.includes("MANAGER");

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
      title: "Team Reviews",
      titleKm: "ការវាយតម្លៃក្រុម",
      href: "/team-reviews",
      icon: Users,
      roles: ["SUPER_ADMIN", "HR_ADMIN", "MANAGER"],
    },
    {
      title: "Calibration Board",
      titleKm: "កែតម្រូវពិន្ទុ",
      href: "/admin/calibration",
      icon: SlidersHorizontal,
      roles: ["SUPER_ADMIN", "HR_ADMIN", "MANAGER"],
    },
    {
      title: "Forms Builder",
      titleKm: "ទម្រង់វាយតម្លៃ",
      href: "/admin/forms",
      icon: FileSpreadsheet,
      roles: ["SUPER_ADMIN", "HR_ADMIN"],
    },
    {
      title: "Cycles & Scope",
      titleKm: "វដ្តវាយតម្លៃ",
      href: "/admin/cycles",
      icon: RotateCw,
      roles: ["SUPER_ADMIN", "HR_ADMIN"],
    },
    {
      title: "Results & Reports",
      titleKm: "លទ្ធផល និងរបាយការណ៍",
      href: "/reports",
      icon: BarChart3,
    },
    {
      title: "Goals & OKRs",
      titleKm: "គោលដៅ និង OKR",
      href: "/goals",
      icon: Target,
    },
    {
      title: "System Admin",
      titleKm: "ការគ្រប់គ្រងប្រព័ន្ធ",
      href: "/admin/settings",
      icon: ShieldCheck,
      roles: ["SUPER_ADMIN"],
    },
  ];

  const filteredNavItems = navItems.filter((item) => {
    if (!item.roles) return true;
    if (isSuperAdmin) return true;
    return item.roles.some((r) => userRoles.includes(r));
  });

  return (
    <aside
      className={cn(
        "h-screen sticky top-0 z-30 flex flex-col bg-card border-r border-border transition-all duration-300",
        collapsed ? "w-20" : "w-64"
      )}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-border">
        <Link href="/dashboard" className="flex items-center gap-3 overflow-hidden">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shrink-0">
            <GraduationCap className="w-6 h-6" />
          </div>
          {!collapsed && (
            <div className="flex flex-col truncate">
              <span className="font-bold text-sm tracking-tight text-foreground">
                Evaluation System
              </span>
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">
                Oracle 23ai Engine
              </span>
            </div>
          )}
        </Link>
        <button
          onClick={onToggle}
          className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors shrink-0"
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
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
              title={collapsed ? item.title : undefined}
            >
              <Icon className={cn("w-5 h-5 shrink-0", isActive ? "text-white" : "group-hover:text-foreground")} />
              {!collapsed && (
                <span className="truncate">{item.title}</span>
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
        <div className="p-4 border-t border-border/80">
          <div className="p-3 rounded-xl bg-accent/50 border border-border/60 flex items-center gap-3">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div className="text-xs">
              <p className="font-medium text-foreground">Oracle DB Free</p>
              <p className="text-[10px] text-muted-foreground">PKG_EVALUATION Valid</p>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
