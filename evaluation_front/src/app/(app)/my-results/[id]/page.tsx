"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Printer,
  ShieldAlert,
  AlertCircle,
  FileQuestion,
  UserCheck,
  TrendingUp,
  User,
  Info,
  Loader2,
  MessageSquare,
  BarChart3,
} from "lucide-react";
import Link from "next/link";
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import { useLanguage } from "@/app/providers";
import { DiscussionPanel } from "@/components/results/discussion-panel";

interface RadarItem {
  subject: string;
  subject_km?: string;
  category: string;
  score: number;
  fullMark: number;
}

interface CompetencyScoreItem {
  id: number;
  competency_id: number;
  competency_code: string;
  competency_name: string;
  competency_name_km?: string;
  category: string;
  relationship_type: string;
  avg_score: number;
  response_count: number;
}

interface AnswerAnalysisItem {
  question_id: number;
  question_text: string;
  question_text_km?: string | null;
  question_type: string;
  section_title: string;
  competency_name?: string | null;
  response_count: number;
  na_count: number;
  avg_score: number | null;
  distribution: Array<{ label: string; count: number }>;
  text_responses: string[];
}

interface ResultDetail {
  id: number;
  cycle_id: number;
  cycle_name: string;
  cycle_code: string;
  evaluatee_id: number;
  evaluatee_name: string;
  evaluatee_email: string;
  evaluatee_department?: string;
  self_score: number | null;
  manager_score: number | null;
  peer_score: number | null;
  subordinate_score: number | null;
  student_score: number | null;
  calculated_score: number | null;
  calibrated_score: number | null;
  final_score: number | null;
  final_grade: string | null;
  rank_in_unit: number | null;
  response_count: number;
  status: string;
  summary_comment: string | null;
  published_at: string | null;
  acknowledged_at: string | null;
  rating_band: {
    grade_code: string;
    label: string;
    min_score: number;
    max_score: number;
    color_hex: string;
  };
  radar_data: RadarItem[];
  answer_analysis?: AnswerAnalysisItem[];
  competency_scores: CompetencyScoreItem[];
  is_anonymous: boolean;
  is_masked: boolean;
  hidden_groups: string[];
  mask_reason: string | null;
  can_acknowledge: boolean;
  can_appeal: boolean;
  has_appealed: boolean;
  appeal: { status: string; reason: string; resolution: string | null } | null;
  awaiting_discussion: boolean;
}

export default function ResultDetailPage() {
  const { id } = useParams() as { id: string };
  const queryClient = useQueryClient();
  const { t } = useLanguage();

  const [ackDialogOpen, setAckDialogOpen] = useState(false);
  const [ackComment, setAckComment] = useState("");
  const [appealDialogOpen, setAppealDialogOpen] = useState(false);
  const [appealReason, setAppealReason] = useState("");

  const { data: result, isLoading, error } = useQuery<ResultDetail>({
    queryKey: ["result-detail", id],
    queryFn: async () => {
      const res = await fetch(`/api/proxy/results/${id}/`);
      if (!res.ok) {
        throw new Error("Failed to load evaluation result");
      }
      return res.json();
    },
  });

  // Acknowledge Mutation
  const ackMutation = useMutation({
    mutationFn: async (comment: string) => {
      const res = await fetch(`/api/proxy/results/${id}/acknowledge/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || err.error || "Failed to acknowledge result");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["result-detail", id] });
      queryClient.invalidateQueries({ queryKey: ["my-results"] });
      toast.success(t("Result acknowledged successfully!", "បានទទួលស្គាល់លទ្ធផលដោយជោគជ័យ!"));
      setAckDialogOpen(false);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  // Appeal Mutation
  const appealMutation = useMutation({
    mutationFn: async (reason: string) => {
      const res = await fetch(`/api/proxy/results/${id}/appeal/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || err.error || "Failed to submit appeal");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["result-detail", id] });
      queryClient.invalidateQueries({ queryKey: ["my-results"] });
      toast.success(t("Appeal submitted and placed under review!", "ពាក្យបណ្តឹងតវ៉ាត្រូវបានដាក់ស្នើ!"));
      setAppealDialogOpen(false);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const handlePrint = () => {
    window.print();
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6 py-6">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 md:col-span-2 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center space-y-4">
        <AlertCircle className="mx-auto h-12 w-12 text-rose-500" />
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t("Unable to load result", "ទាញលទ្ធផលមិនបាន")}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{(error as Error)?.message || "Result not found."}</p>
        <Link href="/my-results" className="inline-flex items-center gap-2 text-sm text-blue-600 font-semibold hover:underline">
          <ArrowLeft className="h-4 w-4" /> {t("Back to My Results", "ត្រឡប់ទៅលទ្ធផល")}
        </Link>
      </div>
    );
  }

  const band = result.rating_band;
  const gradeColor = band?.color_hex || "#16a34a";
  const finalScoreNum = result.final_score !== null ? Number(result.final_score).toFixed(2) : "N/A";
  const isAck = result.acknowledged_at !== null;

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-20 print:p-0 print:space-y-4">
      {/* Top Navigation & Action Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <Link
          href="/my-results"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("Back to Results", "ត្រឡប់ក្រោយ")}
        </Link>

        <div className="flex items-center gap-3">
          {/* Print / Download PDF */}
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm"
          >
            <Printer className="h-3.5 w-3.5" />
            {t("Download PDF / Print", "ទាញយក PDF / បោះពុម្ព")}
          </button>

          {/* Appeal Button */}
          {result.can_appeal && !result.has_appealed && (
            <button
              type="button"
              onClick={() => setAppealDialogOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 transition-colors shadow-sm"
            >
              <FileQuestion className="h-3.5 w-3.5" />
              {t("Appeal Result", "ប្តឹងតវ៉ា")}
            </button>
          )}

          {/* Acknowledge Button */}
          {result.can_acknowledge && (
            <button
              type="button"
              onClick={() => setAckDialogOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-sm"
            >
              <UserCheck className="h-3.5 w-3.5" />
              {t("Acknowledge Result", "ទទួលស្គាល់លទ្ធផល")}
            </button>
          )}

          {isAck && (
            <Badge variant="success" className="px-3 py-1 text-xs">
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              {t("Acknowledged on", "បានទទួលស្គាល់ថ្ងៃ")} {new Date(result.acknowledged_at!).toLocaleDateString()}
            </Badge>
          )}

          {result.has_appealed && (
            <Badge variant="warning" className="px-3 py-1 text-xs">
              <Info className="h-3.5 w-3.5 mr-1" />
              {result.status === "DISPUTED" ? t("Appeal Under Review", "កំពុងពិនិត្យការតវ៉ា") : t("Appeal Resolved", "ការតវ៉ាបានដោះស្រាយ")}
            </Badge>
          )}
        </div>
      </div>

      {/* HERO SCORE BANNER */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm relative overflow-hidden">
        {/* Subtle accent glow */}
        <div
          className="absolute -right-16 -top-16 w-64 h-64 rounded-full blur-3xl opacity-20 pointer-events-none"
          style={{ backgroundColor: gradeColor }}
        />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400">
                {result.cycle_code}
              </span>
              <StatusBadge status={result.status} />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              {result.cycle_name}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <User className="h-4 w-4 text-slate-400" />
              <span className="font-semibold text-slate-800 dark:text-slate-200">{result.evaluatee_name}</span>
              {result.evaluatee_department && <span>({result.evaluatee_department})</span>}
              <span>•</span>
              <Calendar className="h-4 w-4 text-slate-400" />
              <span>{t("Published:", "បានប្រកាស៖")} {result.published_at ? new Date(result.published_at).toLocaleDateString() : "Pending"}</span>
            </p>
          </div>

          {/* Primary Score & Grade Card */}
          <div className="flex items-center gap-6 p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 shrink-0">
            <div>
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                {t("Final Score", "ពិន្ទុចុងក្រោយ")}
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-4xl font-black text-slate-900 dark:text-slate-100">
                  {finalScoreNum}
                </span>
                <span className="text-sm font-semibold text-slate-400">/ 5.00</span>
              </div>
              {result.rank_in_unit && (
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block mt-1">
                  {t("Rank in Unit: #", "ចំណាត់ថ្នាក់ក្នុងនាយកដ្ឋាន៖ #")}{result.rank_in_unit}
                </span>
              )}
            </div>

            <div className="text-center pl-6 border-l border-slate-200 dark:border-slate-700">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                {t("Grade", "និទ្ទេស")}
              </span>
              <span
                className="inline-flex items-center justify-center h-14 w-14 rounded-2xl text-white font-black text-2xl shadow-md"
                style={{ backgroundColor: gradeColor }}
              >
                {band?.grade_code || result.final_grade || "N/A"}
              </span>
              <span className="text-xs font-bold block mt-1.5 text-slate-700 dark:text-slate-300">
                {band?.label}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ANONYMITY THRESHOLD WARNING BANNER */}
      {result.is_masked && (
        <div className="rounded-2xl p-5 bg-amber-50 border border-amber-200 dark:bg-amber-950/40 dark:border-amber-900 flex items-start gap-3.5 text-amber-900 dark:text-amber-200">
          <ShieldAlert className="h-6 w-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-sm">
              {t("Anonymity Protection Active", "ការការពារអនាមិកភាព")}
            </h4>
            <p className="text-xs mt-1 leading-relaxed opacity-90">
              {result.mask_reason || t(
                "Not enough data to display peer/manager breakdown (requires at least 3 responses). Individual evaluator scores are masked to protect participant confidentiality.",
                "ទិន្នន័យមិនទាន់គ្រប់គ្រាន់ដើម្បីបង្ហាញការវិភាគមិត្តរួមការងារ/អ្នកគ្រប់គ្រង (ទាមទារយ៉ាងតិច ៣ ចម្លើយ)។ ពិន្ទុបុគ្គលត្រូវបានលាក់ដើម្បីការពារការសម្ងាត់។"
              )}
            </p>
          </div>
        </div>
      )}

      {result.appeal && (
        <div className="p-4 rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-sm text-amber-900 dark:text-amber-200 space-y-1">
          <h4 className="font-bold">
            {result.appeal.status === "UPHELD"
              ? t("Appeal accepted", "ការប្តឹងតវ៉ាត្រូវបានយល់ព្រម")
              : result.appeal.status === "REJECTED"
                ? t("Appeal not accepted", "ការប្តឹងតវ៉ាត្រូវបានបដិសេធ")
                : t("Appeal waiting for HR", "ការប្តឹងតវ៉ាកំពុងរង់ចាំ HR")}
          </h4>
          <p className="text-xs">{t("Your reason", "មូលហេតុ")}: {result.appeal.reason}</p>
          {result.appeal.resolution && (
            <p className="text-xs">{t("HR's answer", "ចម្លើយ HR")}: {result.appeal.resolution}</p>
          )}
        </div>
      )}

      <DiscussionPanel resultId={result.id} awaiting={result.awaiting_discussion} />

      {/* SCORE BREAKDOWN & RADAR GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Radar Chart (Recharts) */}
        <div className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              {t("Competency Radar Analysis", "ក្រាហ្វិកវិភាគសមត្ថភាព")}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t(
                "Visualizes performance benchmarks across key organizational competencies.",
                "បង្ហាញស្តង់ដារការអនុវត្តការងារតាមជំនាញ និងសមត្ថភាពគន្លឹះក្នុងអង្គភាព។"
              )}
            </p>
          </div>

          <div className="w-full h-80 my-4 flex items-center justify-center">
            {result.radar_data && result.radar_data.length >= 3 ? (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={result.radar_data}>
                  <PolarGrid stroke="#94a3b8" strokeDasharray="3 3" opacity={0.3} />
                  <PolarAngleAxis
                    dataKey="subject"
                    tick={{ fill: "#64748b", fontSize: 12, fontWeight: 600 }}
                  />
                  <PolarRadiusAxis
                    angle={30}
                    domain={[0, 5]}
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                  />
                  <Radar
                    name="Competency Score"
                    dataKey="score"
                    stroke={gradeColor}
                    fill={gradeColor}
                    fillOpacity={0.4}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload as RadarItem;
                        return (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-3 shadow-lg text-xs backdrop-blur-sm">
                            <p className="font-bold text-slate-900 dark:text-slate-100">
                              {data.subject}
                            </p>
                            {data.subject_km && (
                              <p className="text-slate-500 font-medium">
                                {data.subject_km}
                              </p>
                            )}
                            <p className="mt-1 font-semibold text-blue-600 dark:text-blue-400">
                              {t("Score:", "ពិន្ទុ៖")} {data.score.toFixed(2)} / 5.00
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            ) : (result.radar_data && result.radar_data.length > 0) || (result.answer_analysis && result.answer_analysis.some((a) => a.avg_score !== null)) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={
                    !result.radar_data?.length && result.answer_analysis
                      ? result.answer_analysis
                          .filter((a) => a.avg_score !== null)
                          .map((a, idx) => ({
                            subject: a.competency_name || `Q${idx + 1}`,
                            question: a.question_text,
                            score: a.avg_score || 0,
                          }))
                      : (result.radar_data || []).map((r) => ({
                          subject: r.subject,
                          question: r.subject_km,
                          score: r.score,
                        }))
                  }
                  margin={{ top: 10, right: 20, left: 0, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="subject" tick={{ fill: "#64748b", fontSize: 12, fontWeight: 600 }} />
                  <YAxis domain={[0, 5]} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0].payload as { subject: string; question?: string; score: number };
                        return (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-3 shadow-lg text-xs max-w-xs">
                            <p className="font-bold text-slate-900 dark:text-slate-100">{d.subject}</p>
                            {d.question && <p className="text-slate-500 mt-0.5 line-clamp-2">{d.question}</p>}
                            <p className="mt-1 font-semibold text-blue-600 dark:text-blue-400">
                              {t("Avg Score:", "ពិន្ទុមធ្យម៖")} {Number(d.score).toFixed(2)} / 5.00
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="score" fill={gradeColor} radius={[8, 8, 0, 0]} maxBarSize={56} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center text-slate-400 text-sm">
                {t("No competency scores recorded for this evaluation.", "មិនមានពិន្ទុតាមសមត្ថភាព។")}
              </div>
            )}
          </div>

          {/* Competency tags */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
            {(result.radar_data || []).map((c) => (
              <div key={c.subject} className="flex justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                <span className="font-medium text-slate-600 dark:text-slate-400 truncate max-w-[100px]">
                  {c.subject}
                </span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {c.score.toFixed(1)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Score Breakdown Cards */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t("Evaluator Breakdown", "ប្រភពពិន្ទុ")}
            </h3>

            <div className="space-y-3">
              {/* Self */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100 block">
                    {t("Self Assessment", "វាយតម្លៃខ្លួនឯង")}
                  </span>
                  <span className="text-xs text-slate-400">ការវាយតម្លៃខ្លួនឯង</span>
                </div>
                <span className="text-base font-extrabold text-slate-800 dark:text-slate-200">
                  {result.self_score !== null ? Number(result.self_score).toFixed(2) : "—"}
                </span>
              </div>

              {/* Manager */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100 block">
                    {t("Manager Review", "អ្នកគ្រប់គ្រង")}
                  </span>
                  <span className="text-xs text-slate-400">អ្នកគ្រប់គ្រងផ្ទាល់</span>
                </div>
                <span className="text-base font-extrabold text-slate-800 dark:text-slate-200">
                  {result.manager_score !== null ? Number(result.manager_score).toFixed(2) : "—"}
                </span>
              </div>

              {/* Peer */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100 block">
                    {t("Peers", "មិត្តរួមការងារ")}
                  </span>
                  <span className="text-xs text-slate-400">មិត្តរួមការងារ</span>
                </div>
                <span className="text-base font-extrabold text-slate-800 dark:text-slate-200">
                  {result.hidden_groups.includes("PEER") ? (
                    <span className="text-xs font-semibold text-slate-500">{t("Hidden: too few answers", "លាក់៖ ចម្លើយតិចពេក")}</span>
                  ) : result.peer_score !== null ? (
                    Number(result.peer_score).toFixed(2)
                  ) : (
                    "—"
                  )}
                </span>
              </div>

              {/* Subordinate */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100 block">
                    {t("Subordinates", "បុគ្គលិកក្រោមឱវាទ")}
                  </span>
                  <span className="text-xs text-slate-400">បុគ្គលិកក្រោមឱវាទ</span>
                </div>
                <span className="text-base font-extrabold text-slate-800 dark:text-slate-200">
                  {result.hidden_groups.includes("SUBORDINATE") ? (
                    <span className="text-xs font-semibold text-slate-500">{t("Hidden: too few answers", "លាក់៖ ចម្លើយតិចពេក")}</span>
                  ) : result.subordinate_score !== null ? (
                    Number(result.subordinate_score).toFixed(2)
                  ) : (
                    "—"
                  )}
                </span>
              </div>
            </div>

            {/* Calibration comparison */}
            {result.calibrated_score && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs flex justify-between text-slate-600 dark:text-slate-400">
                <span>{t("Calculated:", "ពិន្ទុគណនា៖")} {result.calculated_score}</span>
                <span className="font-bold text-blue-600 dark:text-blue-400">
                  {t("Calibrated:", "ពិន្ទុកែតម្រូវ៖")} {result.calibrated_score}
                </span>
              </div>
            )}
          </div>

          {/* Qualitative Summary Comment */}
          {result.summary_comment && (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t("Summary Observations & Notes", "កំណត់សម្គាល់")}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                {result.summary_comment}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* QUESTION & ANSWER ANALYSIS */}
      {result.answer_analysis && result.answer_analysis.length > 0 && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                {t("Answer Analysis by Question", "ការវិភាគចម្លើយតាមសំណួរ")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t(
                  "Aggregated scores, rating distributions, and written feedback from submitted evaluations.",
                  "ពិន្ទុមធ្យម ការចែកចាយចម្លើយ និងមតិយោបល់ពីការវាយតម្លៃដែលបានដាក់ស្នើ។"
                )}
              </p>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
              {result.answer_analysis.length} {t("Questions", "សំណួរ")}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {result.answer_analysis.map((qa, idx) => {
              const pct = qa.avg_score !== null ? Math.min(100, Math.round((qa.avg_score / 5) * 100)) : 0;
              return (
                <div
                  key={qa.question_id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                          Q{idx + 1}
                        </span>
                        {qa.section_title && (
                          <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                            {qa.section_title}
                          </span>
                        )}
                        {qa.competency_name && (
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                            {qa.competency_name}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {qa.question_text}
                      </p>
                    </div>

                    {qa.avg_score !== null && (
                      <div className="text-right shrink-0">
                        <span className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                          {qa.avg_score.toFixed(2)}
                        </span>
                        <span className="text-xs text-slate-400"> / 5</span>
                      </div>
                    )}
                  </div>

                  {qa.avg_score !== null && (
                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: gradeColor }}
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {qa.response_count} {t("responses", "ចម្លើយ")}
                      {qa.na_count > 0 ? ` (${qa.na_count} N/A)` : ""}
                    </span>

                    {qa.distribution.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {qa.distribution.map((d) => (
                          <span
                            key={d.label}
                            className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 tabular-nums"
                          >
                            {d.label}: <strong>{d.count}</strong>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {qa.text_responses.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        <MessageSquare className="w-3 h-3" />
                        {t("Written Responses", "មតិយោបល់ជាអក្សរ")}
                      </p>
                      {qa.text_responses.map((txt, tIdx) => (
                        <p
                          key={tIdx}
                          className="text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 px-3 py-2 rounded-xl border border-slate-200/70 dark:border-slate-800"
                        >
                          &ldquo;{txt}&rdquo;
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ACKNOWLEDGE MODAL DIALOG */}
      <Dialog open={ackDialogOpen} onOpenChange={setAckDialogOpen}>
        <DialogHeader>
          <DialogTitle>{t("Acknowledge Evaluation Result", "ទទួលស្គាល់លទ្ធផល")}</DialogTitle>
          <DialogDescription>
            {t(
              "By acknowledging this evaluation, you confirm that you have reviewed your finalized scores and competencies. You may include an optional closing comment.",
              "តាមរយៈការទទួលស្គាល់ការវាយតម្លៃនេះ អ្នកបញ្ជាក់ថាអ្នកបានពិនិត្យមើលពិន្ទុចុងក្រោយ និងសមត្ថភាពរួចរាល់ហើយ។"
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 my-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t("Optional Acknowledgment Comment:", "មតិ (ស្រេចចិត្ត)៖")}
          </label>
          <textarea
            rows={3}
            value={ackComment}
            onChange={(e) => setAckComment(e.target.value)}
            placeholder={t("Type any comments or agreed development goals...", "សរសេរមតិរបស់អ្នក...")}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <DialogFooter>
          <button
            type="button"
            onClick={() => setAckDialogOpen(false)}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            {t("Cancel", "បោះបង់")}
          </button>
          <button
            type="button"
            disabled={ackMutation.isPending}
            onClick={() => ackMutation.mutate(ackComment)}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700"
          >
            {ackMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />}
            {t("Confirm Acknowledgment", "បញ្ជាក់ការទទួលស្គាល់")}
          </button>
        </DialogFooter>
      </Dialog>

      {/* APPEAL MODAL DIALOG */}
      <Dialog open={appealDialogOpen} onOpenChange={setAppealDialogOpen}>
        <DialogHeader>
          <DialogTitle>{t("File Evaluation Appeal", "ប្តឹងតវ៉ាលទ្ធផលការវាយតម្លៃ")}</DialogTitle>
          <DialogDescription>
            {t(
              "If you believe your evaluation contains objective errors or procedural irregularities, please provide a comprehensive explanation below. Appeals are reviewed by HR Administration.",
              "ប្រសិនបើអ្នកយល់ឃើញថាការវាយតម្លៃមានកំហុសឆ្គង ឬភាពមិនប្រក្រតី សូមផ្តល់ការពន្យល់លម្អិតខាងក្រោម។ ពាក្យបណ្តឹងនឹងត្រូវពិនិត្យដោយរដ្ឋបាលធនធានមនុស្ស។"
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 my-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t("Mandatory Appeal Reason (at least 10 characters): *", "ហេតុផលតវ៉ា (យ៉ាងតិច 10 តួអក្សរ)៖ *")}
          </label>
          <textarea
            rows={4}
            value={appealReason}
            onChange={(e) => setAppealReason(e.target.value)}
            placeholder={t("Explain specifically why you are appealing this evaluation...", "ពន្យល់ហេតុផលឲ្យច្បាស់...")}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <span className="text-[11px] text-slate-400">
            {t("Characters entered:", "ចំនួនតួអក្សរ៖")} {appealReason.length} {t("(minimum 10 required)", "(យ៉ាងតិច 10)")}
          </span>
        </div>

        <DialogFooter>
          <button
            type="button"
            onClick={() => setAppealDialogOpen(false)}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            {t("Cancel", "បោះបង់")}
          </button>
          <button
            type="button"
            disabled={appealReason.trim().length < 10 || appealMutation.isPending}
            onClick={() => appealMutation.mutate(appealReason)}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {appealMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileQuestion className="h-3.5 w-3.5" />}
            {t("Submit Official Appeal", "ដាក់ពាក្យតវ៉ា")}
          </button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
