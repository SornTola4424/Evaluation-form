"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  SlidersHorizontal,
  Search,
  AlertCircle,
  Save,
  Loader2,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import { useLanguage } from "@/app/providers";
import { StatusBadge } from "@/components/ui/status-badge";
import { isSurveyCode } from "@/lib/labels";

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
  appeal_reason: string | null;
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
  const { t } = useLanguage();

  // The Review Cycles page links here with the cycle to look at
  const [selectedCycleId, setSelectedCycleId] = useState<string>("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
    setSelectedCycleId(new URLSearchParams(window.location.search).get("cycle") || "");
  }, []);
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
      toast.success(t("Calibration score applied successfully!", "បានកែសម្រួលពិន្ទុដោយជោគជ័យ!"));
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

  const decide = useMutation({
    mutationFn: async ({ path, body }: { path: string; body: object }) => {
      const res = await fetch(`/api/proxy/v1/results/${path}/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || payload.detail || "Request failed");
      return payload as { message: string };
    },
    onSuccess: (payload) => {
      queryClient.invalidateQueries({ queryKey: ["calibration-results"] });
      toast.success(payload.message);
      setActiveItem(null);
      setReason("");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  // A published score is final unless the employee has appealed it
  // and there is nothing to adjust until enough people have answered
  const canAdjust = (item: CalibrationResultItem) => item.status !== "PUBLISHED" && item.final_score !== null;

  // Survey answers are not part of a review; they are on the Reports page
  const cycles = (data?.cycles || []).filter((c) => !isSurveyCode(c.code));
  const reviewIds = new Set(cycles.map((c) => c.id));
  const results = (data?.results || []).filter((r) => reviewIds.has(r.cycle_id));

  // Filter results
  const filteredResults = results.filter((item) => {
    const matchesSearch =
      item.evaluatee_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.employee_id && item.employee_id.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (item.org_unit_name && item.org_unit_name.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesGrade = selectedGrade === "ALL" || item.final_grade === selectedGrade;

    return matchesSearch && matchesGrade;
  });

  const scores = results.flatMap((r) => (r.final_score === null ? [] : [Number(r.final_score)]));
  const avgScore = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : "–";
  const waitingCount = results.filter((r) => r.status === "CALCULATED" || r.status === "CALIBRATED").length;
  const appealCount = results.filter((r) => r.status === "DISPUTED").length;

  const gradeCounts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  results.forEach((r) => {
    if (r.final_grade && gradeCounts[r.final_grade] !== undefined) {
      gradeCounts[r.final_grade] += 1;
    }
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t("Scores & Appeals", "ពិន្ទុ និងការប្តឹងតវ៉ា")}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t(
              "Adjust a score with a reason, approve it, or decide an appeal.",
              "កែពិន្ទុដោយមានមូលហេតុ អនុម័ត ឬសម្រេចលើការប្តឹងតវ៉ា។"
            )}
          </p>
        </div>
        <div>
          <select
            value={selectedCycleId}
            onChange={(e) => setSelectedCycleId(e.target.value)}
            aria-label={t("Cycle", "វដ្ត")}
            className="w-full md:w-72 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">{t("All review cycles", "គ្រប់វដ្តវាយតម្លៃ")}</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          [t("Waiting for approval", "រង់ចាំអនុម័ត"), waitingCount],
          [t("Open appeals", "ការប្តឹងតវ៉ា"), appealCount],
          [t("Average score", "ពិន្ទុមធ្យម"), avgScore],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
            <p className="text-2xl font-bold tabular-nums mt-1">{value}</p>
          </div>
        ))}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t("Grades", "និទ្ទេស")}</p>
          <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm tabular-nums">
            {Object.entries(gradeCounts).map(([grade, count]) => (
              <span key={grade} className={count ? "" : "text-slate-400"}>
                <strong>{grade}</strong> {count}
              </span>
            ))}
          </p>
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
            placeholder={t("Search by employee name, ID, or department...", "ស្វែងរកឈ្មោះ លេខកូដ ឬនាយកដ្ឋាន...")}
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
            <p className="font-semibold">{t("Error loading calibration table", "ទាញពិន្ទុមិនបាន")}</p>
            <p className="text-xs text-slate-400">{(error as Error).message}</p>
          </div>
        ) : filteredResults.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <SlidersHorizontal className="mx-auto h-10 w-10 mb-2 opacity-40" />
            <p className="font-semibold text-slate-700 dark:text-slate-300">{t("No results match", "គ្មានលទ្ធផលត្រូវគ្នា")}</p>
            <p className="text-xs text-slate-400">{t("Try adjusting your filters or selecting a different cycle.", "សូមប្តូរតម្រង ឬជ្រើសវដ្តផ្សេង។")}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">{t("Employee", "បុគ្គលិក")}</th>
                  <th className="px-4 py-3.5 font-semibold">{t("Cycle", "វដ្ត")}</th>
                  <th className="px-4 py-3.5 font-semibold">{t("Score", "ពិន្ទុ")}</th>
                  <th className="px-4 py-3.5 font-semibold">{t("Status", "ស្ថានភាព")}</th>
                  <th className="px-4 py-3.5 font-semibold text-right">{t("Action", "សកម្មភាព")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredResults.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="px-4 py-4">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{item.evaluatee_name}</p>
                      <p className="text-slate-500 dark:text-slate-400">{item.org_unit_name || "–"}</p>
                    </td>
                    <td className="px-4 py-4">{item.cycle_name}</td>
                    <td className="px-4 py-4">
                      {item.final_score === null ? (
                        <span className="text-slate-500">{t("Not enough answers yet", "ចម្លើយមិនទាន់គ្រប់")}</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                            {Number(item.final_score).toFixed(2)}
                          </span>
                          <span
                            className="px-2 py-0.5 rounded-md text-white font-bold"
                            style={{ backgroundColor: item.grade_color_hex || "#475569" }}
                          >
                            {item.final_grade || "–"}
                          </span>
                        </div>
                      )}
                      {item.calibrated_score !== null && (
                        <p className="mt-1 max-w-[220px] text-slate-500 dark:text-slate-400">
                          {t("was", "ពីមុន")} {Number(item.calculated_score).toFixed(2)}
                          {item.latest_adjustment_reason && ` · ${item.latest_adjusted_by || "HR"}: ${item.latest_adjustment_reason}`}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={!canAdjust(item)}
                          title={canAdjust(item) ? undefined : t("A published score changes only after an appeal", "ពិន្ទុដែលបានប្រកាស អាចកែបានតែក្រោយការប្តឹងតវ៉ា")}
                          onClick={() => handleOpenAdjust(item)}
                          className={`px-3 py-2 rounded-lg font-semibold whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                            item.status === "DISPUTED"
                              ? "bg-blue-600 hover:bg-blue-700 text-white"
                              : "border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          {item.status === "DISPUTED" ? t("Decide Appeal", "សម្រេចការប្តឹង") : t("Adjust", "កែពិន្ទុ")}
                        </button>
                        {(item.status === "CALCULATED" || item.status === "CALIBRATED") && (
                          <button
                            type="button"
                            disabled={decide.isPending}
                            title={t("For employees without a manager, or when the manager is away", "សម្រាប់បុគ្គលិកគ្មានអ្នកគ្រប់គ្រង ឬអ្នកគ្រប់គ្រងអវត្តមាន")}
                            onClick={() => decide.mutate({ path: `${item.id}/approve`, body: { comment: "Approved by HR" } })}
                            className="px-3 py-2 rounded-lg bg-green-700 hover:bg-green-800 text-white font-semibold disabled:opacity-50"
                          >
                            {t("Approve", "អនុម័ត")}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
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
                  "The reason is kept with the score.",
                  "មូលហេតុនឹងត្រូវរក្សាទុកជាមួយពិន្ទុ។"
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
                    {[activeItem.org_unit_name, activeItem.position_title].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400 block font-medium">{t("Calculated:", "ពិន្ទុគណនា៖")}</span>
                  <span className="text-base font-extrabold text-slate-800 dark:text-slate-200">
                    {Number(activeItem.calculated_score || 0).toFixed(2)}
                  </span>
                </div>
              </div>

              {activeItem.appeal_reason && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <strong className="block">{t("The employee's appeal", "ការប្តឹងតវ៉ារបស់បុគ្គលិក")}</strong>
                  <p className="whitespace-pre-line">{activeItem.appeal_reason}</p>
                  <p className="mt-1 opacity-80">
                    {t(
                      "Save a new score to accept it, or reject it and keep the published score. The employee sees the reason you write below.",
                      "រក្សាទុកពិន្ទុថ្មីដើម្បីយល់ព្រម ឬបដិសេធដើម្បីរក្សាពិន្ទុដដែល។ បុគ្គលិកនឹងឃើញមូលហេតុដែលអ្នកសរសេរ។"
                    )}
                  </p>
                </div>
              )}

              {/* Score Slider / Number Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {t("New score", "ពិន្ទុថ្មី")}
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
                    {t("Reason (at least 5 characters)", "មូលហេតុ (យ៉ាងតិច ៥ តួអក្សរ)")}
                  </label>
                </div>

                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={t("Why should this score change?", "ហេតុអ្វីត្រូវកែពិន្ទុនេះ?")}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <DialogFooter>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                {t("Cancel", "បោះបង់")}
              </button>
              {activeItem.status === "DISPUTED" && (
                <button
                  type="button"
                  disabled={reason.trim().length < 10 || decide.isPending}
                  title={t("Needs a reason of at least 10 characters", "ត្រូវមានហេតុផលយ៉ាងតិច 10 តួអក្សរ")}
                  onClick={() =>
                    decide.mutate({ path: `${activeItem.id}/appeal/reject`, body: { reason: reason.trim() } })
                  }
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {t("Reject Appeal", "បដិសេធការតវ៉ា")}
                </button>
              )}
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
                    {t("Applying...", "កំពុងរក្សាទុក...")}
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    {t("Save Adjusted Score", "រក្សាទុកពិន្ទុថ្មី")}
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
