"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Calendar,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  BarChart3,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/app/providers";

interface ResultItem {
  id: number;
  cycle_id: number;
  cycle_name: string;
  cycle_code: string;
  evaluatee_id: number;
  evaluatee_name: string;
  calculated_score: number | null;
  calibrated_score: number | null;
  final_score: number | null;
  final_grade: string | null;
  color_hex: string;
  response_count?: number;
  status: string;
  published_at: string | null;
  acknowledged_at: string | null;
}

export default function MyResultsPage() {
  const { t } = useLanguage();

  const { data: results, isLoading, error } = useQuery<ResultItem[]>({
    queryKey: ["my-results"],
    queryFn: async () => {
      const res = await fetch("/api/proxy/v1/results/my/");
      if (!res.ok) {
        throw new Error("Failed to load results");
      }
      return res.json();
    },
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
          {t("My Results & Feedback", "លទ្ធផលការវាយតម្លៃរបស់ខ្ញុំ")}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {t(
            "Review your finalized performance scores, competency breakdown, and acknowledgment status.",
            "ពិនិត្យមើលពិន្ទុការវាយតម្លៃចុងក្រោយ ការវិភាគសមត្ថភាព និងស្ថានភាពទទួលស្គាល់របស់អ្នក។"
          )}
        </p>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-12 w-24 rounded-xl" />
              <Skeleton className="h-8 w-full rounded-xl" />
            </div>
          ))}
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="rounded-2xl p-6 bg-rose-50 border border-rose-200 dark:bg-rose-950/40 dark:border-rose-900 text-rose-800 dark:text-rose-200 flex items-center gap-3">
          <AlertCircle className="h-6 w-6 shrink-0" />
          <div>
            <p className="font-semibold">{t("Unable to load evaluation results", "ទាញលទ្ធផលមិនបាន")}</p>
            <p className="text-sm opacity-90">{(error as Error).message}</p>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && (!results || results.length === 0) && (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-12 text-center bg-white/50 dark:bg-slate-900/50">
          <BarChart3 className="mx-auto h-12 w-12 text-slate-400 dark:text-slate-600" />
          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            {t("No results yet", "មិនទាន់មានលទ្ធផល")}
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {t("Your review result appears here after HR publishes it.", "លទ្ធផលរបស់អ្នកនឹងបង្ហាញនៅទីនេះ បន្ទាប់ពី HR ប្រកាស។")}
          </p>
        </div>
      )}

      {/* Results Cards */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {(results || []).map((item) => {
          const isAck = item.acknowledged_at !== null;
          const score = item.final_score !== null ? Number(item.final_score).toFixed(2) : "N/A";
          const grade = item.final_grade || "N/A";
          const colorHex = item.color_hex || "#16a34a";

          return (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm hover:shadow-md transition-shadow duration-200"
            >
              <div className="space-y-4">
                {/* Header cycle and status */}
                <div className="flex items-center justify-between">
                  <StatusBadge status={item.status} />
                  {isAck && (
                    <span className="text-xs text-green-700 dark:text-green-400 inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {t("Acknowledged", "បានទទួលស្គាល់")}
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {item.cycle_name}
                  </h3>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mt-1">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      {item.published_at ? new Date(item.published_at).toLocaleDateString() : "Pending"}
                    </span>
                    <span className="font-medium bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                      {item.response_count ?? 0} {t(item.response_count === 1 ? "answer" : "answers", "ចម្លើយ")}
                    </span>
                  </div>
                </div>

                {/* Score & Grade Display Banner */}
                <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                      {t("Overall Score", "ពិន្ទុសរុប")}
                    </span>
                    <span className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                      {score} <span className="text-sm font-normal text-slate-400">/ 5.0</span>
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                      {t("Grade", "និទ្ទេស")}
                    </span>
                    <span
                      className="inline-block px-3 py-1 rounded-lg text-white font-extrabold text-lg shadow-sm"
                      style={{ backgroundColor: colorHex }}
                    >
                      {grade}
                    </span>
                  </div>
                </div>
              </div>

              {/* View Detail Link */}
              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
                <Link
                  href={`/my-results/${item.id}`}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-sm"
                >
                  <span>{t("View Full Report", "មើលរបាយការណ៍លម្អិត")}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
