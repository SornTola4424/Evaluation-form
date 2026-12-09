"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  GraduationCap,
  FileSpreadsheet,
  ArrowRight,
  Lock,
  Database,
  Sparkles,
  Globe,
  Sun,
  Moon,
  ExternalLink,
  ShieldCheck,
  ChevronDown,
  LayoutDashboard,
  Users,
  RotateCw,
  LogOut,
} from "lucide-react";
import { useAuth, useTheme } from "@/app/providers";

export default function WelcomePage() {
  const { user, refreshUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [locale, setLocale] = useState<"en" | "km">("en");
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);

  const isKhmer = locale === "km";
  const userRoles = user?.roles || [];
  const isAdminUser = Boolean(
    user?.is_superuser ||
      user?.is_staff ||
      userRoles.includes("ADMIN") ||
      userRoles.includes("SUPER_ADMIN") ||
      userRoles.includes("HR_ADMIN")
  );

  const toggleLanguage = () => {
    const next = isKhmer ? "en" : "km";
    setLocale(next);
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000`;
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col selection:bg-blue-600 selection:text-white">
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-white/80 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white">
                  EMS
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-mono">
                  Oracle 23ai
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                {isKhmer ? "ប្រព័ន្ធគ្រប់គ្រងការវាយតម្លៃ" : "Evaluation Management System"}
              </p>
            </div>
          </Link>

          {/* Nav Links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <Link href="/serve/forms/1" className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1">
              <span>{isKhmer ? "ទម្រង់ស្ទង់មតិសាធារណៈ" : "Public Survey"}</span>
              <ExternalLink className="w-3 h-3 text-blue-500" />
            </Link>
          </nav>

          {/* Right Controls: Language, Theme & Auth CTA */}
          <div className="flex items-center gap-2.5">
            {/* Language Switcher */}
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-sm"
              title="Toggle English / Khmer"
            >
              <Globe className="w-3.5 h-3.5 text-blue-600" />
              <span>{isKhmer ? "ខ្មែរ" : "EN"}</span>
            </button>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-sm"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Auth CTA */}
            {user ? (
              isAdminUser ? (
                <div className="relative">
                  <button
                    onClick={() => setAdminMenuOpen(!adminMenuOpen)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-semibold text-xs shadow-sm transition-all"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{isKhmer ? "អ្នកគ្រប់គ្រង" : "Admin"}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                  </button>

                  {adminMenuOpen && (
                    <div className="absolute right-0 mt-2 w-52 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-1.5 z-50">
                      <Link
                        href="/dashboard"
                        onClick={() => setAdminMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <LayoutDashboard className="w-3.5 h-3.5 text-blue-600" />
                        <span>{isKhmer ? "ទៅកាន់ផ្ទាំងគ្រប់គ្រង" : "Go to Dashboard"}</span>
                      </Link>
                      <Link
                        href="/admin/users"
                        onClick={() => setAdminMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        <span>{isKhmer ? "គ្រប់គ្រងអ្នកប្រើប្រាស់" : "User Management"}</span>
                      </Link>
                      <Link
                        href="/admin/cycles"
                        onClick={() => setAdminMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <RotateCw className="w-3.5 h-3.5 text-slate-400" />
                        <span>{isKhmer ? "វដ្តវាយតម្លៃ" : "Cycles & Scope"}</span>
                      </Link>
                      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                      <button
                        onClick={async () => {
                          setAdminMenuOpen(false);
                          await fetch("/api/auth/logout", { method: "POST" });
                          await refreshUser();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{isKhmer ? "ចាកចេញ" : "Sign Out"}</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-md shadow-blue-500/20 transition-all"
                >
                  <span>{isKhmer ? "ទៅកាន់ផ្ទាំងគ្រប់គ្រង" : "Go to Dashboard"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {isKhmer ? "ចូលប្រើប្រាស់" : "Sign In"}
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-md shadow-blue-500/20 transition-all"
                >
                  <span>{isKhmer ? "ចុះឈ្មោះ" : "Get Started"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative flex-1 flex flex-col justify-center overflow-hidden py-16 md:py-24">
        {/* Glow Effects */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-gradient-to-tr from-blue-500/20 via-indigo-500/15 to-purple-500/10 blur-[120px] rounded-full pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          {/* Announcement Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/60 text-blue-700 dark:text-blue-300 text-xs font-semibold mb-6 shadow-sm">
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>
              {isKhmer
                ? "ប្រព័ន្ធវាយតម្លៃកម្រិតសហគ្រាស • ដំណើរការដោយ Oracle Database 23ai"
                : "Enterprise Performance & 360° Evaluation • Powered by Oracle 23ai"}
            </span>
          </div>

          {/* Main Headline */}
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white max-w-4xl mx-auto leading-tight sm:leading-tight">
            {isKhmer ? (
              <>
                ប្រព័ន្ធគ្រប់គ្រងការវាយតម្លៃ <br className="hidden sm:inline" />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400">
                  និងការវាស់វែងសមត្ថភាពស្វ័យប្រវត្ត
                </span>
              </>
            ) : (
              <>
                Modern, Automated Evaluation & <br className="hidden sm:inline" />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400">
                  Performance Management System
                </span>
              </>
            )}
          </h1>

          {/* Subtitle */}
          <p className="mt-5 text-sm sm:text-base md:text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto font-normal leading-relaxed">
            {isKhmer
              ? "គ្រប់គ្រងវដ្តវាយតម្លៃទាំងមូលពីការរៀបចំទម្រង់ ការដាក់ពិន្ទុស្វ័យប្រវត្តតាម Oracle PL/SQL ការកែតម្រូវពិន្ទុ និងរបាយការណ៍រ៉ាដាសមត្ថភាពពេញលេញ។"
              : "End-to-end evaluation lifecycle management: dynamic form authoring, multi-rater assignments, automated PL/SQL scoring, review workflows, calibration, and competency radar analytics."}
          </p>

          {/* Main Action Buttons */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            {user ? (
              <Link
                href="/dashboard"
                className="px-6 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-xl shadow-blue-500/25 flex items-center gap-2 transition-all hover:scale-[1.02]"
              >
                <span>{isKhmer ? "ចូលទៅកាន់ផ្ទាំងគ្រប់គ្រង" : "Open Your Dashboard"}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className="px-6 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-xl shadow-blue-500/25 flex items-center gap-2 transition-all hover:scale-[1.02]"
                >
                  <span>{isKhmer ? "បង្កើតគណនីថ្មី (ឥតគិតថ្លៃ)" : "Create Free Account"}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/login"
                  className="px-6 py-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-sm shadow-sm transition-all flex items-center gap-2"
                >
                  <Lock className="w-4 h-4 text-blue-600" />
                  <span>{isKhmer ? "ចូលគណនី (Sign In)" : "Sign In to Account"}</span>
                </Link>
              </>
            )}

            <Link
              href="/serve/forms/1"
              className="px-5 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-sm transition-all flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
              <span>{isKhmer ? "សាកល្បងទម្រង់ស្ទង់មតិ" : "Try Public Survey"}</span>
            </Link>
          </div>

          {/* Quick Demo Credentials Pill */}
          <div className="mt-8 inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm text-xs text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400">
              <Database className="w-3.5 h-3.5" />
              <span>Oracle Demo:</span>
            </span>
            <span>Username: <strong className="font-mono text-slate-900 dark:text-white">admin</strong></span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>Password: <strong className="font-mono text-slate-900 dark:text-white">admin123</strong></span>
            <Link href="/login" className="text-blue-600 hover:underline font-semibold ml-1">
              {isKhmer ? "ចូលភ្លាមៗ →" : "Sign In →"}
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 py-10 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <GraduationCap className="w-3.5 h-3.5" />
            </div>
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Evaluation Management System (EMS)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 block" />
            <span>Connected to Oracle Database Free 23ai</span>
          </div>

          <p className="text-center sm:text-right">
            &copy; {new Date().getFullYear()} EMS. All rights reserved. Bilingual EN/KM.
          </p>
        </div>
      </footer>
    </div>
  );
}
