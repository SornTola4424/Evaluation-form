"use client";

import React, { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Lock,
  User,
  GraduationCap,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  Globe,
  Database,
  ArrowLeft,
} from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/app/providers";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("from") || "/dashboard";
  const { refreshUser } = useAuth();

  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locale, setLocale] = useState<"en" | "km">("en");

  const isKhmer = locale === "km";

  const handleToggleLocale = () => {
    const next = isKhmer ? "en" : "km";
    setLocale(next);
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setErrorMsg(
          data?.error?.message ||
            (isKhmer
              ? "ឈ្មោះគណនី ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវទេ។"
              : "Invalid username or password. Please try again.")
        );
        return;
      }

      await refreshUser();
      router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isKhmer
          ? "មានបញ្ហាក្នុងការតភ្ជាប់ទៅកាន់ម៉ាស៊ីនបម្រើ"
          : "Network error connecting to backend service"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 relative">
      {/* Top Left: Back to Welcome Page */}
      <div className="absolute top-6 left-6">
        <Link
          href="/"
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-sm group"
          title={isKhmer ? "ត្រឡប់ទៅទំព័រស្វាគមន៍" : "Back to Welcome Page"}
        >
          <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5 text-blue-600" />
          <span>{isKhmer ? "ទំព័រស្វាគមន៍" : "Welcome Page"}</span>
        </Link>
      </div>

      {/* Language Switcher in Corner */}
      <div className="absolute top-6 right-6">
        <button
          onClick={handleToggleLocale}
          className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-sm"
        >
          <Globe className="w-3.5 h-3.5 text-blue-600" />
          <span>{isKhmer ? "ភាសាខ្មែរ" : "English"}</span>
        </button>
      </div>

      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <Link
            href="/"
            className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-500/25 mb-4 hover:scale-105 transition-all"
            title={isKhmer ? "ត្រឡប់ទៅទំព័រស្វាគមន៍" : "Back to Welcome Page"}
          >
            <GraduationCap className="w-8 h-8" />
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isKhmer ? "ប្រព័ន្ធគ្រប់គ្រងការវាយតម្លៃ" : "Evaluation Management System"}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isKhmer
              ? "សូមបញ្ចូលឈ្មោះគណនី និងពាក្យសម្ងាត់របស់អ្នកដើម្បីចូល"
              : "Sign in with your organizational credentials to continue"}
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl shadow-slate-200/50 dark:shadow-none p-8">
          {errorMsg && (
            <div className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-start gap-3 text-red-700 dark:text-red-400 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium leading-relaxed">{errorMsg}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                {isKhmer ? "ឈ្មោះគណនី" : "Username"}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={isKhmer ? "បញ្ចូលឈ្មោះគណនីរបស់អ្នក" : "e.g. admin or employee_code"}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                {isKhmer ? "ពាក្យសម្ងាត់" : "Password"}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isKhmer ? "បញ្ចូលពាក្យសម្ងាត់" : "Enter your password"}
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-70 text-white font-semibold text-sm shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 transition-all mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isKhmer ? "កំពុងផ្ទៀងផ្ទាត់..." : "Signing in..."}</span>
                </>
              ) : (
                <span>{isKhmer ? "ចូលប្រើប្រាស់" : "Sign In to Account"}</span>
              )}
            </button>
          </form>

          {/* Links to Register and Welcome Page */}
          <div className="mt-5 space-y-2.5 text-center text-xs text-slate-600 dark:text-slate-400">
            <div>
              <span>{isKhmer ? "មិនទាន់មានគណនី? " : "Don't have an account? "}</span>
              <Link
                href="/register"
                className="font-semibold text-blue-600 hover:text-blue-500 dark:text-blue-400 hover:underline"
              >
                {isKhmer ? "ចុះឈ្មោះនៅទីនេះ" : "Create an account"}
              </Link>
            </div>
            <div>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors pt-1 font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isKhmer ? "ត្រឡប់ទៅទំព័រដើម / ស្វាគមន៍" : "Back to Welcome Page"}</span>
              </Link>
            </div>
          </div>

          {/* Quick Demo Credentials Reminder */}
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-blue-500" />
              Oracle Free 23ai
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
              admin / admin123
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
