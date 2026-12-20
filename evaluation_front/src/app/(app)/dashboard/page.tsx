"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, ClipboardList, RotateCw, ThumbsUp } from "lucide-react";
import { useAuth, useLanguage } from "@/app/providers";
import { Galaxy } from "@/components/welcome/galaxy";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { isAdminUser, isSurveyCode, relationshipLabel } from "@/lib/labels";
import { CycleProgress, isFinished, nextStep } from "@/lib/cycle-steps";

interface Assignment {
  id: number;
  cycle_name: string;
  cycle_status: string;
  evaluatee_name: string;
  evaluator_id: number;
  relationship_type: string;
  due_date: string | null;
  evaluation_id: number | null;
  evaluation_status: string;
}

interface Result {
  id: number;
  cycle_name: string;
  evaluatee_id: number;
  final_score: string | null;
  final_grade: string | null;
  color_hex?: string;
  status: string;
  acknowledged_at: string | null;
}

const TODO_SHOWN = 6;

const load = async (path: string) => {
  const res = await fetch(`/api/proxy/v1/${path}`);
  if (!res.ok) throw new Error(`Could not load ${path}`);
  const data = await res.json();
  return Array.isArray(data) ? data : data.results;
};

const card = "bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800";

/** How many of your own evaluations are in, as an orbit around the count. */
function ProgressRing({ done, total, label }: { done: number; total: number; label: string }) {
  const length = 2 * Math.PI * 42;
  return (
    <div className="relative w-28 h-28 shrink-0 hidden sm:block" role="img" aria-label={`${done} / ${total} ${label}`}>
      <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
        <circle cx="48" cy="48" r="42" strokeWidth="6" className="fill-white/75 stroke-slate-200 dark:fill-night-950/70 dark:stroke-white/15" />
        {done > 0 && (
          <circle
            cx="48" cy="48" r="42" fill="none" strokeWidth="6" strokeLinecap="round"
            strokeDasharray={`${(done / total) * length} ${length}`}
            className="stroke-gold-500"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-semibold tabular-nums">{done}/{total}</span>
        <span className="text-[11px] text-slate-600 dark:text-slate-300">{label}</span>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const isAdmin = isAdminUser(user);
  const isManager = isAdmin || Boolean(user?.has_team) || user?.user_type === "TEACHER" || Boolean(user?.roles?.some((r) => r === "MANAGER" || r === "TEACHER"));

  const mine = useQuery<Assignment[]>({ queryKey: ["my-evaluations"], queryFn: () => load("evaluations/my/") });
  const results = useQuery<Result[]>({ queryKey: ["my-results"], queryFn: () => load("results/my/") });
  const team = useQuery<Result[]>({ queryKey: ["team-results"], queryFn: () => load("results/team/"), enabled: isManager });
  const cycles = useQuery<CycleProgress[]>({ queryKey: ["cycles"], queryFn: () => load("cycles/"), enabled: isAdmin });

  const own = (mine.data || []).filter((a) => a.evaluator_id === user?.id);
  const isDone = (a: Assignment) => a.evaluation_status === "SUBMITTED" || a.evaluation_status === "LOCKED";
  const todo = own
    .filter((a) => !isDone(a) && !isFinished({ status: a.cycle_status }))
    .sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  const doneCount = own.filter(isDone).length;
  const toApprove = (team.data || []).filter(
    (r) => (r.status === "CALCULATED" || r.status === "CALIBRATED") && r.evaluatee_id !== user?.id
  ).length;
  const running = (cycles.data || []).filter((c) => !isSurveyCode(c.code) && c.status !== "CLOSED" && c.status !== "CANCELLED");
  const latest = results.data?.[0];
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const loading = mine.isLoading || results.isLoading;

  return (
    <div className="space-y-6">
      <section className="relative isolate overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 dark:border-night-700 dark:bg-night-950 dark:text-white p-6 sm:p-8 flex items-center gap-6">
        <div className="absolute inset-0 -z-10">
          <Galaxy aside />
          <div className="absolute inset-0 bg-linear-to-r from-white via-white/85 to-white/30 sm:via-white/60 sm:to-transparent dark:from-night-950 dark:via-night-950/80 dark:to-night-950/30 sm:dark:via-night-950/50 sm:dark:to-transparent" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            {t("Hello", "សួស្តី")}, {user?.full_name || user?.username}
          </h1>
          <p className="text-slate-600 dark:text-slate-300 mt-2">
            {loading
              ? t("Loading…", "កំពុងផ្ទុក…")
              : todo.length
                ? t(`You have ${todo.length} evaluation(s) to complete.`, `អ្នកមានការវាយតម្លៃ ${todo.length} ដែលត្រូវបំពេញ។`)
                : t("You have nothing to complete right now.", "អ្នកមិនមានការវាយតម្លៃដែលត្រូវបំពេញទេ។")}
          </p>
          {todo.length > 0 && (
            <Link
              href={`/my-evaluations/${todo[0].evaluation_id || todo[0].id}`}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-300 text-night-950 text-sm font-semibold transition-colors"
            >
              {t("Start with the most urgent", "ចាប់ផ្តើមពីអ្វីដែលបន្ទាន់")}
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
        {!loading && todo.length + doneCount > 0 && <ProgressRing done={doneCount} total={todo.length + doneCount} label={t("submitted", "បានដាក់ស្នើ")} />}
      </section>

      {mine.error && (
        <p className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-800 dark:text-rose-200">
          {t("Your evaluations could not be loaded. Try again in a moment.", "មិនអាចផ្ទុកការវាយតម្លៃបានទេ។ សូមព្យាយាមម្តងទៀត។")}
        </p>
      )}

      {toApprove > 0 && (
        <Link
          href="/team-reviews?tab=results"
          className="flex items-center gap-3 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200"
        >
          <ThumbsUp className="w-5 h-5 shrink-0" />
          <span className="text-sm font-medium flex-1">
            {t(`${toApprove} result(s) wait for your approval`, `លទ្ធផល ${toApprove} កំពុងរង់ចាំការអនុម័តរបស់អ្នក`)}
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </Link>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 items-start">
        <section className={`${card} lg:col-span-2`}>
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-blue-600" />
              {t("To do", "ត្រូវបំពេញ")}
            </h2>
            <Link href="/my-evaluations" className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
              {t("See all", "មើលទាំងអស់")}
            </Link>
          </div>
          {loading ? (
            <div className="p-5 pt-0 space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : todo.length === 0 ? (
            <div className="px-5 pb-8 pt-4 text-center">
              <CheckCircle2 className="w-8 h-8 mx-auto text-green-600 mb-2" />
              <p className="text-sm text-slate-500 dark:text-slate-400">{t("All done", "រួចរាល់ទាំងអស់")}</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
              {todo.slice(0, TODO_SHOWN).map((a) => {
                const late = a.due_date && a.due_date < today;
                return (
                  <li key={a.id} className="px-5 py-3.5 flex items-center gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {a.relationship_type === "SELF" ? t("Evaluate yourself", "វាយតម្លៃខ្លួនឯង") : a.evaluatee_name}
                        {a.relationship_type !== "SELF" && (
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            {" "}· {t("as", "ក្នុងនាម")} {relationshipLabel(a.relationship_type, t)}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {a.cycle_name}
                        {a.due_date && (
                          <span className={late ? "text-rose-600 dark:text-rose-400 font-medium" : ""}>
                            {" "}· {late ? t("overdue since", "ហួសកំណត់តាំងពី") : t("due", "កំណត់ត្រឹម")} {a.due_date}
                          </span>
                        )}
                      </p>
                    </div>
                    <Link
                      href={`/my-evaluations/${a.evaluation_id || a.id}`}
                      className="shrink-0 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                    >
                      {a.evaluation_status === "RETURNED" ? t("Revise", "កែសម្រួល") : t("Fill in", "បំពេញ")}
                    </Link>
                  </li>
                );
              })}
              {todo.length > TODO_SHOWN && (
                <li className="px-5 py-3 text-xs text-slate-500">
                  {t(`and ${todo.length - TODO_SHOWN} more`, `និង ${todo.length - TODO_SHOWN} ទៀត`)}
                </li>
              )}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section className={`${card} p-5`}>
            <h2 className="font-semibold text-slate-900 dark:text-white mb-3">{t("Latest result", "លទ្ធផលចុងក្រោយ")}</h2>
            {latest ? (
              <Link href={`/my-results/${latest.id}`} className="flex items-center gap-4 group">
                <span
                  className="w-12 h-12 rounded-xl text-white text-xl font-bold flex items-center justify-center shrink-0"
                  style={{ backgroundColor: latest.color_hex || "#2563eb" }}
                >
                  {latest.final_grade || "–"}
                </span>
                <span className="min-w-0">
                  <span className="block text-lg font-bold tabular-nums">
                    {latest.final_score !== null ? Number(latest.final_score).toFixed(2) : "–"}
                    <span className="text-xs font-normal text-slate-400"> / 5</span>
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400 truncate group-hover:underline">
                    {latest.cycle_name}
                  </span>
                </span>
              </Link>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t("Your result appears here once it is published.", "លទ្ធផលរបស់អ្នកនឹងបង្ហាញនៅទីនេះ ពេលប្រកាស។")}
              </p>
            )}
          </section>
        </div>
      </div>

      {isAdmin && (
        <section className={card}>
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <RotateCw className="w-4 h-4 text-blue-600" />
              {t("Review cycles in progress", "វដ្តវាយតម្លៃកំពុងដំណើរការ")}
            </h2>
            <Link href="/admin/cycles" className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
              {t("Manage cycles", "គ្រប់គ្រងវដ្ត")}
            </Link>
          </div>
          {running.length === 0 ? (
            <p className="px-5 pb-6 text-sm text-slate-500">
              {cycles.isLoading ? t("Loading…", "កំពុងផ្ទុក…") : t("No review is running.", "គ្មានវដ្តកំពុងដំណើរការទេ។")}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
              {running.map((c) => {
                const next = nextStep(c);
                return (
                  <li key={c.id}>
                    <Link href="/admin/cycles" className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-slate-900 dark:text-white truncate">{c.name}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">{next && t(next.en, next.km)}</span>
                      </span>
                      <StatusBadge status={c.status} className="self-start sm:self-center" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
