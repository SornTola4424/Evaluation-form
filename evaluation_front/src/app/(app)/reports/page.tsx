"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BarChart3,
  Clock,
  Award,
  Download,
  CheckCircle2,
  Loader2,
  FileSpreadsheet,
  Users,
  ExternalLink,
  Eye,
  MessageSquare,
  Printer,
  X,
  FileText,
  User as UserNavIcon,
} from "lucide-react";
import { useAuth, useLanguage } from "@/app/providers";
import { relationshipLabel, statusLabel } from "@/lib/labels";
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
  const { t } = useLanguage();
  return (
    <Suspense fallback={
      <div className="py-20 text-center text-muted-foreground">
        <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
        <p className="text-sm">{t("Loading reports...", "កំពុងទាញរបាយការណ៍...")}</p>
      </div>
    }>
      <ReportsContent />
    </Suspense>
  );
}

function ReportsContent() {
  const { t } = useLanguage();
  const router = useRouter();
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
      toast.error(t("Failed to load reporting analytics", "ទាញរបាយការណ៍មិនបាន"));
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
        toast.error(t("Could not fetch detailed form analytics", "ទាញរបាយការណ៍ទម្រង់មិនបាន"));
      }
    } catch {
      toast.error(t("Error fetching form report", "ទាញរបាយការណ៍ទម្រង់មិនបាន"));
    } finally {
      setFormDetailLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the request returns
    loadSummaryData(selectedCycleId ? Number(selectedCycleId) : undefined, reportScope, selectedAuthorId);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the loaders are remade on every render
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
        toast.success(t(`Form ${nextStatus === "PUBLISHED" ? "published" : "unpublished"}`, `${nextStatus === "PUBLISHED" ? "បានផ្សាយទម្រង់" : "បានឈប់ផ្សាយទម្រង់"}`));
        loadFormDetailReport(formId);
        loadSummaryData(selectedCycleId ? Number(selectedCycleId) : undefined);
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || err.detail || "Failed to update form status");
      }
    } catch {
      toast.error(t("Error updating form status", "ប្តូរស្ថានភាពទម្រង់មិនបាន"));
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

  const handleExportCSV = () => {
    if (!formReport || !formReport.submissions.length) {
      toast.error(t("No submissions to export", "គ្មានចម្លើយសម្រាប់ទាញយក"));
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
    toast.success(t("Submissions exported to CSV!", "បានទាញយកជា CSV"));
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

  const chartData = grades.map((g) => ({
    grade: `${t("Grade", "និទ្ទេស")} ${g.final_grade}`,
    people: g.people,
    color: GRADE_COLORS[g.final_grade] || "#2563eb",
  }));

  const currentProg = progress.find((p) => p.cycle_id === selectedCycleId);

  return (
    <div className="space-y-8 pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t("Reports", "របាយការណ៍")}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t("Answers to each form, progress of each review, and grades.", "ចម្លើយតាមទម្រង់ វឌ្ឍនភាពវាយតម្លៃ និងនិទ្ទេស។")}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
            title={t("Print or Save as PDF", "បោះពុម្ព ឬរក្សាទុកជា PDF")}
          >
            <Printer className="w-4 h-4" />
            <span>{t("Print", "បោះពុម្ព")}</span>
          </button>

        </div>
      </div>

      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          [t("Forms", "ទម្រង់"), overallStats.total_forms || formsSummary.length || 0],
          [t("Answers", "ចម្លើយ"), overallStats.total_submissions],
          [t("From survey guests", "ពីភ្ញៀវស្ទង់មតិ"), overallStats.guest_submissions],
          [t("Average score", "ពិន្ទុមធ្យម"), overallStats.average_score ?? "–"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="text-2xl font-bold tabular-nums mt-1">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="flex gap-1 border-b border-border overflow-x-auto">
        {([
          ["FORMS", t("Answers by form", "ចម្លើយតាមទម្រង់")],
          ["CYCLES", t("Review progress", "វឌ្ឍនភាពវាយតម្លៃ")],
          ["GRADES", t("Grades & competencies", "និទ្ទេស និងសមត្ថភាព")],
        ] as const).filter(([key]) => isAdmin || key === "FORMS").map(([key, label]) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`px-3 sm:px-4 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${
              activeTab === key
                ? "border-blue-600 text-blue-600 dark:text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: FORM SUBMISSIONS & ANALYTICS */}
      {activeTab === "FORMS" && (
        <div className="space-y-6">
          {/* Admin Scope & Author Control Bar */}
          {isAdmin && (
            <div>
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
                  {t("All forms", "ទម្រង់ទាំងអស់")}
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
                  {t("My forms", "ទម្រង់របស់ខ្ញុំ")}
                </button>

                {creators.length > 0 && (
                  <div className="flex items-center gap-1.5 pl-2 border-l border-border">
                    <label className="text-[11px] font-medium text-muted-foreground">{t("Made by:", "បង្កើតដោយ៖")}</label>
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
                      <option value="">{t("Everyone (", "ទាំងអស់គ្នា (")}{creators.length})</option>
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
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 w-full sm:w-auto min-w-0">
              <label htmlFor="report-form" className="text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
                {t("Form", "ទម្រង់")}
              </label>
              <select
                id="report-form"
                value={selectedFormId}
                onChange={handleFormChange}
                className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-blue-600 w-full sm:w-80"
              >
                <option value="">{t("Choose an evaluation form...", "ជ្រើសទម្រង់...")}</option>
                {formsSummary.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.total_submissions} {t("answers", "ចម្លើយ")})
                  </option>
                ))}
              </select>
            </div>

            {formReport && (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => router.push("/admin/forms")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  
                >
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  <span>{t("Edit form", "កែទម្រង់")}</span>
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
                    <span>{formReport.form.status === "PUBLISHED" ? t("Unpublish", "ឈប់ផ្សាយ") : t("Publish", "ផ្សាយ")}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => window.open(`/serve/forms/${formReport.form.id}`, "_blank")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                  <span>{t("Open form", "បើកទម្រង់")}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t("Export CSV", "ទាញយក CSV")}</span>
                </button>
              </div>
            )}
          </div>

          {/* Form Report Content */}
          {formDetailLoading ? (
            <div className="py-20 text-center text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
              <p className="text-xs">{t("Loading answers...", "កំពុងទាញចម្លើយ...")}</p>
            </div>
          ) : !formReport ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-12 text-center text-slate-500 space-y-3">
              <FileSpreadsheet className="w-12 h-12 mx-auto text-blue-500/50" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t("Choose a form above", "ជ្រើសទម្រង់ខាងលើ")}
              </h3>
              <p className="text-xs max-w-md mx-auto">
                {t("You will see a summary of each question and every answer sheet.", "អ្នកនឹងឃើញសង្ខេបតាមសំណួរ និងសន្លឹកចម្លើយនីមួយៗ។")}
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
                        {statusLabel(formReport.form.status, t)}
                      </span>
                      {formReport.form.created_by_name && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 font-medium text-[11px] flex items-center gap-1">
                          <UserNavIcon className="w-3 h-3 text-blue-500" />
                          <span>{t("Made by:", "បង្កើតដោយ៖")} {formReport.form.created_by_name}</span>
                        </span>
                      )}
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {t("Type:", "ប្រភេទ៖")} {formReport.form.type_name}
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
                      <p className="text-[11px] uppercase font-bold text-slate-400">{t("Answers", "ចម្លើយ")}</p>
                      <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                        {formReport.summary.total_submissions}
                      </p>
                    </div>
                    <div className="px-3 border-l border-slate-200 dark:border-slate-800">
                      <p className="text-[11px] uppercase font-bold text-slate-400">{t("Guests", "ភ្ញៀវ")}</p>
                      <p className="text-lg font-extrabold text-purple-600 dark:text-purple-400">
                        {formReport.summary.guest_submissions}
                      </p>
                    </div>
                    <div className="px-3 border-l border-slate-200 dark:border-slate-800">
                      <p className="text-[11px] uppercase font-bold text-slate-400">{t("Users", "អ្នកប្រើ")}</p>
                      <p className="text-lg font-extrabold text-blue-600 dark:text-blue-400">
                        {formReport.summary.user_submissions}
                      </p>
                    </div>
                    <div className="px-3 border-l border-slate-200 dark:border-slate-800">
                      <p className="text-[11px] uppercase font-bold text-slate-400">{t("Avg Score", "ពិន្ទុមធ្យម")}</p>
                      <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formReport.summary.average_score !== null ? formReport.summary.average_score : "N/A"}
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
                      <span>{t("Answer sheets (", "សន្លឹកចម្លើយ (")}{filteredSubmissions.length})</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      {t("Press View to see a full answer sheet.", "ចុច មើល ដើម្បីឃើញសន្លឹកចម្លើយពេញ។")}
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
                      {t("All (", "ទាំងអស់ (")}{formReport.submissions.length})
                    </button>
                    <button
                      onClick={() => setEvaluatorTypeFilter("EXTERNAL")}
                      className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                        evaluatorTypeFilter === "EXTERNAL"
                          ? "bg-white dark:bg-slate-900 text-purple-600 shadow-sm"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {t("Guests (", "ភ្ញៀវ (")}{formReport.summary.guest_submissions})
                    </button>
                    <button
                      onClick={() => setEvaluatorTypeFilter("STAFF")}
                      className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                        evaluatorTypeFilter === "STAFF"
                          ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {t("Users (", "អ្នកប្រើ (")}{formReport.summary.user_submissions})
                    </button>
                  </div>
                </div>

                {filteredSubmissions.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    {t("No submissions found matching the selected filter.", "គ្មានចម្លើយត្រូវនឹងតម្រងនេះ។")}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-3">{t("No.", "លេខ")}</th>
                          <th className="py-2.5 px-3">{t("Date & Time", "កាលបរិច្ឆេទ")}</th>
                          <th className="py-2.5 px-3">{t("Evaluator", "អ្នកវាយតម្លៃ")}</th>
                          <th className="py-2.5 px-3">{t("Type", "ប្រភេទ")}</th>
                          <th className="py-2.5 px-3">{t("Relationship", "ទំនាក់ទំនង")}</th>
                          <th className="py-2.5 px-3">{t("Overall Score", "ពិន្ទុសរុប")}</th>
                          <th className="py-2.5 px-3">{t("Actions", "សកម្មភាព")}</th>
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
                                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
                                    {t("Guest", "ភ្ញៀវ")}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                                    {t("User", "អ្នកប្រើ")}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400">
                                {relationshipLabel(sub.relationship_type, t)}
                              </td>
                              <td className="py-3 px-3">
                                {sub.overall_score !== null ? (
                                  <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                                    {sub.overall_score.toFixed(2)} {t("pts", "ពិន្ទុ")}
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
                                  <span>{t("View", "មើល")}</span>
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
                    <span>{t("Answers to each question", "ចម្លើយតាមសំណួរ")}</span>
                  </h3>
                  <span className="text-xs text-slate-400">
                    {formReport.sections.length} {t("Sections •", "ផ្នែក •")} {formReport.sections.reduce((acc, s) => acc + s.questions.length, 0)} {t("Questions", "សំណួរ")}
                  </span>
                </div>

                {formReport.sections.map((section, sIdx) => (
                  <div
                    key={section.id}
                    className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
                  >
                    <div className="pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                          {t("Section", "ផ្នែក")} {sIdx + 1}
                        </span>
                        <h4 className="text-base font-bold text-slate-900 dark:text-white">
                          {section.title} {section.title_km ? `(${section.title_km})` : ""}
                        </h4>
                      </div>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {t("Weight:", "ទម្ងន់៖")} {section.weight}%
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
                                <span className="text-[11px] uppercase font-semibold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                  {q.question_type}
                                </span>
                                {q.is_required && (
                                  <span className="text-[11px] font-bold text-red-500">{t("Required", "ចាំបាច់")}</span>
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
                                <span className="text-xs text-slate-400">{t("Average:", "មធ្យម៖")}</span>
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
                                <span className="text-slate-400 text-[11px]">{t("Score Distribution:", "របាយពិន្ទុ៖")}</span>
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
                                <span>{t("Respondent Comments (", "មតិ (")}{q.comments.length})</span>
                              </p>
                              <div className="space-y-1.5">
                                {q.comments.map((c, cIdx) => (
                                  <div
                                    key={cIdx}
                                    className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-700 dark:text-slate-300 flex items-start justify-between gap-2"
                                  >
                                    <p className="italic">&ldquo;{c.comment}&rdquo;</p>
                                    <span className="text-[11px] text-slate-400 shrink-0">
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

      {activeTab !== "FORMS" && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {t("Review cycle", "វគ្គវាយតម្លៃ")}
              </label>
              <select
                value={selectedCycleId}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : "";
                  setSelectedCycleId(val);
                }}
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white"
              >
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
      )}

      {/* TAB 2: CYCLES PROGRESS */}
      {activeTab === "CYCLES" && (
        <div className="space-y-6">
          {currentProg && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    {currentProg.cycle_name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t("Completed:", "បានបញ្ចប់៖")} <strong>{currentProg.completion_pct}%</strong>
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400">{t("Evaluations:", "ការវាយតម្លៃ៖")}</span>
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
                  <p className="text-slate-500">{t("Submitted", "បានដាក់ស្នើ")}</p>
                </div>
                <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-200/50">
                  <p className="text-blue-700 dark:text-blue-300 font-bold text-lg">{currentProg.in_progress}</p>
                  <p className="text-slate-500">{t("In Progress", "កំពុងបំពេញ")}</p>
                </div>
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200/50">
                  <p className="text-amber-700 dark:text-amber-300 font-bold text-lg">{currentProg.pending}</p>
                  <p className="text-slate-500">{t("Not started", "មិនទាន់ចាប់ផ្តើម")}</p>
                </div>
              </div>
            </div>
          )}

          {/* Overdue Table */}
          {overdue.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <h4 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-red-500" />
                <span>{t("Late evaluations (", "ការវាយតម្លៃហួសកំណត់ (")}{overdue.length})</span>
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-3">{t("Evaluator", "អ្នកវាយតម្លៃ")}</th>
                      <th className="py-2.5 px-3">{t("Email", "អ៊ីមែល")}</th>
                      <th className="py-2.5 px-3">{t("Role", "តួនាទី")}</th>
                      <th className="py-2.5 px-3">{t("Due Date", "ថ្ងៃកំណត់")}</th>
                      <th className="py-2.5 px-3">{t("Days late", "ចំនួនថ្ងៃហួស")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                    {overdue.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{item.evaluator_name}</td>
                        <td className="py-2.5 px-3 text-slate-500">{item.email}</td>
                        <td className="py-2.5 px-3 font-mono">{relationshipLabel(item.relationship_type, t)}</td>
                        <td className="py-2.5 px-3">{item.due_date}</td>
                        <td className="py-2.5 px-3 font-bold text-red-600">{item.days_overdue} {t("days", "ថ្ងៃ")}</td>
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
              <span>{t("Grades", "និទ្ទេស")}</span>
            </h3>
            {chartData.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                {t("No grades yet for this cycle.", "មិនទាន់មាននិទ្ទេសសម្រាប់វគ្គនេះ។")}
              </div>
            ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="grade" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="people" radius={[8, 8, 0, 0]} maxBarSize={56} isAnimationActive={false}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-600" />
              <span>{t("Competency scores by department", "ពិន្ទុសមត្ថភាពតាមនាយកដ្ឋាន")}</span>
            </h3>
            {competencies.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                {t("No scores yet for this cycle.", "មិនទាន់មានពិន្ទុសម្រាប់វគ្គនេះ។")}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 px-2">{t("Department", "នាយកដ្ឋាន")}</th>
                      <th className="py-2 px-2">{t("Competency", "សមត្ថភាព")}</th>
                      <th className="py-2 px-2">{t("Avg Score", "ពិន្ទុមធ្យម")}</th>
                      <th className="py-2 px-2">{t("People", "ចំនួនមនុស្ស")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                    {competencies.map((c, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-2 text-slate-900 dark:text-white font-semibold">{c.org_unit_name}</td>
                        <td className="py-2 px-2">{c.competency_name}</td>
                        <td className="py-2 px-2 font-bold text-emerald-600">{Number(c.avg_score).toFixed(2)}</td>
                        <td className="py-2 px-2 text-slate-500">{c.people} {t("staff", "នាក់")}</td>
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
                    {t("Answer sheet #", "សន្លឹកចម្លើយ #")}{inspectSubmission.id}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t("Evaluator:", "អ្នកវាយតម្លៃ៖")} {inspectSubmission.evaluator_name} ({inspectSubmission.evaluator_type === "EXTERNAL" ? "Guest Respondent" : "Staff User"})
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
                <span className="text-slate-400 block text-[11px] uppercase font-bold">{t("Status", "ស្ថានភាព")}</span>
                <span className="font-bold text-emerald-600">{statusLabel(inspectSubmission.status, t)}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px] uppercase font-bold">{t("Score", "ពិន្ទុ")}</span>
                <span className="font-bold text-blue-600">
                  {inspectSubmission.overall_score !== null ? `${inspectSubmission.overall_score.toFixed(2)} pts` : "N/A"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px] uppercase font-bold">{t("Relationship", "ទំនាក់ទំនង")}</span>
                <span className="font-mono">{relationshipLabel(inspectSubmission.relationship_type, t)}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px] uppercase font-bold">{t("Submission Date", "ថ្ងៃដាក់ស្នើ")}</span>
                <span>{inspectSubmission.submitted_at ? new Date(inspectSubmission.submitted_at).toLocaleDateString() : "N/A"}</span>
              </div>
            </div>

            {/* Qualitative Feedback */}
            {(inspectSubmission.strengths || inspectSubmission.improvements || inspectSubmission.overall_comment) && (
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  {t("Comments", "មតិ")}
                </h4>

                {inspectSubmission.strengths && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-900/40 text-xs">
                    <span className="font-bold text-emerald-700 dark:text-emerald-300 block mb-0.5">{t("Strengths:", "ចំណុចខ្លាំង៖")}</span>
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line">{inspectSubmission.strengths}</p>
                  </div>
                )}

                {inspectSubmission.improvements && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/40 text-xs">
                    <span className="font-bold text-amber-700 dark:text-amber-300 block mb-0.5">{t("Areas for Growth:", "ចំណុចត្រូវកែលម្អ៖")}</span>
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line">{inspectSubmission.improvements}</p>
                  </div>
                )}

                {inspectSubmission.overall_comment && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-300 block mb-0.5">{t("Overall Comments:", "មតិរួម៖")}</span>
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line">{inspectSubmission.overall_comment}</p>
                  </div>
                )}
              </div>
            )}

            {/* Answers Breakdown */}
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center justify-between">
                <span>{t("Answers (", "ចម្លើយ (")}{inspectSubmission.answers?.length || 0})</span>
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
                          {t("Marked N/A", "មិនពាក់ព័ន្ធ")}
                        </span>
                      ) : ans.rating_value !== null ? (
                        <span className="px-2.5 py-0.5 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold text-xs">
                          {t("Rating:", "ពិន្ទុ៖")} {ans.rating_value} ★
                        </span>
                      ) : ans.option_label ? (
                        <span className="px-2.5 py-0.5 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-bold text-xs">
                          {t("Selected:", "បានជ្រើស៖")} {ans.option_label}
                        </span>
                      ) : ans.bool_value !== undefined && ans.bool_value !== null ? (
                        <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold ${
                          ans.bool_value ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                        }`}>
                          {ans.bool_value ? "Yes" : "No"}
                        </span>
                      ) : ans.number_value !== null ? (
                        <span className="px-2.5 py-0.5 rounded-lg bg-slate-200 text-slate-800 font-bold text-xs">
                          {t("Value:", "តម្លៃ៖")} {ans.number_value}
                        </span>
                      ) : ans.date_value ? (
                        <span className="px-2.5 py-0.5 rounded-lg bg-slate-200 text-slate-800 font-mono text-xs">
                          {t("Date:", "កាលបរិច្ឆេទ៖")} {ans.date_value}
                        </span>
                      ) : ans.text_value ? (
                        <p className="italic text-slate-700 dark:text-slate-300">&ldquo;{ans.text_value}&rdquo;</p>
                      ) : (
                        <span className="text-slate-400 italic">{t("No answer provided", "គ្មានចម្លើយ")}</span>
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
                {t("Close", "បិទ")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
