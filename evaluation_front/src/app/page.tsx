"use client";

import Link from "next/link";
import { ArrowRight, Globe } from "lucide-react";
import { useAuth, useLanguage } from "@/app/providers";
import { ThemeToggle } from "@/components/brand/theme-toggle";
import { LogoMark } from "@/components/brand/logo";
import { Galaxy } from "@/components/welcome/galaxy";

// The order a review really runs in
const STEPS = [
  { en: "Set up", km: "រៀបចំ", noteEn: "Forms, people and dates", noteKm: "ទម្រង់ មនុស្ស និងកាលបរិច្ឆេទ" },
  { en: "Evaluate", km: "វាយតម្លៃ", noteEn: "Self, manager, peers, team", noteKm: "ខ្លួនឯង អ្នកគ្រប់គ្រង មិត្ត និងក្រុម" },
  { en: "Approve", km: "អនុម័ត", noteEn: "HR checks, managers sign off", noteKm: "HR ពិនិត្យ អ្នកគ្រប់គ្រងអនុម័ត" },
  { en: "Discuss", km: "ពិភាក្សា", noteEn: "Talk it over, set next goals", noteKm: "ជជែកគ្នា និងកំណត់គោលដៅ" },
  { en: "Close", km: "បញ្ចប់", noteEn: "Acknowledge or appeal", noteKm: "ទទួលស្គាល់ ឬតវ៉ា" },
];

const primary =
  "inline-flex items-center gap-2 rounded-xl bg-gold-500 text-night-950 font-semibold hover:bg-gold-300 transition-colors whitespace-nowrap";

export default function WelcomePage() {
  const { user } = useAuth();
  const { locale, toggleLanguage, t } = useLanguage();

  return (
    <div className="relative isolate min-h-screen flex flex-col overflow-hidden bg-white text-slate-900 dark:bg-night-950 dark:text-white">
      <div className="absolute inset-0 -z-10">
        <Galaxy aside />
        {/* Keeps the text readable over the stars */}
        <div className="absolute inset-0 pointer-events-none bg-white/60 dark:bg-night-950/55 lg:bg-transparent lg:dark:bg-transparent lg:bg-linear-to-r lg:from-white/90 lg:via-white/40 lg:to-transparent lg:dark:from-night-950/90 lg:dark:via-night-950/40" />
      </div>

      <header className="w-full max-w-7xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-3 min-w-0">
          <LogoMark className="w-10 h-10" />
          <span className="font-semibold text-lg truncate hidden sm:block">{t("Evaluation System", "ប្រព័ន្ធវាយតម្លៃ")}</span>
        </Link>
        <div className="flex items-center gap-1 sm:gap-2 text-sm">
          <button onClick={toggleLanguage} className="flex items-center gap-2 px-3 py-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10">
            <Globe className="w-4 h-4" />
            {locale === "km" ? "ភាសាខ្មែរ" : "English"}
          </button>
          <ThemeToggle />
          {!user && (
            <Link href="/login" className="px-3 py-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 whitespace-nowrap">
              {t("Sign in", "ចូលគណនី")}
            </Link>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-5 sm:px-8 flex flex-col">
        <div className="flex-1 flex flex-col justify-center max-w-xl py-14">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.1]">
            {t("Fair reviews, seen from every side", "ការវាយតម្លៃដោយ យុត្តិ\u2060ធម៌ ពីគ្រប់ជ្រុង")}
          </h1>
          <p className="mt-6 text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
            {t(
              "Run the whole performance review in one place: collect every view, agree the score, and plan what comes next.",
              "ធ្វើការវាយតម្លៃការងារទាំងមូលនៅកន្លែងតែមួយ៖ ប្រមូលមតិគ្រប់ភាគី សម្រេចពិន្ទុ និងរៀបចំគោលដៅបន្ទាប់។"
            )}
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            {user ? (
              <Link href="/dashboard" className={`${primary} px-6 py-3.5`}>
                {t("Open your dashboard", "ទៅទំព័រដើមរបស់អ្នក")}
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link href="/login" className={`${primary} px-6 py-3.5`}>
                  {t("Sign in", "ចូលគណនី")}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link href="/register" className="px-6 py-3.5 rounded-xl border border-slate-300 hover:bg-slate-900/5 dark:border-white/25 font-semibold dark:hover:bg-white/10 transition-colors">
                  {t("Create an account", "បង្កើតគណនី")}
                </Link>
              </>
            )}
          </div>
        </div>

        <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-6 pb-10">
          {STEPS.map((step, i) => (
            <li key={step.en} className="border-t border-slate-300 dark:border-white/20 pt-4">
              <p className="font-semibold">
                <span className="text-blue-600 dark:text-gold-500 mr-2">{i + 1}</span>
                {t(step.en, step.km)}
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t(step.noteEn, step.noteKm)}</p>
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}
