"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ChevronRight, Loader2, ThumbsUp, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth, useLanguage } from "@/app/providers";
import { StatusBadge } from "@/components/ui/status-badge";
import { isAdminUser, relationshipLabel } from "@/lib/labels";

interface TeamAssignment {
  id: number | null; // null when the evaluator is anonymous
  cycle_id: number;
  cycle_name: string;
  evaluatee_id: number;
  evaluatee_name: string;
  evaluatee_email: string;
  evaluatee_department: string;
  evaluator_name: string;
  relationship_type: string;
  due_date: string;
  status: string;
  evaluation_id: number | null;
  evaluation_status: string;
}

interface TeamResult {
  id: number;
  cycle_id: number;
  cycle_name: string;
  evaluatee_id: number;
  evaluatee_name: string;
  calculated_score: string;
  calibrated_score: string | null;
  final_score: string | null;
  final_grade: string;
  color_hex: string;
  status: string;
  published_at: string | null;
}

export default function TeamReviewsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const userRoles = user?.roles || [];
  const isAdmin = isAdminUser(user);
  const isTeacher = !isAdmin && (user?.user_type === "TEACHER" || userRoles.includes("TEACHER"));

  const [assignments, setAssignments] = useState<TeamAssignment[]>([]);
  const [results, setResults] = useState<TeamResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"ASSIGNMENTS" | "RESULTS">("ASSIGNMENTS");
  const [cycle, setCycle] = useState(""); // "" until the user picks one: then the newest cycle
  const [search, setSearch] = useState("");
  const [approvingId, setApprovingId] = useState<number | null>(null);

  // Revision Dialog state
  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [selectedEvalId, setSelectedEvalId] = useState<number | null>(null);
  const [selectedEvalName, setSelectedEvalName] = useState("");
  const [revisionReason, setRevisionReason] = useState("");
  const [submittingRevision, setSubmittingRevision] = useState(false);

  const loadData = async () => {
    try {
      const [aRes, rRes] = await Promise.all([
        fetch("/api/proxy/v1/evaluations/team/"),
        fetch("/api/proxy/v1/results/team/")
      ]);
      if (aRes.ok) setAssignments(await aRes.json());
      if (rRes.ok) setResults(await rRes.json());
    } catch {
      toast.error(t("Failed to load team evaluation data", "ទាញទិន្នន័យក្រុមមិនបាន"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sets state only after the request returns
    loadData();
    if (new URLSearchParams(window.location.search).get("tab") === "results") setActiveTab("RESULTS");
  }, []);

  const handleApproveResult = async (resultId: number) => {
    setApprovingId(resultId);
    try {
      const res = await fetch(`/api/proxy/v1/results/${resultId}/approve/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: "Approved during manager review" })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message);
        loadData();
      } else {
        toast.error(data.error || "Approval failed");
      }
    } catch {
      toast.error(t("Error approving result", "អនុម័តលទ្ធផលមិនបាន"));
    } finally {
      setApprovingId(null);
    }
  };

  const handleOpenRevisionModal = (evalId: number, name: string) => {
    setSelectedEvalId(evalId);
    setSelectedEvalName(name);
    setRevisionReason("");
    setRevisionModalOpen(true);
  };

  const handleSubmitRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvalId || !revisionReason.trim()) return;

    setSubmittingRevision(true);
    try {
      const res = await fetch(`/api/proxy/v1/evaluations/${selectedEvalId}/request-revision/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: revisionReason.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(t("Evaluation returned for revision successfully.", "បានផ្ញើត្រឡប់ឲ្យកែសម្រួល។"));
        setRevisionModalOpen(false);
        loadData();
      } else {
        toast.error(data.detail || data.error || "Failed to request revision");
      }
    } catch {
      toast.error(t("Error requesting revision", "ស្នើឲ្យកែមិនបាន"));
    } finally {
      setSubmittingRevision(false);
    }
  };

  const cycleNames = new Map(
    [...assignments, ...results].map((row) => [String(row.cycle_id), row.cycle_name] as const)
  );
  const cycleOptions = [...cycleNames].sort((a, b) => Number(b[0]) - Number(a[0]));
  const selectedCycle = cycle || cycleOptions[0]?.[0] || "ALL";
  const matches = (row: { cycle_id: number; evaluatee_name: string }) =>
    (selectedCycle === "ALL" || String(row.cycle_id) === selectedCycle) &&
    row.evaluatee_name.toLowerCase().includes(search.trim().toLowerCase());
  const isSubmitted = (a: TeamAssignment) => a.evaluation_status === "SUBMITTED" || a.evaluation_status === "LOCKED";
  const shownAssignments = assignments
    .filter(matches)
    .sort((a, b) => a.evaluatee_name.localeCompare(b.evaluatee_name));
  const shownResults = results.filter(matches);
  const submittedCount = shownAssignments.filter(isSubmitted).length;
  const toApprove = shownResults.filter((r) => r.status === "CALCULATED" || r.status === "CALIBRATED").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {isAdmin
            ? t("Staff Reviews", "ការវាយតម្លៃបុគ្គលិក")
            : isTeacher ? t("Student Reports", "របាយការណ៍សិស្ស") : t("Team Reports", "របាយការណ៍ក្រុម")}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {t("Follow the evaluations, approve results and record discussions.", "តាមដានការវាយតម្លៃ អនុម័តលទ្ធផល និងកត់ត្រាការពិភាក្សា។")}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <select
          aria-label={t("Cycle", "វដ្ត")}
          value={selectedCycle}
          onChange={(e) => setCycle(e.target.value)}
          className="sm:w-72 px-3 py-2.5 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
        >
          {cycleOptions.map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
          <option value="ALL">{t("All cycles", "គ្រប់វដ្ត")}</option>
        </select>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("Search by name", "ស្វែងរកតាមឈ្មោះ")}
          className="sm:w-64 px-3 py-2.5 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
        />
      </div>

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
        {([
          ["ASSIGNMENTS", `${t("Evaluations", "ការវាយតម្លៃ")} (${submittedCount}/${shownAssignments.length})`],
          ["RESULTS", `${t("Results & Approvals", "លទ្ធផល និងការអនុម័ត")} (${shownResults.length})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`px-3 sm:px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${
              activeTab === key
                ? "border-blue-600 text-blue-600 dark:text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {label}
            {key === "RESULTS" && toApprove > 0 && (
              <span className="ml-2 px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[11px] font-bold">{toApprove}</span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
          
        </div>
      ) : (activeTab === "ASSIGNMENTS" ? shownAssignments : shownResults).length === 0 ? (
        <p className="p-12 text-center text-sm text-slate-500 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
          {search ? t("No one matches this name.", "រកមិនឃើញឈ្មោះនេះទេ។") : t("Nothing here yet.", "មិនទាន់មានទេ។")}
        </p>
      ) : activeTab === "ASSIGNMENTS" ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-400 border-b border-slate-200 dark:border-slate-800 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">{t("Employee", "បុគ្គលិក")}</th>
                  <th className="py-3 px-4">{t("Cycle", "វដ្ត")}</th>
                  <th className="py-3 px-4">{t("Evaluator", "អ្នកវាយតម្លៃ")}</th>
                  <th className="py-3 px-4">{t("Due", "កាលកំណត់")}</th>
                  <th className="py-3 px-4">{t("Status", "ស្ថានភាព")}</th>
                  <th className="py-3 px-4 text-right">{t("Action", "សកម្មភាព")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shownAssignments.map((asg, i) => (
                  <tr key={asg.id ?? `anonymous-${i}`} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/40">
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 dark:text-white block">{asg.evaluatee_name}</span>
                      <span className="text-[11px] text-slate-400">{asg.evaluatee_department}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-medium">{asg.cycle_name}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                        {relationshipLabel(asg.relationship_type, t)}
                      </span>
                      <span className="block text-[11px] text-slate-400 mt-0.5">{t("by", "ដោយ")} {asg.evaluator_name}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-500">{asg.due_date}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={asg.evaluation_status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {asg.evaluation_id && (
                          <Link
                            href={`/my-evaluations/${asg.evaluation_id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium"
                          >
                            <span>{t("Open", "បើក")}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                        )}
                        {asg.evaluation_id && asg.evaluation_status === "SUBMITTED" && (
                          <button
                            onClick={() => handleOpenRevisionModal(asg.evaluation_id!, asg.evaluatee_name)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-medium hover:bg-amber-100"
                            title={t("Return evaluation for revision", "ផ្ញើត្រឡប់ឲ្យកែសម្រួល")}
                          >
                            <span>{t("Request Revision", "ស្នើកែសម្រួល")}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-400 border-b border-slate-200 dark:border-slate-800 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">{t("Employee", "បុគ្គលិក")}</th>
                  <th className="py-3 px-4">{t("Cycle", "វដ្ត")}</th>
                  <th className="py-3 px-4">{t("Score", "ពិន្ទុ")}</th>
                  <th className="py-3 px-4">{t("Status", "ស្ថានភាព")}</th>
                  <th className="py-3 px-4 text-right">{t("Action", "សកម្មភាព")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shownResults.map((res) => (
                  <tr key={res.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/40">
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{res.evaluatee_name}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{res.cycle_name}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{res.final_score === null ? "–" : Number(res.final_score).toFixed(2)}</span>
                        <span
                          className="px-2 py-0.5 rounded text-[11px] font-bold text-white shadow-xs"
                          style={{ backgroundColor: res.color_hex }}
                        >
                          {res.final_grade || "–"}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={res.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {res.status === "CALCULATED" || res.status === "CALIBRATED" ? (
                        <button
                          onClick={() => handleApproveResult(res.id)}
                          disabled={approvingId === res.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white font-medium text-xs disabled:opacity-50"
                        >
                          {approvingId === res.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ThumbsUp className="w-3.5 h-3.5" />}
                          <span>{t("Approve", "អនុម័ត")}</span>
                        </button>
                      ) : res.status === "PUBLISHED" && res.evaluatee_id !== user?.id ? (
                        <Link
                          href={`/my-results/${res.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs"
                        >
                          <span>{t("Discussion & Goals", "ពិភាក្សា និងគោលដៅ")}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Request Revision Modal */}
      {revisionModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">{t("Request Evaluation Revision", "ស្នើឲ្យកែសម្រួល")}</h3>
              <button onClick={() => setRevisionModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              {t("You are requesting revision for", "អ្នកកំពុងស្នើឲ្យកែការវាយតម្លៃរបស់")} <strong>{selectedEvalName}</strong>{t(". Tell the evaluator what to change. They can then edit the form again.", "។ សូមប្រាប់អ្វីដែលត្រូវកែ។ អ្នកវាយតម្លៃនឹងអាចកែទម្រង់ម្តងទៀត។")}
            </p>

            <form onSubmit={handleSubmitRevision} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t("What should change? (required)", "ត្រូវកែអ្វី? (ចាំបាច់)")}
                </label>
                <textarea
                  required
                  rows={4}
                  value={revisionReason}
                  onChange={(e) => setRevisionReason(e.target.value)}
                  placeholder={t("e.g. Please elaborate on section 2 ratings with specific quarterly project outcomes.", "ឧ. សូមបន្ថែមឧទាហរណ៍សម្រាប់ពិន្ទុផ្នែកទី 2។")}
                  className="w-full text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRevisionModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  {t("Cancel", "បោះបង់")}
                </button>
                <button
                  type="submit"
                  disabled={submittingRevision || revisionReason.trim().length < 5}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submittingRevision ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{t("Return for Revision", "ផ្ញើត្រឡប់")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
