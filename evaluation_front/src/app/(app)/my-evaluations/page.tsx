"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { 
  ClipboardCheck, 
  Calendar, 
  User as UserIcon, 
  Clock, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle,
  Filter
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

interface AssignmentItem {
  id: number;
  cycle_id: number;
  cycle_name: string;
  cycle_code: string;
  evaluatee_id: number;
  evaluatee_name: string;
  evaluatee_email: string;
  evaluatee_department: string;
  evaluator_id: number;
  evaluator_name: string;
  relationship_type: string;
  due_date: string;
  status: string;
  evaluation_id: number | null;
  evaluation_status: string;
  created_at: string;
}

export default function MyEvaluationsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const { data: assignments, isLoading, error } = useQuery<AssignmentItem[]>({
    queryKey: ["my-evaluations"],
    queryFn: async () => {
      const res = await fetch("/api/proxy/evaluations/my/");
      if (!res.ok) {
        throw new Error("Failed to load evaluations");
      }
      return res.json();
    },
  });

  const filtered = (assignments || []).filter((item) => {
    if (statusFilter === "ALL") return true;
    if (statusFilter === "PENDING") return item.status === "PENDING" || item.evaluation_status === "DRAFT";
    if (statusFilter === "SUBMITTED") return item.status === "SUBMITTED" || item.evaluation_status === "SUBMITTED";
    return true;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ClipboardCheck className="h-7 w-7 text-blue-600 dark:text-blue-400" />
            My Evaluations / ការវាយតម្លៃរបស់ខ្ញុំ
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Complete assigned performance reviews and 360-degree feedback assessments.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl text-xs font-medium">
          <button
            onClick={() => setStatusFilter("ALL")}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              statusFilter === "ALL"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            All ({(assignments || []).length})
          </button>
          <button
            onClick={() => setStatusFilter("PENDING")}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              statusFilter === "PENDING"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            In Progress / Pending
          </button>
          <button
            onClick={() => setStatusFilter("SUBMITTED")}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              statusFilter === "SUBMITTED"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            Completed
          </button>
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
            <p className="font-semibold">Unable to load evaluation assignments</p>
            <p className="text-sm opacity-90">{(error as Error).message}</p>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && filtered.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-12 text-center bg-white/50 dark:bg-slate-900/50">
          <ClipboardCheck className="mx-auto h-12 w-12 text-slate-400 dark:text-slate-600" />
          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            No evaluations found
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            You currently have no pending performance evaluations in this category.
          </p>
        </div>
      )}

      {/* Assignment Grid */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((item) => {
          const isSubmitted = item.status === "SUBMITTED" || item.evaluation_status === "SUBMITTED";
          const evalId = item.evaluation_id || item.id;

          return (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm hover:shadow-md transition-shadow duration-200"
            >
              <div className="space-y-4">
                {/* Badge and Relationship */}
                <div className="flex items-center justify-between">
                  <Badge variant={isSubmitted ? "success" : "default"}>
                    {isSubmitted ? "Completed" : "In Progress"}
                  </Badge>
                  <span className="text-xs font-semibold tracking-wider uppercase text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-md">
                    {item.relationship_type}
                  </span>
                </div>

                {/* Evaluatee Details */}
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <UserIcon className="h-4 w-4 text-slate-400 shrink-0" />
                    {item.evaluatee_name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {item.evaluatee_department || "Staff Member"} • {item.evaluatee_email}
                  </p>
                </div>

                {/* Cycle and Due Date */}
                <div className="space-y-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3 text-xs">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span className="font-medium">Cycle:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-200 truncate max-w-[160px]">
                      {item.cycle_name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" /> Due Date:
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
                    isSubmitted
                      ? "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      : "bg-blue-600 text-white hover:bg-blue-700 shadow-sm hover:shadow"
                  }`}
                >
                  {isSubmitted ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      View Submitted
                    </>
                  ) : (
                    <>
                      <span>Fill Evaluation / បំពេញការវាយតម្លៃ</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
