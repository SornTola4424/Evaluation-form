"use client";

import Link from "next/link";
import { Globe } from "lucide-react";
import { useLanguage } from "@/app/providers";
import { ThemeToggle } from "@/components/brand/theme-toggle";
import { LogoMark } from "@/components/brand/logo";
import { Galaxy } from "@/components/welcome/galaxy";

/** The frame of the sign-in and sign-up pages: the sky on the left, the form on the right. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const { locale, toggleLanguage, t } = useLanguage();
  const name = t("Evaluation System", "ប្រព័ន្ធវាយតម្លៃ");

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.1fr_1fr] bg-white dark:bg-slate-950">
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-slate-100 text-slate-900 dark:bg-night-950 dark:text-white p-10">
        <Galaxy />
        <div className="absolute inset-x-0 bottom-0 h-1/2 pointer-events-none bg-linear-to-t from-slate-100 via-slate-100/70 dark:from-night-950 dark:via-night-950/70 to-transparent" />
        <Link href="/" className="relative flex items-center gap-3 self-start">
          <LogoMark className="w-10 h-10" />
          <span className="font-semibold text-lg">{name}</span>
        </Link>
        <div className="relative max-w-md">
          <p className="text-3xl font-semibold leading-snug">
            {t("One person, seen from every side.", "មនុស្សម្នាក់ មើលពីគ្រប់ជ្រុង។")}
          </p>
          <p className="mt-3 text-slate-600 dark:text-slate-300 leading-relaxed">
            {t(
              "Self, manager, peers and team each add their view. The result is one fair score.",
              "ខ្លួនឯង អ្នកគ្រប់គ្រង មិត្តរួមការងារ និងក្រុម ផ្តល់មតិរៀងខ្លួន រួចបានពិន្ទុមួយដែលយុត្តិធម៌។"
            )}
          </p>
        </div>
      </aside>

      <div className="flex flex-col min-w-0 p-5 sm:p-8">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 text-slate-900 dark:text-white lg:invisible">
            <LogoMark />
            <span className="font-semibold">{name}</span>
          </Link>
          <div className="flex items-center gap-1">
          <button
            onClick={toggleLanguage}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Globe className="w-4 h-4" />
            {locale === "km" ? "ភាសាខ្មែរ" : "English"}
          </button>
          <ThemeToggle />
          </div>
        </div>
        <main className="flex-1 flex flex-col justify-center w-full max-w-md mx-auto py-10">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h1>
          <p className="mt-2 mb-8 text-slate-500 dark:text-slate-400">{subtitle}</p>
          {children}
        </main>
      </div>
    </div>
  );
}
