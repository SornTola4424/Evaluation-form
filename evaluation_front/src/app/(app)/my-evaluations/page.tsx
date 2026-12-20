"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ClipboardCheck,
  Calendar,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { isFinished } from "@/lib/cycle-steps";
import { relationshipLabel } from "@/lib/labels";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth, useLanguage } from "@/app/providers";

interface AssignmentItem {
  id: number;
  cycle_id: number;
  cycle_name: string;
  cycle_code: string;
  cycle_status: string;
  form_id?: number;
  form_name?: string;
  evaluatee_id: number;
  evaluatee_name: string;
  evaluatee_email: string;
  evaluatee_department: string;
  evaluator_id: number;
  evaluator_name: string;
  evaluator_user_type?: string;
  relationship_type: string;
  due_date: string;
  status: string;
  evaluation_id: number | null;
  evaluation_status: string;
  created_at: string;
}

const PAGE_SIZE = 6;

export default function MyEvaluationsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("PENDING");
  const [formFilter, setFormFilter] = useState<string>("ALL");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const { user } = useAuth();
  const { t } = useLanguage();

  const handleFilterChange = (nextFilter: string) => {
    setStatusFilter(nextFilter);
    setCurrentPage(1);
  };

  const handleFormFilterChange = (nextForm: string) => {
    setFormFilter(nextForm);
    setCurrentPage(1);
  };

  const { data: assignments, isLoading, error } = useQuery<AssignmentItem[]>({
    queryKey: ["my-evaluations"],
    queryFn: async () => {
      const res = await fetch("/api/proxy/v1/evaluations/my/");
      if (!res.ok) {
        throw new Error("Failed to load evaluations");
      }
      return res.json();
    },
  });

  const formOptions = Array.from(
    new Map(
      (assignments || [])
        .filter((item) => item.form_id && item.form_name)
        .map((item) => [String(item.form_id), { id: String(item.form_id), name: item.form_name as string }])
    ).values()
  );

  const filtered = (assignments || []).filter((item) => {
    if (formFilter !== "ALL" && String(item.form_id) !== formFilter) return false;
    const isItemSubmitted = item.status === "SUBMITTED" || item.evaluation_status === "SUBMITTED";
    if (statusFilter === "ALL") return true;
    if (statusFilter === "PENDING") return !isItemSubmitted && !isFinished({ status: item.cycle_status });
    if (statusFilter === "SUBMITTED") return isItemSubmitted;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const paginated = filtered.slice(startIndex, startIndex + PAGE_SIZE);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            {t("My Evaluations", "ការវាយតម្លៃរបស់ខ្ញុំ")}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t(
              "Evaluations assigned to you. Answers are saved as you type.",
              "ការវាយតម្លៃដែលបានចាត់តាំងឱ្យអ្នក។ ចម្លើយត្រូវរក្សាទុកដោយស្វ័យប្រវត្តិ។"
            )}
          </p>
        </div>

        {/* Form Selector + Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2.5">
          {formOptions.length > 0 && (
            <select
              value={formFilter}
              onChange={(e) => handleFormFilterChange(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-blue-500"
            >
              <option value="ALL">{t("All Forms", "គ្រប់ទម្រង់")}</option>
              {formOptions.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl text-xs font-medium">
          <button
            onClick={() => handleFilterChange("ALL")}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              statusFilter === "ALL"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            {t("All", "ទាំងអស់")} ({(assignments || []).length})
          </button>
          <button
            onClick={() => handleFilterChange("PENDING")}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              statusFilter === "PENDING"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            {t("To do", "ត្រូវបំពេញ")}
          </button>
          <button
            onClick={() => handleFilterChange("SUBMITTED")}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              statusFilter === "SUBMITTED"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            {t("Submitted", "បានដាក់ស្នើ")}
          </button>
          </div>
        </div>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between">
                <Skeleton className="h-8 w-24 rounded-lg" />
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="rounded-2xl p-6 bg-rose-50 border border-rose-200 dark:bg-rose-950/40 dark:border-rose-900 text-rose-800 dark:text-rose-200 flex items-center gap-3">
          <AlertCircle className="h-6 w-6 shrink-0" />
          <div>
            <p className="font-semibold">{t("Unable to load evaluation assignments", "ទាញការវាយតម្លៃមិនបាន")}</p>
            <p className="text-sm opacity-90">{(error as Error).message}</p>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && filtered.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-12 text-center bg-white/50 dark:bg-slate-900/50">
          <ClipboardCheck className="mx-auto h-12 w-12 text-slate-400 dark:text-slate-600" />
          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            {t("Nothing here", "មិនមានទេ")}
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {statusFilter === "PENDING"
              ? t("You have no evaluations to complete.", "អ្នកមិនមានការវាយតម្លៃដែលត្រូវបំពេញទេ។")
              : t("No evaluations match.", "រកមិនឃើញការវាយតម្លៃទេ។")}
          </p>
        </div>
      )}

      {/* Assignment Grid */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {paginated.map((item) => {
          const isSubmitted = item.status === "SUBMITTED" || item.evaluation_status === "SUBMITTED";
          const isServedResponse = user?.id != null && item.evaluator_id !== user.id;
          const evalId = item.evaluation_id || item.id;
          const isOver = isFinished({ status: item.cycle_status });

          return (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm hover:shadow-md transition-shadow duration-200"
            >
              <div className="space-y-4">
                {/* Badge and Relationship */}
                <div className="flex items-center justify-between">
                  <StatusBadge status={isSubmitted ? "SUBMITTED" : isOver ? "CLOSED" : item.evaluation_status} />
                  <span className="text-xs font-semibold tracking-wider uppercase text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-md">
                    {relationshipLabel(item.relationship_type, t)}
                  </span>
                </div>

                {/* Evaluatee Details */}
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    {isServedResponse
                      ? `${t("Submitted by", "ដាក់ស្នើដោយ")}: ${item.evaluator_name}`
                      : item.evaluatee_name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {isServedResponse
                      ? `${item.evaluator_user_type === "EXTERNAL" ? t("Guest Response", "ចម្លើយភ្ញៀវ") : t("User Response", "ចម្លើយអ្នកប្រើប្រាស់")} • ${item.form_name || item.evaluatee_name}`
                      : `${item.evaluatee_department || ""}`}
                  </p>
                </div>

                {/* Cycle and Due Date */}
                <div className="space-y-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3 text-xs">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span className="font-medium">{t("Cycle", "វដ្ត")}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-200 truncate max-w-[160px]">
                      {item.cycle_name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" /> {t("Due", "កាលកំណត់")}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-slate-200">
                      {item.due_date}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
                <Link
                  href={`/my-evaluations/${evalId}`}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-150 ${
                    isSubmitted || isOver
                      ? "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      : "bg-blue-600 text-white hover:bg-blue-700 shadow-sm hover:shadow"
                  }`}
                >
                  {!isSubmitted && isOver ? (
                    t("Closed without an answer", "បានបិទដោយមិនបានឆ្លើយ")
                  ) : isSubmitted ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      {t("View Submitted", "មើលចម្លើយដែលបានដាក់ស្នើ")}
                    </>
                  ) : (
                    <>
                      <span>{t("Fill Evaluation", "បំពេញការវាយតម្លៃ")}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination Controls (6 per page) */}
      {!isLoading && !error && filtered.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
          <p className="text-slate-500 dark:text-slate-400 tabular-nums">
            {t(
              `Showing ${startIndex + 1}–${Math.min(startIndex + PAGE_SIZE, filtered.length)} of ${filtered.length}`,
              `បង្ហាញ ${startIndex + 1}–${Math.min(startIndex + PAGE_SIZE, filtered.length)} នៃ ${filtered.length}`
            )}
          </p>

          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{t("Prev", "មុន")}</span>
              </button>

              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={`min-w-[32px] h-8 px-2 rounded-lg font-semibold tabular-nums transition-colors ${
                    pageNum === safePage
                      ? "bg-blue-600 text-white shadow-sm"
                      : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {pageNum}
                </button>
              ))}

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <span>{t("Next", "បន្ទាប់")}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
