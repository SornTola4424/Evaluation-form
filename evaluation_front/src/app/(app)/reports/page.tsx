"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  BarChart3,
  TrendingUp,
  AlertTriangle,
  Clock,
  Layers,
  Award,
  Download,
  CheckCircle2,
  Calendar,
  Loader2,
  FileSpreadsheet,
  Users,
  ShieldCheck,
  ExternalLink,
  ChevronRight,
  Eye,
  Filter,
  Search,
  MessageSquare,
  Sparkles,
  Printer,
  X,
  Star,
  FileText,
  User as UserNavIcon
} from "lucide-react";
import { useAuth } from "@/app/providers";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell
} from "recharts";
import { toast } from "sonner";

interface ProgressItem {
  cycle_id: number;
  cycle_name: string;
  total_assignments: number;
  submitted: number;
  in_progress: number;
  pending: number;
  completion_pct: string;
}

interface GradeDist {
  cycle_id: number;
  final_grade: string;
  people: number;
  pct: string;
}

interface UnitCompAvg {
  cycle_id: number;
  org_unit_name: string;
  competency_name: string;
  avg_score: string;
  people: number;
}

interface OverdueItem {
  id: number;
  evaluator_name: string;
  email: string;
  relationship_type: string;
  due_date: string;
  days_overdue: number;
}

interface FormCreator {
  id: number;
  name: string;
  username: string;
  email: string;
}

interface FormSummaryItem {
  id: number;
  code: string;
  name: string;
  status: string;
  type_name: string;
  created_by_id?: number;
  created_by_name?: string;
  is_mine?: boolean;
  total_submissions: number;
  guest_submissions: number;
  user_submissions: number;
  average_score: number | null;
}

interface QuestionAnalytics {
  id: number;
  question_text: string;
  question_text_km?: string;
  question_type: string;
  is_required: boolean;
  is_scored: boolean;
  weight: number;
  answers_count: number;
  average_rating: number | null;
  na_count: number;
  rating_counts: Record<string, number>;
  choice_counts: Array<{ id: number; label: string; label_km?: string; count: number }>;
  yes_no_counts: { yes: number; no: number };
  comments: Array<{ evaluator_name: string; evaluator_type: string; comment: string; date: string }>;
}

interface SectionAnalytics {
  id: number;
  title: string;
  title_km?: string;
  weight: number;
  questions: QuestionAnalytics[];
}

interface SubmissionAnswer {
  question_id: number;
  question_text: string;
  rating_value: number | null;
  text_value?: string;
  number_value: number | null;
  bool_value?: boolean;
  date_value?: string;
  option_label?: string;
  comment_text?: string;
  is_not_applicable?: boolean;
}

interface SubmissionItem {
  id: number;
  status: string;
  overall_score: number | null;
  submitted_at: string;
  evaluator_name: string;
  evaluator_email: string;
  evaluator_type: string; // 'EXTERNAL' or 'STAFF'
  relationship_type: string;
  overall_comment?: string;
  strengths?: string;
  improvements?: string;
  answers_count: number;
  answers: SubmissionAnswer[];
}

interface DetailedFormReport {
  form: {
    id: number;
    code: string;
    name: string;
    description?: string;
    version: number;
    total_weight: number;
    status: string;
    type_name: string;
    created_by_id?: number;
    created_by_name?: string;
    is_mine?: boolean;
  };
  summary: {
    total_submissions: number;
    guest_submissions: number;
    user_submissions: number;
    average_score: number | null;
    min_score: number | null;
    max_score: number | null;
  };
  sections: SectionAnalytics[];
  submissions: SubmissionItem[];
}

const GRADE_COLORS: Record<string, string> = {
  A: "#16a34a",
  B: "#2563eb",
  C: "#ca8a04",
  D: "#ea580c",
  E: "#dc2626",
  F: "#dc2626",
};

export default function ReportsAnalyticsPage() {
  return (
    <Suspense fallback={
      <div className="py-20 text-center text-muted-foreground">
        <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
        <p className="text-sm">Loading reporting analytics suite...</p>
      </div>
    }>
      <ReportsContent />
    </Suspense>
  );
}

function ReportsContent() {
  const searchParams = useSearchParams();
  const urlFormId = searchParams.get("form_id");

  const { user } = useAuth();
  const userRoles = user?.roles || [];
  const isAdmin = Boolean(
    user?.is_superuser ||
    user?.is_staff ||
    userRoles.includes("SUPER_ADMIN") ||
    userRoles.includes("HR_ADMIN")
  );

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"FORMS" | "CYCLES" | "GRADES">("FORMS");
  const [reportScope, setReportScope] = useState<"ALL" | "MINE">("ALL");
  const [selectedAuthorId, setSelectedAuthorId] = useState<number | "">("");
  const [creators, setCreators] = useState<FormCreator[]>([]);

  // Summary data
  const [cycles, setCycles] = useState<Array<{ id: number; name: string; code: string }>>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<number | "">("");
  const [progress, setProgress] = useState<ProgressItem[]>([]);
  const [grades, setGrades] = useState<GradeDist[]>([]);
  const [competencies, setCompetencies] = useState<UnitCompAvg[]>([]);
  const [overdue, setOverdue] = useState<OverdueItem[]>([]);
  const [formsSummary, setFormsSummary] = useState<FormSummaryItem[]>([]);
  const [overallStats, setOverallStats] = useState<{
    total_forms: number;
    total_submissions: number;
    guest_submissions: number;
    user_submissions: number;
    average_score: number | null;
  }>({
    total_forms: 0,
    total_submissions: 0,
    guest_submissions: 0,
    user_submissions: 0,
    average_score: null,
  });

  // Selected Form detail state
  const [selectedFormId, setSelectedFormId] = useState<number | "">("");
  const [formReport, setFormReport] = useState<DetailedFormReport | null>(null);
  const [formDetailLoading, setFormDetailLoading] = useState(false);

  // Inspector modal state
  const [inspectSubmission, setInspectSubmission] = useState<SubmissionItem | null>(null);
  const [evaluatorTypeFilter, setEvaluatorTypeFilter] = useState<"ALL" | "EXTERNAL" | "STAFF">("ALL");

  // 1. Initial Load: General Summary
  const loadSummaryData = async (
    cycleId?: number,
    scope: "ALL" | "MINE" = reportScope,
    authorId: number | "" = selectedAuthorId
  ) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (cycleId) params.append("cycle_id", String(cycleId));
      if (isAdmin) {
        if (scope === "MINE") params.append("scope", "mine");
        else if (authorId) params.append("author_id", String(authorId));
        else params.append("scope", "all");
      }
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/proxy/v1/reports/summary/${qs}`);
      if (res.ok) {
        const data = await res.json();
        setCycles(data.cycles || []);
        setProgress(data.progress || []);
        setGrades(data.grade_distribution || []);
        setCompetencies(data.unit_competency_averages || []);
        setOverdue(data.overdue_assignments || []);
        setFormsSummary(data.forms || []);
        setCreators(data.creators || []);
        if (data.overall_stats) {
          setOverallStats(data.overall_stats);
        }

        if (!selectedCycleId && data.cycles?.length) {
          setSelectedCycleId(data.cycles[0].id);
        }

        // Auto-select form if query param present or default to first form
        if (urlFormId) {
          setSelectedFormId(Number(urlFormId));
          loadFormDetailReport(Number(urlFormId));
        } else if (data.forms?.length > 0) {
          const match = data.forms.find((f: FormSummaryItem) => f.id === selectedFormId);
          const nextId = match ? match.id : data.forms[0].id;
          setSelectedFormId(nextId);
          loadFormDetailReport(nextId);
        } else {
          setSelectedFormId("");
          setFormReport(null);
        }
      }
    } catch {
      toast.error("Failed to load reporting analytics");
    } finally {
      setLoading(false);
    }
  };

  // 2. Load Specific Form Report
  const loadFormDetailReport = async (formId: number) => {
    setFormDetailLoading(true);
    try {
      const res = await fetch(`/api/proxy/v1/reports/forms/${formId}/`);
      if (res.ok) {
        const data = await res.json();
        setFormReport(data);
      } else {
        toast.error("Could not fetch detailed form analytics");
      }
    } catch {
      toast.error("Error fetching form report");
    } finally {
      setFormDetailLoading(false);
    }
  };

  useEffect(() => {
    loadSummaryData();

    // Auto-refresh reports and analytics every 15 seconds
    const interval = setInterval(() => {
      loadSummaryData(selectedCycleId ? Number(selectedCycleId) : undefined, reportScope, selectedAuthorId);
      if (selectedFormId) {
        loadFormDetailReport(Number(selectedFormId));
      }
    }, 15000);

    // Refresh immediately when returning to the tab
    const handleFocus = () => {
      loadSummaryData(selectedCycleId ? Number(selectedCycleId) : undefined, reportScope, selectedAuthorId);
      if (selectedFormId) {
        loadFormDetailReport(Number(selectedFormId));
      }
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [isAdmin, selectedCycleId, reportScope, selectedAuthorId, selectedFormId]);

  const handleToggleFormPublish = async (formId: number, currentStatus: string) => {
    const nextStatus = currentStatus === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    try {
      const res = await fetch(`/api/proxy/v1/forms/${formId}/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        toast.success(`Form status updated to ${nextStatus}`);
        loadFormDetailReport(formId);
        loadSummaryData(selectedCycleId ? Number(selectedCycleId) : undefined);
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || err.detail || "Failed to update form status");
      }
    } catch {
      toast.error("Error updating form status");
    }
  };

  const handleFormChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value ? Number(e.target.value) : "";
    setSelectedFormId(val);
    if (val) {
      loadFormDetailReport(val);
    } else {
      setFormReport(null);
    }
  };

  const handleExportSnapshot = async () => {
    try {
      const res = await fetch("/api/proxy/v1/reports/snapshot/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cycle_id: selectedCycleId || 1,
          report_type: "EXECUTIVE_AUDIT",
          snapshot_data: {
            progress,
            grades,
            forms: formsSummary,
            overall_stats: overallStats,
            generated_at: new Date().toISOString()
          }
        })
      });
      if (res.ok) {
        toast.success("Executive snapshot saved to REPORT_SNAPSHOTS in Oracle DB");
      }
    } catch {
      toast.error("Error creating report snapshot");
    }
  };

  const handleExportCSV = () => {
    if (!formReport || !formReport.submissions.length) {
      toast.error("No submissions to export");
      return;
    }
    const headers = ["Evaluation ID", "Status", "Overall Score", "Submitted At", "Evaluator Name", "Evaluator Email", "Evaluator Type", "Relationship", "Overall Comment"];
    const rows = formReport.submissions.map(s => [
      s.id,
      s.status,
      s.overall_score ?? "",
      s.submitted_at ?? "",
      `"${s.evaluator_name.replace(/"/g, '""')}"`,
      s.evaluator_email,
      s.evaluator_type,
      s.relationship_type,
      `"${(s.overall_comment || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `form_report_${formReport.form.code}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Submissions exported to CSV!");
  };

  // Filtered submissions in detailed form report
  const filteredSubmissions = useMemo(() => {
    if (!formReport?.submissions) return [];
    if (evaluatorTypeFilter === "ALL") return formReport.submissions;
    if (evaluatorTypeFilter === "EXTERNAL") {
      return formReport.submissions.filter(s => s.evaluator_type === "EXTERNAL");
    }
    return formReport.submissions.filter(s => s.evaluator_type !== "EXTERNAL");
  }, [formReport, evaluatorTypeFilter]);

  const chartData = grades.length
    ? grades.map((g) => ({
        grade: `Grade ${g.final_grade}`,
        people: g.people,
        color: GRADE_COLORS[g.final_grade] || "#2563eb",
      }))
    : [
        { grade: "Grade A", people: 14, color: "#16a34a" },
        { grade: "Grade B", people: 32, color: "#2563eb" },
        { grade: "Grade C", people: 18, color: "#ca8a04" },
        { grade: "Grade D", people: 4, color: "#ea580c" },
        { grade: "Grade E", people: 2, color: "#dc2626" },
      ];

  const currentProg = progress.find((p) => p.cycle_id === selectedCycleId) || progress[0];

  return (
    <div className="space-y-8 pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Reports & Response Analytics
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Oracle Analytics Engine</span>
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Complete executive dashboards, form responses, guest submissions, rating distributions, and individual response sheets.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
            title="Print or Save as PDF"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>

          <button
            onClick={handleExportSnapshot}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium shadow-sm transition-all"
            title="Snapshot current data to Oracle DB table REPORT_SNAPSHOTS"
          >
            <Download className="w-4 h-4" />
            <span>Save DB Snapshot</span>
          </button>
        </div>
      </div>

      {/* Metric Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Evaluation Forms</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              {overallStats.total_forms || formsSummary.length || 0}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Total Responses</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              {overallStats.total_submissions}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Guest / External</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              {overallStats.guest_submissions} <span className="text-xs font-normal text-slate-400">responses</span>
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Staff & Students</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              {overallStats.user_submissions} <span className="text-xs font-normal text-slate-400">responses</span>
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Average Org Score</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              {overallStats.average_score !== null ? `${overallStats.average_score} pts` : "N/A"}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab("FORMS")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === "FORMS"
              ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Form Submissions & Analytics</span>
        </button>

        <button
          onClick={() => setActiveTab("CYCLES")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === "CYCLES"
              ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Cycle Progress & Assignments</span>
        </button>

        <button
          onClick={() => setActiveTab("GRADES")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === "GRADES"
              ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Grade & Unit Competency Distributions</span>
        </button>
      </div>

      {/* TAB 1: FORM SUBMISSIONS & ANALYTICS */}
      {activeTab === "FORMS" && (
        <div className="space-y-6">
          {/* Admin Scope & Author Control Bar */}
          {isAdmin && (
            <div className="bg-gradient-to-r from-blue-900/10 via-indigo-900/10 to-transparent p-4 rounded-2xl border border-blue-500/20 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Admin Mode</span>
                </span>
                <p className="text-xs text-muted-foreground">
                  Full administrative control and analytics access across all user accounts and authored forms.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setReportScope("ALL");
                    setSelectedAuthorId("");
                    loadSummaryData(selectedCycleId ? Number(selectedCycleId) : undefined, "ALL", "");
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    reportScope === "ALL" && !selectedAuthorId
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-card border border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All System Forms
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReportScope("MINE");
                    setSelectedAuthorId("");
                    loadSummaryData(selectedCycleId ? Number(selectedCycleId) : undefined, "MINE", "");
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    reportScope === "MINE"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-card border border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  My Forms Only
                </button>

                {creators.length > 0 && (
                  <div className="flex items-center gap-1.5 pl-2 border-l border-border">
                    <label className="text-[11px] font-medium text-muted-foreground">Filter Author:</label>
                    <select
                      value={selectedAuthorId}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : "";
                        setSelectedAuthorId(val);
                        if (val) setReportScope("ALL");
                        loadSummaryData(selectedCycleId ? Number(selectedCycleId) : undefined, "ALL", val);
                      }}
                      className="px-2.5 py-1 bg-card border border-border rounded-lg text-xs text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-blue-600"
                    >
                      <option value="">All Authors ({creators.length})</option>
                      {creators.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.username})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Form Filter Selector Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
                Select Evaluation Form:
              </label>
              <select
                value={selectedFormId}
                onChange={handleFormChange}
                className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-blue-600 min-w-[280px]"
              >
                <option value="">Choose an evaluation form...</option>
                {formsSummary.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.code}){f.created_by_name ? ` • by ${f.created_by_name}` : ""} — {f.total_submissions} response{f.total_submissions !== 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            </div>

            {formReport && (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => window.location.href = `/admin/forms`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  title="Open Form Structure in Forms Builder"
                >
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  <span>Inspect in Builder</span>
                </button>

                {(isAdmin || formReport.form.is_mine) && (
                  <button
                    type="button"
                    onClick={() => handleToggleFormPublish(formReport.form.id, formReport.form.status)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      formReport.form.status === "PUBLISHED"
                        ? "bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300"
                        : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                    }`}
                    title={formReport.form.status === "PUBLISHED" ? "Unpublish to draft" : "Publish form to accept responses"}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{formReport.form.status === "PUBLISHED" ? "Unpublish" : "Publish"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => window.open(`/serve/forms/${formReport.form.id}`, "_blank")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                  <span>Open Live Form</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            )}
          </div>

          {/* Form Report Content */}
          {formDetailLoading ? (
            <div className="py-20 text-center text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
              <p className="text-xs">Aggregating form responses and scoring metrics...</p>
            </div>
          ) : !formReport ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-12 text-center text-slate-500 space-y-3">
              <FileSpreadsheet className="w-12 h-12 mx-auto text-blue-500/50" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Select an Evaluation Form Above
              </h3>
              <p className="text-xs max-w-md mx-auto">
                Choose any created evaluation form to inspect its aggregated response analytics, question breakdown, and individual response sheets.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Form Info Banner */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-bold text-blue-600">
                        {formReport.form.code} v{formReport.form.version}
                      </span>
                      <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold ${
                        formReport.form.status === "PUBLISHED"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400"
                      }`}>
                        {formReport.form.status}
                      </span>
                      {formReport.form.created_by_name && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 font-medium text-[11px] flex items-center gap-1">
                          <UserNavIcon className="w-3 h-3 text-blue-500" />
                          <span>Author: {formReport.form.created_by_name}</span>
                        </span>
                      )}
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Type: {formReport.form.type_name}
                      </span>
                    </div>
                    <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                      {formReport.form.name}
                    </h2>
                    {formReport.form.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
                        {formReport.form.description}
                      </p>
                    )}
                  </div>

                  {/* Summary Stats Pill Box */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-950 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-800/70 text-center">
                    <div className="px-3">
                      <p className="text-[10px] uppercase font-bold text-slate-400">Submissions</p>
                      <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                        {formReport.summary.total_submissions}
                      </p>
                    </div>
                    <div className="px-3 border-l border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] uppercase font-bold text-slate-400">Guest Count</p>
                      <p className="text-lg font-extrabold text-purple-600 dark:text-purple-400">
                        {formReport.summary.guest_submissions}
                      </p>
                    </div>
                    <div className="px-3 border-l border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] uppercase font-bold text-slate-400">User Count</p>
                      <p className="text-lg font-extrabold text-blue-600 dark:text-blue-400">
                        {formReport.summary.user_submissions}
                      </p>
                    </div>
                    <div className="px-3 border-l border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] uppercase font-bold text-slate-400">Avg Score</p>
                      <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formReport.summary.average_score !== null ? `${formReport.summary.average_score} pts` : "N/A"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Submissions Log (Table of Responses) */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                      <Users className="w-4 h-4 text-blue-600" />
                      <span>Form Submissions Log ({filteredSubmissions.length})</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Click &ldquo;Inspect&rdquo; to view the complete individual response sheet for any respondent.
                    </p>
                  </div>

                  {/* Filter by Evaluator Type */}
                  <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl text-xs">
                    <button
                      onClick={() => setEvaluatorTypeFilter("ALL")}
                      className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                        evaluatorTypeFilter === "ALL"
                          ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      All ({formReport.submissions.length})
                    </button>
                    <button
                      onClick={() => setEvaluatorTypeFilter("EXTERNAL")}
                      className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                        evaluatorTypeFilter === "EXTERNAL"
                          ? "bg-white dark:bg-slate-900 text-purple-600 shadow-sm"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      Guests ({formReport.summary.guest_submissions})
                    </button>
                    <button
                      onClick={() => setEvaluatorTypeFilter("STAFF")}
                      className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                        evaluatorTypeFilter === "STAFF"
                          ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      Users ({formReport.summary.user_submissions})
                    </button>
                  </div>
                </div>

                {filteredSubmissions.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    No submissions found matching the selected filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-3">Submission ID</th>
                          <th className="py-2.5 px-3">Date & Time</th>
                          <th className="py-2.5 px-3">Evaluator</th>
                          <th className="py-2.5 px-3">Type</th>
                          <th className="py-2.5 px-3">Relationship</th>
                          <th className="py-2.5 px-3">Overall Score</th>
                          <th className="py-2.5 px-3">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                        {filteredSubmissions.map((sub) => {
                          const isGuest = sub.evaluator_type === "EXTERNAL";
                          return (
                            <tr key={sub.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                              <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-white">
                                #{sub.id}
                              </td>
                              <td className="py-3 px-3 text-slate-500">
                                {sub.submitted_at ? new Date(sub.submitted_at).toLocaleString() : "N/A"}
                              </td>
                              <td className="py-3 px-3">
                                <div>
                                  <p className="font-semibold text-slate-900 dark:text-white">{sub.evaluator_name}</p>
                                  <p className="text-[11px] text-slate-400">{sub.evaluator_email}</p>
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                {isGuest ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
                                    GUEST
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                                    USER
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400">
                                {sub.relationship_type}
                              </td>
                              <td className="py-3 px-3">
                                {sub.overall_score !== null ? (
                                  <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                                    {sub.overall_score.toFixed(2)} pts
                                  </span>
                                ) : (
                                  <span className="text-slate-400">N/A</span>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                <button
                                  onClick={() => setInspectSubmission(sub)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-900/40 text-xs font-semibold transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Inspect</span>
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

              {/* Question Breakdown by Section */}
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-blue-600" />
                    <span>Question-by-Question Response Analytics</span>
                  </h3>
                  <span className="text-xs text-slate-400">
                    {formReport.sections.length} Sections • {formReport.sections.reduce((acc, s) => acc + s.questions.length, 0)} Questions
                  </span>
                </div>

                {formReport.sections.map((section, sIdx) => (
                  <div
                    key={section.id}
                    className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
                  >
                    <div className="pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                          Section {sIdx + 1}
                        </span>
                        <h4 className="text-base font-bold text-slate-900 dark:text-white">
                          {section.title} {section.title_km ? `(${section.title_km})` : ""}
                        </h4>
                      </div>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        Weight: {section.weight}%
                      </span>
                    </div>

                    <div className="space-y-4">
                      {section.questions.map((q, qIdx) => (
                        <div
                          key={q.id}
                          className="p-4 rounded-2xl bg-slate-50/60 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800/70 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-0.5 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-blue-600 text-xs">Q{qIdx + 1}</span>
                                <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                  {q.question_type}
                                </span>
                                {q.is_required && (
                                  <span className="text-[10px] font-bold text-red-500">Required</span>
                                )}
                              </div>
                              <p className="font-semibold text-slate-900 dark:text-white text-xs">
                                {q.question_text}
                              </p>
                              {q.question_text_km && (
                                <p className="text-[11px] text-slate-500">{q.question_text_km}</p>
                              )}
                            </div>

                            {/* Average Score Badge if Rating */}
                            {q.question_type === "RATING" && (
                              <div className="text-right shrink-0">
                                <span className="text-xs text-slate-400">Average:</span>
                                <p className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                                  {q.average_rating !== null ? `${q.average_rating} / 5.0` : "No ratings"}
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Distribution breakdown */}
                          {q.question_type === "RATING" && (
                            <div className="pt-2 border-t border-slate-200/50 dark:border-slate-800/50">
                              <div className="flex items-center gap-2 flex-wrap text-xs">
                                <span className="text-slate-400 text-[11px]">Score Distribution:</span>
                                {[1, 2, 3, 4, 5].map((score) => {
                                  const count = q.rating_counts[String(score)] || 0;
                                  return (
                                    <span
                                      key={score}
                                      className={`px-2 py-0.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 ${
                                        count > 0
                                          ? "bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-950/40 dark:border-blue-900 dark:text-blue-300 font-bold"
                                          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400"
                                      }`}
                                    >
                                      <span>{score}★:</span>
                                      <span>{count}</span>
                                    </span>
                                  );
                                })}
                                {q.na_count > 0 && (
                                  <span className="text-slate-400 text-[11px] pl-2">
                                    N/A: {q.na_count}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Choice counts */}
                          {(q.question_type === "SINGLE_CHOICE" || q.question_type === "MULTI_CHOICE") && q.choice_counts?.length > 0 && (
                            <div className="pt-2 border-t border-slate-200/50 dark:border-slate-800/50 flex flex-wrap gap-2 text-xs">
                              {q.choice_counts.map((opt) => (
                                <span
                                  key={opt.id}
                                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                                >
                                  <span>{opt.label}:</span>
                                  <strong className="text-blue-600">{opt.count}</strong>
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Qualitative Comments for this Question */}
                          {q.comments?.length > 0 && (
                            <div className="pt-2 border-t border-slate-200/50 dark:border-slate-800/50 space-y-1.5">
                              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                                <MessageSquare className="w-3 h-3 text-blue-500" />
                                <span>Respondent Comments ({q.comments.length})</span>
                              </p>
                              <div className="space-y-1.5">
                                {q.comments.map((c, cIdx) => (
                                  <div
                                    key={cIdx}
                                    className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-700 dark:text-slate-300 flex items-start justify-between gap-2"
                                  >
                                    <p className="italic">&ldquo;{c.comment}&rdquo;</p>
                                    <span className="text-[10px] text-slate-400 shrink-0">
                                      — {c.evaluator_name} ({c.evaluator_type === "EXTERNAL" ? "Guest" : "User"})
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CYCLES PROGRESS */}
      {activeTab === "CYCLES" && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Active Cycle:
              </label>
              <select
                value={selectedCycleId}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : "";
                  setSelectedCycleId(val);
                  if (val) loadSummaryData(val);
                }}
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white"
              >
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {currentProg && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    {currentProg.cycle_name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Cycle Completion: <strong>{currentProg.completion_pct}%</strong>
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400">Total Assignments:</span>
                  <p className="text-xl font-extrabold text-blue-600">{currentProg.total_assignments}</p>
                </div>
              </div>

              <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full"
                  style={{ width: `${currentProg.completion_pct}%` }}
                  title={`Submitted: ${currentProg.submitted}`}
                />
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 text-center text-xs">
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200/50">
                  <p className="text-emerald-700 dark:text-emerald-300 font-bold text-lg">{currentProg.submitted}</p>
                  <p className="text-slate-500">Submitted</p>
                </div>
                <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-200/50">
                  <p className="text-blue-700 dark:text-blue-300 font-bold text-lg">{currentProg.in_progress}</p>
                  <p className="text-slate-500">In Progress</p>
                </div>
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200/50">
                  <p className="text-amber-700 dark:text-amber-300 font-bold text-lg">{currentProg.pending}</p>
                  <p className="text-slate-500">Pending</p>
                </div>
              </div>
            </div>
          )}

          {/* Overdue Table */}
          {overdue.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <h4 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-red-500" />
                <span>Overdue Assignment Alerts ({overdue.length})</span>
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-3">Evaluator</th>
                      <th className="py-2.5 px-3">Email</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Due Date</th>
                      <th className="py-2.5 px-3">Days Overdue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                    {overdue.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{item.evaluator_name}</td>
                        <td className="py-2.5 px-3 text-slate-500">{item.email}</td>
                        <td className="py-2.5 px-3 font-mono">{item.relationship_type}</td>
                        <td className="py-2.5 px-3">{item.due_date}</td>
                        <td className="py-2.5 px-3 font-bold text-red-600">{item.days_overdue} days</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GRADE DISTRIBUTIONS */}
      {activeTab === "GRADES" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <span>Final Grade Band Distribution (Oracle v_grade_distribution)</span>
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="grade" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="people" radius={[8, 8, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-600" />
              <span>Department Competency Scores (Oracle v_unit_competency_avg)</span>
            </h3>
            {competencies.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                No departmental competency averages calculated for this period.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 px-2">Department</th>
                      <th className="py-2 px-2">Competency</th>
                      <th className="py-2 px-2">Avg Score</th>
                      <th className="py-2 px-2">Evaluated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                    {competencies.map((c, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-2 text-slate-900 dark:text-white font-semibold">{c.org_unit_name}</td>
                        <td className="py-2 px-2">{c.competency_name}</td>
                        <td className="py-2 px-2 font-bold text-emerald-600">{Number(c.avg_score).toFixed(2)}</td>
                        <td className="py-2 px-2 text-slate-500">{c.people} staff</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* INDIVIDUAL SUBMISSION INSPECTOR MODAL */}
      {inspectSubmission && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300 flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Individual Response Sheet #{inspectSubmission.id}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Evaluator: {inspectSubmission.evaluator_name} ({inspectSubmission.evaluator_type === "EXTERNAL" ? "Guest Respondent" : "Staff User"})
                  </p>
                </div>
              </div>

              <button
                onClick={() => setInspectSubmission(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Submission Info Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Status</span>
                <span className="font-bold text-emerald-600">{inspectSubmission.status}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Computed Score</span>
                <span className="font-bold text-blue-600">
                  {inspectSubmission.overall_score !== null ? `${inspectSubmission.overall_score.toFixed(2)} pts` : "N/A"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Relationship</span>
                <span className="font-mono">{inspectSubmission.relationship_type}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Submission Date</span>
                <span>{inspectSubmission.submitted_at ? new Date(inspectSubmission.submitted_at).toLocaleDateString() : "N/A"}</span>
              </div>
            </div>

            {/* Qualitative Feedback */}
            {(inspectSubmission.strengths || inspectSubmission.improvements || inspectSubmission.overall_comment) && (
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Qualitative Summary Feedback
                </h4>

                {inspectSubmission.strengths && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-900/40 text-xs">
                    <span className="font-bold text-emerald-700 dark:text-emerald-300 block mb-0.5">Strengths:</span>
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line">{inspectSubmission.strengths}</p>
                  </div>
                )}

                {inspectSubmission.improvements && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/40 text-xs">
                    <span className="font-bold text-amber-700 dark:text-amber-300 block mb-0.5">Areas for Growth:</span>
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line">{inspectSubmission.improvements}</p>
                  </div>
                )}

                {inspectSubmission.overall_comment && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-300 block mb-0.5">Overall Comments:</span>
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line">{inspectSubmission.overall_comment}</p>
                  </div>
                )}
              </div>
            )}

            {/* Answers Breakdown */}
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center justify-between">
                <span>Submitted Answers ({inspectSubmission.answers?.length || 0})</span>
              </h4>

              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {inspectSubmission.answers?.map((ans, aIdx) => (
                  <div
                    key={aIdx}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Q{aIdx + 1}: {ans.question_text}
                    </p>
                    <div className="flex items-center gap-2 flex-wrap">
                      {ans.is_not_applicable ? (
                        <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-500 text-[11px] font-bold">
                          Marked N/A
                        </span>
                      ) : ans.rating_value !== null ? (
                        <span className="px-2.5 py-0.5 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold text-xs">
                          Rating: {ans.rating_value} ★
                        </span>
                      ) : ans.option_label ? (
                        <span className="px-2.5 py-0.5 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-bold text-xs">
                          Selected: {ans.option_label}
                        </span>
                      ) : ans.bool_value !== undefined && ans.bool_value !== null ? (
                        <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold ${
                          ans.bool_value ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                        }`}>
                          {ans.bool_value ? "Yes" : "No"}
                        </span>
                      ) : ans.number_value !== null ? (
                        <span className="px-2.5 py-0.5 rounded-lg bg-slate-200 text-slate-800 font-bold text-xs">
                          Value: {ans.number_value}
                        </span>
                      ) : ans.date_value ? (
                        <span className="px-2.5 py-0.5 rounded-lg bg-slate-200 text-slate-800 font-mono text-xs">
                          Date: {ans.date_value}
                        </span>
                      ) : ans.text_value ? (
                        <p className="italic text-slate-700 dark:text-slate-300">&ldquo;{ans.text_value}&rdquo;</p>
                      ) : (
                        <span className="text-slate-400 italic">No answer provided</span>
                      )}

                      {ans.comment_text && (
                        <p className="text-[11px] text-slate-500 w-full pt-1 italic">
                          Feedback: &ldquo;{ans.comment_text}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => setInspectSubmission(null)}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition-colors"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
