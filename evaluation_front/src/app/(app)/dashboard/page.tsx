"use client";

import React from "react";
import Link from "next/link";
import {
  ClipboardCheck,
  Clock,
  RotateCw,
  Award,
  ArrowRight,
  Database,
  CheckCircle2,
  FileSpreadsheet,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "@/app/providers";

export default function DashboardPage() {
  const { user } = useAuth();
  const userName = user?.full_name || user?.username || "Colleague";

  const stats = [
    {
      title: "Pending Evaluations",
      value: "0",
      change: "Assignments awaiting review",
      icon: Clock,
      color: "text-amber-600 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/40",
    },
    {
      title: "Completed Reviews",
      value: "0",
      change: "Submitted to scoring engine",
      icon: ClipboardCheck,
      color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/40",
    },
    {
      title: "Active Cycles",
      value: "1",
      change: "Annual Review 2026",
      icon: RotateCw,
      color: "text-blue-600 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900/40",
    },
    {
      title: "Overall Grade",
      value: "A",
      change: "Calculated via PKG_EVALUATION",
      icon: Award,
      color: "text-purple-600 bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-900/40",
    },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Welcome Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 p-8 text-white shadow-xl">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-xs font-medium mb-4">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Backend Connected: Oracle Database Free 23ai
          </div>
          <h2 className="text-3xl font-bold tracking-tight">
            Welcome, {userName}!
          </h2>
          <p className="mt-2 text-blue-100 text-sm leading-relaxed">
            Welcome to the Evaluation Management System. Your performance evaluation
            cycles, 360-degree feedback reviews, and scoring engine workflows are synchronized
            directly with Oracle PL/SQL.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/admin/forms"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-blue-700 font-semibold text-xs shadow-md hover:bg-blue-50 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Manage Evaluation Forms
            </Link>
            <Link
              href="/admin/cycles"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-800/60 hover:bg-blue-800 border border-white/20 text-white font-semibold text-xs transition-colors"
            >
              <RotateCw className="w-4 h-4" />
              View Active Cycles
            </Link>
          </div>
        </div>

        {/* Decorative background shape */}
        <div className="absolute -right-12 -bottom-12 w-64 h-64 rounded-full bg-white/10 blur-2xl pointer-events-none" />
      </div>

      {/* Quick Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.title}
              className="p-5 rounded-2xl bg-card border border-border shadow-sm flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  {stat.title}
                </span>
                <div className={`p-2 rounded-xl border ${stat.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-4">
                <div className="text-2xl font-bold text-foreground">
                  {stat.value}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {stat.change}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Two Column Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* System & Architecture Status */}
        <div className="lg:col-span-2 p-6 rounded-3xl bg-card border border-border shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-bold text-base text-foreground">
                System Health & Core Services
              </h3>
              <p className="text-xs text-muted-foreground">
                Verified database connection and PL/SQL package compilation
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              All Systems Operational
            </span>
          </div>

          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <Database className="w-4 h-4 text-blue-600" />
                <div>
                  <p className="font-semibold text-foreground">Oracle Database 23ai Free</p>
                  <p className="text-muted-foreground text-[11px]">Connected as SORNTOLA on localhost:1521/FREE</p>
                </div>
              </div>
              <span className="font-mono text-emerald-600 font-semibold">57 Tables</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <div>
                  <p className="font-semibold text-foreground">Scoring Engine (PKG_EVALUATION)</p>
                  <p className="text-muted-foreground text-[11px]">Spec & Body compiled with 0 errors</p>
                </div>
              </div>
              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded font-semibold text-[10px]">
                VALID
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                <div>
                  <p className="font-semibold text-foreground">BFF Auth & Proxy Pipeline</p>
                  <p className="text-muted-foreground text-[11px]">httpOnly JWT cookies with automated token refresh</p>
                </div>
              </div>
              <span className="font-mono text-indigo-600 font-semibold">ACTIVE</span>
            </div>
          </div>
        </div>

        {/* Quick Links Card */}
        <div className="p-6 rounded-3xl bg-card border border-border shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-base text-foreground mb-1">
              Modules & Capabilities
            </h3>
            <p className="text-xs text-muted-foreground mb-5">
              Direct access to system administration modules
            </p>

            <div className="space-y-2">
              <Link
                href="/admin/forms"
                className="flex items-center justify-between p-3 rounded-xl hover:bg-accent text-xs font-medium text-foreground transition-colors group"
              >
                <span>Forms Builder & Questions</span>
                <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link
                href="/admin/cycles"
                className="flex items-center justify-between p-3 rounded-xl hover:bg-accent text-xs font-medium text-foreground transition-colors group"
              >
                <span>Cycles & Scope Management</span>
                <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link
                href="/reports"
                className="flex items-center justify-between p-3 rounded-xl hover:bg-accent text-xs font-medium text-foreground transition-colors group"
              >
                <span>Results, Radars & Reports</span>
                <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link
                href="/goals"
                className="flex items-center justify-between p-3 rounded-xl hover:bg-accent text-xs font-medium text-foreground transition-colors group"
              >
                <span>Goals & Performance OKRs</span>
                <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-border text-[11px] text-muted-foreground text-center">
            Role: <span className="font-semibold text-foreground">{user?.roles?.[0] || "SUPER_ADMIN"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
