"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  SlidersHorizontal,
  Search,
  Filter,
  User,
  Building,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ArrowUpDown,
  History,
  TrendingUp,
  Save,
  Loader2,
  Sparkles,
  ChevronRight
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import { useLanguage } from "@/app/providers";

interface CalibrationResultItem {
  id: number;
  cycle_id: number;
  cycle_name: string;
  evaluatee_id: number;
  evaluatee_name: string;
  employee_id: string;
  org_unit_name: string;
  position_title: string;
  calculated_score: number | null;
  calibrated_score: number | null;
  final_score: number | null;
  final_grade: string | null;
  grade_color_hex: string;
  rank_in_unit: number | null;
  status: string;
  latest_adjustment_reason: string | null;
  latest_adjusted_by: string | null;
}

interface CalibrationSessionItem {
  id: number;
  name: string;
  cycle_id: number;
  cycle_name: string;
  org_unit_name: string;
  facilitator_name: string;
  status: string;
}

interface CycleOption {
  id: number;
  name: string;
  code: string;
  status: string;
}

interface CalibrationData {
  results: CalibrationResultItem[];
  sessions: CalibrationSessionItem[];
  cycles: CycleOption[];
}

export default function CalibrationBoardPage() {
  const queryClient = useQueryClient();
  const { locale, t } = useLanguage();

  const [selectedCycleId, setSelectedCycleId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGrade, setSelectedGrade] = useState("ALL");

  // Adjustment Modal State
  const [activeItem, setActiveItem] = useState<CalibrationResultItem | null>(null);
  const [newScore, setNewScore] = useState<number>(4.0);
  const [reason, setReason] = useState<string>("");

  // Fetch Calibration Results
  const { data, isLoading, error } = useQuery<CalibrationData>({
    queryKey: ["calibration-results", selectedCycleId],
    queryFn: async () => {
      const url = selectedCycleId
        ? `/api/proxy/calibration/results/?cycle_id=${selectedCycleId}`
        : `/api/proxy/calibration/results/`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error("Failed to load calibration board");
      }
      return res.json();
    },
  });

  // Apply Calibration Mutation
  const adjustMutation = useMutation({
    mutationFn: async (payload: {
      result_id: number;
      new_score: number;
      reason: string;
      session_id?: number;
    }) => {
      const res = await fetch("/api/proxy/calibration/adjust/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || err.error || "Failed to adjust score");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calibration-results"] });
      toast.success("Calibration score applied successfully! / បានកែសម្រួលពិន្ទុដោយជោគជ័យ!");
      setActiveItem(null);
      setReason("");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const handleOpenAdjust = (item: CalibrationResultItem) => {
    setActiveItem(item);
    setNewScore(Number(item.final_score || item.calculated_score || 4.0));
    setReason("");
  };

  const results = data?.results || [];
  const cycles = data?.cycles || [];
  const sessions = data?.sessions || [];

  // Filter results
  const filteredResults = results.filter((item) => {
    const matchesSearch =
      item.evaluatee_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.employee_id && item.employee_id.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (item.org_unit_name && item.org_unit_name.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesGrade = selectedGrade === "ALL" || item.final_grade === selectedGrade;

    return matchesSearch && matchesGrade;
  });

  // Metric aggregates
  const totalEmployees = results.length;
  const avgScore =
    totalEmployees > 0
      ? (
          results.reduce((acc, curr) => acc + Number(curr.final_score || 0), 0) /
          totalEmployees
        ).toFixed(2)
      : "0.00";

  const gradeCounts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  results.forEach((r) => {
    if (r.final_grade && gradeCounts[r.final_grade] !== undefined) {
      gradeCounts[r.final_grade] += 1;
    }
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <SlidersHorizontal className="h-7 w-7 text-blue-600 dark:text-blue-400" />
            {t("Calibration Board", "ក្រុមប្រឹក្សាកែតម្រូវពិន្ទុ")}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t(
              "Review and normalize evaluation score distributions across organizational units.",
              "ពិនិត្យ និងកែសម្រួលការបែងចែកពិន្ទុវាយតម្លៃឱ្យមានតុល្យភាពទូទាំងអង្គភាព។"
            )}
          </p>
        </div>

        {/* Cycle Selector */}
        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Cycle:</label>
          <select
            value={selectedCycleId}
            onChange={(e) => setSelectedCycleId(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
          >
            <option value="">All Active Cycles</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* METRICS ROW */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Employees */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Evaluatees</span>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1">{totalEmployees}</p>
        </div>

        {/* Average Score */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Cycle Mean Score</span>
          <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">
            {avgScore} <span className="text-xs font-normal text-slate-400">/ 5.00</span>
          </p>
        </div>

        {/* Sessions Active */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Calibration Committee</span>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1">
            {sessions.length || 1} <span className="text-xs font-normal text-slate-400">Sessions</span>
          </p>
        </div>

        {/* Grade Distribution */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Grade Mix</span>
            <div className="flex items-center gap-1.5 mt-2">
              <span className="text-xs px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold dark:bg-emerald-950 dark:text-emerald-300">
                A: {gradeCounts.A}
              </span>
              <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold dark:bg-blue-950 dark:text-blue-300">
                B: {gradeCounts.B}
              </span>
              <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold dark:bg-amber-950 dark:text-amber-300">
                C: {gradeCounts.C}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* SEARCH AND FILTER BAR */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by employee name, ID, or department..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
          />
        </div>

        {/* Grade Filter */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl text-xs font-medium shrink-0">
          {["ALL", "A", "B", "C", "D", "E"].map((g) => (
            <button
              key={g}
              onClick={() => setSelectedGrade(g)}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                selectedGrade === g
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* DATA TABLE */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-8 space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-500">
            <AlertCircle className="mx-auto h-8 w-8 mb-2" />
            <p className="font-semibold">Error loading calibration table</p>
            <p className="text-xs text-slate-400">{(error as Error).message}</p>
          </div>
        ) : filteredResults.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <SlidersHorizontal className="mx-auto h-10 w-10 mb-2 opacity-40" />
            <p className="font-semibold text-slate-700 dark:text-slate-300">No matching evaluation records found</p>
            <p className="text-xs text-slate-400">Try adjusting your filters or selecting a different cycle.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3.5 font-bold">Employee</th>
                  <th className="px-5 py-3.5 font-bold">Department / Position</th>
                  <th className="px-5 py-3.5 font-bold text-center">Calculated</th>
                  <th className="px-5 py-3.5 font-bold text-center">Calibrated</th>
                  <th className="px-5 py-3.5 font-bold text-center">Final Score</th>
                  <th className="px-5 py-3.5 font-bold text-center">Grade</th>
                  <th className="px-5 py-3.5 font-bold">Latest Adjustment / Reason</th>
                  <th className="px-5 py-3.5 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredResults.map((item) => {
                  const hasAdjustment = Boolean(item.calibrated_score);
                  const colorHex = item.grade_color_hex || "#16a34a";

                  return (
                    <tr
                      key={item.id}
                      onClick={() => handleOpenAdjust(item)}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
                    >
                      {/* Employee */}
                      <td className="px-5 py-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                          {item.evaluatee_name}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {item.employee_id || "EMP-N/A"}
                        </div>
                      </td>

                      {/* Department / Position */}
                      <td className="px-5 py-4">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {item.org_unit_name || "Engineering"}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.position_title || "Staff"}
                        </div>
                      </td>

                      {/* Calculated */}
                      <td className="px-5 py-4 text-center font-semibold text-slate-600 dark:text-slate-400">
                        {item.calculated_score !== null ? Number(item.calculated_score).toFixed(2) : "—"}
                      </td>

                      {/* Calibrated */}
                      <td className="px-5 py-4 text-center">
                        {item.calibrated_score !== null ? (
                          <span className="font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-md">
                            {Number(item.calibrated_score).toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* Final Score */}
                      <td className="px-5 py-4 text-center font-extrabold text-sm text-slate-900 dark:text-slate-100">
                        {item.final_score !== null ? Number(item.final_score).toFixed(2) : "—"}
                      </td>

                      {/* Grade */}
                      <td className="px-5 py-4 text-center">
                        <span
                          className="inline-block px-2.5 py-0.5 rounded-md text-white font-black text-xs shadow-xs"
                          style={{ backgroundColor: colorHex }}
                        >
                          {item.final_grade || "—"}
                        </span>
                      </td>

                      {/* Latest Adjustment Reason */}
                      <td className="px-5 py-4 max-w-xs">
                        {item.latest_adjustment_reason ? (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate" title={item.latest_adjustment_reason}>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.latest_adjusted_by || "HR"}:{" "}
                            </span>
                            {item.latest_adjustment_reason}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">No adjustments</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenAdjust(item);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-xs"
                        >
                          <span>Adjust</span>
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CALIBRATION ADJUSTMENT MODAL / SIDE-PANEL DIALOG */}
      <Dialog open={Boolean(activeItem)} onOpenChange={(open) => !open && setActiveItem(null)}>
        {activeItem && (
          <>
            <DialogHeader>
              <DialogTitle>{t("Adjust Score", "កែសម្រួលពិន្ទុវាយតម្លៃ")}</DialogTitle>
              <DialogDescription>
                {t(
                  "Calibrate employee score through Oracle PKG_EVALUATION.apply_calibration procedure.",
                  "កែសម្រួលពិន្ទុបុគ្គលិកតាមរយៈ Oracle PKG_EVALUATION.apply_calibration procedure។"
                )}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 my-2">
              {/* Employee Summary Card */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-4 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    {activeItem.evaluatee_name}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {activeItem.org_unit_name || "Engineering"} • {activeItem.position_title}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400 block font-medium">Calculated:</span>
                  <span className="text-base font-extrabold text-slate-800 dark:text-slate-200">
                    {Number(activeItem.calculated_score || 0).toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Score Slider / Number Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    New Calibrated Score (1.00 - 5.00):
                  </label>
                  <span className="text-lg font-black text-blue-600 dark:text-blue-400 font-mono">
                    {newScore.toFixed(2)}
                  </span>
                </div>

                <input
                  type="range"
                  min="1.0"
                  max="5.0"
                  step="0.05"
                  value={newScore}
                  onChange={(e) => setNewScore(parseFloat(e.target.value))}
                  className="w-full accent-blue-600 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                />

                <div className="flex justify-between text-[11px] text-slate-400 font-medium px-1">
                  <span>1.0 (E)</span>
                  <span>2.0 (D)</span>
                  <span>3.0 (C)</span>
                  <span>4.0 (B)</span>
                  <span>5.0 (A)</span>
                </div>
              </div>

              {/* MANDATORY REASON FIELD (STRICT ENFORCEMENT) */}
              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {t("Mandatory Calibration Reason (required): *", "មូលហេតុកែសម្រួលពិន្ទុ (ចាំបាច់): *")}
                  </label>
                  <span className={`text-[11px] font-semibold ${
                    reason.trim().length >= 5 ? "text-emerald-600" : "text-rose-500"
                  }`}>
                    {reason.trim().length} / 5 min chars
                  </span>
                </div>

                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Provide substantive justification for score calibration (e.g. cross-team peer normalization, exceptional strategic impact)..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {reason.trim().length < 5 && (
                  <p className="text-[11px] text-rose-500 font-medium">
                    * Oracle stored procedure rejects calibration adjustments without a mandatory reason.
                  </p>
                )}
              </div>
            </div>

            <DialogFooter>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reason.trim().length < 5 || adjustMutation.isPending}
                onClick={() => {
                  adjustMutation.mutate({
                    result_id: activeItem.id,
                    new_score: newScore,
                    reason: reason.trim(),
                  });
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                {adjustMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Applying...
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    Save Adjusted Score
                  </>
                )}
              </button>
            </DialogFooter>
          </>
        )}
      </Dialog>
    </div>
  );
}
