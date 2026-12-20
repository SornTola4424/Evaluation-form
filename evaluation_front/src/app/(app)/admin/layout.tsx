"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";
import { useAuth, useLanguage } from "@/app/providers";

const ADMIN_ROLES = ["SUPER_ADMIN", "ADMIN", "HR_ADMIN"];

// Hides admin screens from other users. The API enforces the same rule itself.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();

  // Every user may build and share their own forms
  if (pathname.startsWith("/admin/forms")) return <>{children}</>;

  if (isLoading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const isAdmin =
    user?.is_superuser || user?.is_staff || user?.roles?.some((role) => ADMIN_ROLES.includes(role));
  if (isAdmin) return <>{children}</>;

  return (
    <div className="max-w-md mx-auto mt-16 p-8 text-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <ShieldAlert className="w-10 h-10 mx-auto text-amber-500 mb-3" />
      <h1 className="text-lg font-bold text-slate-900 dark:text-white">
        {t("Administrators only", "សម្រាប់តែអ្នកគ្រប់គ្រង")}
      </h1>
      <p className="text-sm text-slate-500 mt-1">
        {t("Your account cannot open this page.", "គណនីរបស់អ្នកមិនអាចបើកទំព័រនេះបានទេ។")}
      </p>
      <Link href="/dashboard" className="inline-block mt-5 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium">
        {t("Back to Dashboard", "ត្រឡប់ទៅផ្ទាំងគ្រប់គ្រង")}
      </Link>
    </div>
  );
}
