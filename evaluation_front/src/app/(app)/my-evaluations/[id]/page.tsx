"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLanguage } from "@/app/providers";
import {
  Save,
  Send,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Calendar,
  Sparkles,
  Loader2,
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";

interface RatingLevel {
  level_value: number;
  label: string;
  label_km?: string;
  description?: string;
}

interface QuestionOption {
  id: number;
  label: string;
  label_km?: string;
  score_value: number;
}

interface Question {
  id: number;
  section_id: number;
  question_text: string;
  question_text_km?: string;
  help_text?: string;
  question_type: string;
  is_required: boolean;
  is_scored: boolean;
  weight: number;
  scale?: {
    min_value: number;
    max_value: number;
    step: number;
    levels: RatingLevel[];
  } | null;
  options?: QuestionOption[];
}

interface Section {
  id: number;
  title: string;
  title_km?: string;
  description?: string;
  weight: number;
  sort_order: number;
  questions: Question[];
}

interface AnswerRecord {
  rating_value: number | null;
  option_id: number | null;
  // MULTI_CHOICE: every ticked option (the backend stores one row per option)
  option_ids: number[];
  text_value: string;
  number_value: number | null;
  bool_value: boolean | null;
  date_value: string;
  comment_text: string;
  is_not_applicable: boolean;
}

const EMPTY_ANSWER: AnswerRecord = {
  rating_value: null,
  option_id: null,
  option_ids: [],
  text_value: "",
  number_value: null,
  bool_value: null,
  date_value: "",
  comment_text: "",
  is_not_applicable: false,
};

const DEFAULT_LEVELS: RatingLevel[] = [
  { level_value: 1, label: "Unsatisfactory", label_km: "មិនពេញចិត្ត" },
  { level_value: 2, label: "Needs Improvement", label_km: "ត្រូវការកែលម្អ" },
  { level_value: 3, label: "Meets Expectations", label_km: "ស្របតាមការរំពឹងទុក" },
  { level_value: 4, label: "Exceeds Expectations", label_km: "លើសពីការរំពឹងទុក" },
  { level_value: 5, label: "Outstanding", label_km: "ល្អប្រសើរខ្លាំង" },
];

function isAnswered(questionType: string, a?: AnswerRecord) {
  if (!a) return false;
  if (a.is_not_applicable) return true;
  switch (questionType) {
    case "RATING":
      return a.rating_value !== null;
    case "SINGLE_CHOICE":
      return a.option_id !== null;
    case "MULTI_CHOICE":
      return a.option_ids.length > 0;
    case "YES_NO":
      return a.bool_value !== null;
    case "NUMBER":
      return a.number_value !== null;
    case "DATE":
      return a.date_value !== "";
    default:
      return a.text_value.trim().length > 0;
  }
}

function toPayload(answers: Record<number, AnswerRecord>) {
  return Object.entries(answers).map(([qId, a]) => {
    const given = a.is_not_applicable ? EMPTY_ANSWER : a;
    return {
      question_id: Number(qId),
      rating_value: given.rating_value,
      option_id: given.option_id,
      option_ids: given.option_ids,
      text_value: given.text_value,
      number_value: given.number_value,
      bool_value: given.bool_value,
      date_value: given.date_value || null,
      comment_text: a.comment_text,
      is_not_applicable: a.is_not_applicable,
    };
  });
}

interface EvaluationData {
  id: number;
  assignment_id: number;
  status: string;
  overall_score: number | null;
  overall_comment: string | null;
  strengths: string | null;
  improvements: string | null;
  revision_note: { author: string; text: string } | null;
  started_at: string | null;
  assignment: {
    id: number;
    cycle_name: string;
    cycle_code: string;
    evaluatee_name: string;
    evaluatee_department?: string;
    relationship_type: string;
    due_date: string;
    status: string;
  };
  form: {
    id: number;
    name: string;
    description: string;
    sections: Section[];
  };
  answers: Array<{
    question_id: number;
    rating_value: number | null;
    option_id: number | null;
    text_value: string | null;
    number_value: number | string | null;
    bool_value: boolean | null;
    date_value: string | null;
    comment_text: string | null;
    is_not_applicable: boolean;
  }>;
}

export default function EvaluationRunnerPage() {
  const { t } = useLanguage();
  const { id } = useParams() as { id: string };
  const router = useRouter();
  const queryClient = useQueryClient();

  // Local state for answers & comments
  const [answers, setAnswers] = useState<Record<number, AnswerRecord>>({});
  const [overallComment, setOverallComment] = useState("");
  const [strengths, setStrengths] = useState("");
  const [improvements, setImprovements] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<number | null>(null);
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"SAVED" | "SAVING" | "DIRTY">("SAVED");

  // Fetch Evaluation Data
  const { data: evaluation, isLoading, error } = useQuery<EvaluationData>({
    queryKey: ["evaluation", id],
    queryFn: async () => {
      const res = await fetch(`/api/proxy/v1/evaluations/${id}/`);
      if (!res.ok) {
        throw new Error("Failed to load evaluation runner");
      }
      return res.json();
    },
    // Background refetching would overwrite answers that are still being typed
    refetchInterval: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  // Populate form answers when data loads
  useEffect(() => {
    if (evaluation) {
      const initialAnswers: Record<number, AnswerRecord> = {};
      (evaluation.answers || []).forEach((ans) => {
        // A multiple-choice answer arrives as one row per ticked option: gather them
        const earlier = initialAnswers[ans.question_id];
        if (earlier) {
          if (ans.option_id !== null && !earlier.option_ids.includes(ans.option_id)) {
            earlier.option_ids.push(ans.option_id);
          }
          return;
        }
        initialAnswers[ans.question_id] = {
          rating_value: ans.rating_value !== null ? Number(ans.rating_value) : null,
          option_id: ans.option_id,
          option_ids: ans.option_id !== null ? [ans.option_id] : [],
          text_value: ans.text_value || "",
          number_value: ans.number_value !== null ? Number(ans.number_value) : null,
          bool_value: ans.bool_value,
          date_value: ans.date_value || "",
          comment_text: ans.comment_text || "",
          is_not_applicable: Boolean(ans.is_not_applicable),
        };
      });
      // eslint-disable-next-line react-hooks/set-state-in-effect -- fills the form once the evaluation has loaded
      setAnswers(initialAnswers);
      setOverallComment(evaluation.overall_comment || "");
      setStrengths(evaluation.strengths || "");
      setImprovements(evaluation.improvements || "");

      if (evaluation.form?.sections?.length > 0 && !activeSectionId) {
        setActiveSectionId(evaluation.form.sections[0].id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- changing section must not reset the answers
  }, [evaluation]);

  // Save Draft Mutation
  const saveDraftMutation = useMutation({
    mutationFn: async (payload: {
      answers: ReturnType<typeof toPayload>;
      overall_comment: string;
      strengths: string;
      improvements: string;
    }) => {
      setSaveStatus("SAVING");
      const res = await fetch(`/api/proxy/v1/evaluations/${id}/answers/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || err.error || "Failed to save draft");
      }
      return res.json();
    },
    onSuccess: () => {
      setIsDirty(false);
      setSaveStatus("SAVED");
    },
    onError: (err: Error) => {
      setSaveStatus("DIRTY");
      toast.error(err.message);
    },
  });

  // Save Draft Helper
  const triggerSave = useCallback(() => {
    if (evaluation?.status === "SUBMITTED") return;
    saveDraftMutation.mutate({
      answers: toPayload(answers),
      overall_comment: overallComment,
      strengths: strengths,
      improvements: improvements,
    });
  }, [answers, overallComment, strengths, improvements, evaluation?.status, saveDraftMutation]);

  // 10-Second Autosave Hook
  useEffect(() => {
    if (!isDirty || evaluation?.status === "SUBMITTED") return;

    const interval = setInterval(() => {
      triggerSave();
    }, 10000);

    return () => clearInterval(interval);
  }, [isDirty, triggerSave, evaluation?.status]);

  // Submit Mutation
  const submitMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/proxy/v1/evaluations/${id}/submit/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: toPayload(answers),
          overall_comment: overallComment,
          strengths: strengths,
          improvements: improvements,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || err.error || "Submission failed. Please check all required fields.");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-evaluations"] });
      queryClient.invalidateQueries({ queryKey: ["evaluation", id] });
      toast.success(t("Evaluation submitted successfully!", "ការវាយតម្លៃត្រូវបានដាក់ស្នើដោយជោគជ័យ!"));
      router.push("/my-evaluations");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  // Calculate Progress
  const allSections = evaluation?.form?.sections || [];
  const allQuestions = allSections.flatMap((s) => s.questions || []);
  const requiredQuestions = allQuestions.filter((q) => q.is_required);
  
  const answeredCount = requiredQuestions.filter((q) => isAnswered(q.question_type, answers[q.id])).length;

  const totalRequired = requiredQuestions.length;
  const progressPercent = totalRequired > 0 ? Math.round((answeredCount / totalRequired) * 100) : 100;
  const currentSectionIndex = allSections.findIndex((s) => s.id === activeSectionId) + 1;

  const isReadOnly = evaluation?.status === "SUBMITTED" || evaluation?.status === "LOCKED";

  // Answer handler
  const handleAnswerChange = (qId: number, patch: Partial<AnswerRecord>) => {
    if (isReadOnly) return;
    setAnswers((prev) => {
      const existing = prev[qId] || EMPTY_ANSWER;
      return {
        ...prev,
        [qId]: {
          ...existing,
          ...patch,
        },
      };
    });
    setIsDirty(true);
    setSaveStatus("DIRTY");
  };

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 py-6">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !evaluation) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center space-y-4">
        <AlertCircle className="mx-auto h-12 w-12 text-rose-500" />
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t("Unable to load evaluation", "ទាញការវាយតម្លៃមិនបាន")}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{(error as Error)?.message || "Evaluation not found."}</p>
        <Link href="/my-evaluations" className="inline-flex items-center gap-2 text-sm text-blue-600 font-semibold hover:underline">
          <ArrowLeft className="h-4 w-4" /> {t("Back to My Evaluations", "ត្រឡប់ទៅការវាយតម្លៃ")}
        </Link>
      </div>
    );
  }

  const activeSection = allSections.find((s) => s.id === activeSectionId) || allSections[0];

  return (
    <div className="max-w-4xl mx-auto pb-24 space-y-8">
      {/* Back Link */}
      <div className="flex items-center justify-between">
        <Link
          href="/my-evaluations"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("Back to Evaluations", "ត្រឡប់ក្រោយ")}
        </Link>
        <Badge variant={evaluation?.status === "SUBMITTED" ? "success" : evaluation?.status === "RETURNED" ? "destructive" : "default"}>
          {evaluation?.status === "SUBMITTED" ? "Submitted & Locked" : evaluation?.status === "RETURNED" ? "Revision Requested" : "Draft In Progress"}
        </Badge>
      </div>

      {/* Revision Requested Notice */}
      {evaluation?.status === "RETURNED" && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-900/60 p-4 flex items-start gap-3 shadow-xs">
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <h4 className="font-bold text-rose-900 dark:text-rose-200">{evaluation.revision_note ? `${evaluation.revision_note.author}: ` : ""}{t("please revise this evaluation", "សូមកែសម្រួលការវាយតម្លៃនេះ")}</h4>
            <p className="text-rose-800 dark:text-rose-300 mt-1">
              {evaluation.revision_note?.text ||
                t("Correct your ratings or comments, then submit again.", "សូមកែពិន្ទុ ឬមតិ រួចដាក់ស្នើម្តងទៀត។")}
            </p>
          </div>
        </div>
      )}

      {/* Submitted Notice */}
      {evaluation?.status === "SUBMITTED" && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-900/60 p-4 flex items-start justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3 text-xs">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-emerald-900 dark:text-emerald-200">{t("Submitted", "បានដាក់ស្នើ")}</h4>
              <p className="text-emerald-800 dark:text-emerald-300 mt-0.5">
                {t("Score", "ពិន្ទុ")}: <strong className="font-mono text-sm">{evaluation.overall_score || "N/A"}</strong>. {t("It can no longer be changed.", "មិនអាចកែប្រែបានទៀតទេ។")}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* STICKY HEADER */}
      <div className="sticky top-16 z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-y border-slate-200 dark:border-slate-800 shadow-sm transition-all">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* Evaluatee & Progress Indicator */}
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t("Evaluating:", "វាយតម្លៃលើ៖")} {evaluation.assignment.evaluatee_name}
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                {evaluation.assignment.relationship_type}
              </span>
            </div>
            {/* Progress meter */}
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <div className="w-36 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300 rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span>
                {t("Section", "ផ្នែក")} {currentSectionIndex || 1} of {allSections.length} ({progressPercent}%)
              </span>
            </div>
          </div>

          {/* Action buttons and Autosave Status */}
          <div className="flex items-center gap-3">
            {/* Autosave badge */}
            {!isReadOnly && (
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mr-1">
                {saveStatus === "SAVING" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
                    <span>{t("Saving...", "កំពុងរក្សាទុក...")}</span>
                  </>
                ) : saveStatus === "SAVED" ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    <span>{t("Saved", "បានរក្សាទុក")}</span>
                  </>
                ) : (
                  <>
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                    <span>{t("Unsaved", "មិនទាន់រក្សាទុក")}</span>
                  </>
                )}
              </div>
            )}

            {!isReadOnly && (
              <>
                <button
                  type="button"
                  onClick={triggerSave}
                  disabled={saveDraftMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors shadow-sm"
                >
                  <Save className="h-3.5 w-3.5" />
                  {t("Save Draft", "រក្សាទុកព្រាង")}
                </button>
                <button
                  type="button"
                  onClick={() => setSubmitDialogOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 transition-colors shadow-sm"
                >
                  <Send className="h-3.5 w-3.5" />
                  {t("Submit Evaluation", "ដាក់ស្នើ")}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Evaluatee Header Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold text-lg">
              {evaluation.assignment.evaluatee_name.charAt(0)}
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {evaluation.assignment.evaluatee_name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {evaluation.assignment.evaluatee_department || "Department Member"} {t("• Cycle:", "• វដ្ត៖")} {evaluation.assignment.cycle_name}
              </p>
              <div className="flex items-center gap-3 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> {t("Due:", "កំណត់៖")} {evaluation.assignment.due_date}
                </span>
                <span>•</span>
                <span className="font-semibold text-blue-600 dark:text-blue-400">
                  {t("Role:", "តួនាទី៖")} {evaluation.assignment.relationship_type}
                </span>
              </div>
            </div>
          </div>

          <div className="text-right sm:border-l sm:border-slate-100 sm:dark:border-slate-800 sm:pl-6">
            <span className="text-xs text-slate-400 block font-medium">{t("Form", "ទម្រង់")}</span>
            <span className="text-sm font-bold text-slate-800 dark:text-slate-200 block">
              {evaluation.form.name}
            </span>
          </div>
        </div>
      </div>

      {/* SECTION TABS */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none border-b border-slate-200 dark:border-slate-800">
        {allSections.map((sec, idx) => {
          const isActive = sec.id === (activeSectionId || allSections[0]?.id);
          return (
            <button
              key={sec.id}
              onClick={() => setActiveSectionId(sec.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-semibold transition-all border-b-2 whitespace-nowrap ${
                isActive
                  ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20"
                  : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <span className={`h-5 w-5 rounded-full flex items-center justify-center text-[11px] ${
                isActive ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}>
                {idx + 1}
              </span>
              <span>{sec.title}</span>
            </button>
          );
        })}
      </div>

      {/* ACTIVE SECTION QUESTIONS */}
      {activeSection && (
        <div className="space-y-6">
          {/* Section banner */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {activeSection.title}
                </h3>
                {activeSection.title_km && (
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                    {activeSection.title_km}
                  </p>
                )}
              </div>
              <Badge variant="secondary">{t("Weight:", "ទម្ងន់៖")} {activeSection.weight}%</Badge>
            </div>
            {activeSection.description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                {activeSection.description}
              </p>
            )}
          </div>

          {/* Questions List */}
          <div className="space-y-6">
            {(activeSection.questions || []).map((q, qIndex) => {
              const currentAns = answers[q.id] || EMPTY_ANSWER;
              const levels = q.scale?.levels?.length ? q.scale.levels : DEFAULT_LEVELS;

              const isNa = currentAns.is_not_applicable;

              return (
                <div
                  key={q.id}
                  className={`rounded-2xl border transition-all p-6 bg-white dark:bg-slate-900 shadow-sm ${
                    isNa
                      ? "border-slate-200/60 dark:border-slate-800/60 opacity-75"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {/* Question Header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/80 px-2 py-0.5 rounded-md">
                          {t("Question", "សំណួរ")} {qIndex + 1}
                        </span>
                        {q.is_required && (
                          <span className="text-xs font-semibold text-rose-500">
                            {t("Required *", "ចាំបាច់ *")}
                          </span>
                        )}
                      </div>
                      {/* English Text */}
                      <p className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {q.question_text}
                      </p>
                      {/* Khmer Translation */}
                      {q.question_text_km && (
                        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                          {q.question_text_km}
                        </p>
                      )}
                      {/* Guidance note */}
                      {q.help_text && (
                        <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                          <HelpCircle className="h-3 w-3 shrink-0" />
                          {q.help_text}
                        </p>
                      )}
                    </div>

                    {/* N/A Checkbox */}
                    <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 cursor-pointer select-none shrink-0 mt-1">
                      <input
                        type="checkbox"
                        checked={isNa}
                        disabled={isReadOnly}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          handleAnswerChange(q.id, {
                            is_not_applicable: checked,
                            rating_value: checked ? null : currentAns.rating_value,
                          });
                        }}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800"
                      />
                      <span className="font-medium">{t("N/A", "មិនអនុវត្ត")}</span>
                    </label>
                  </div>

                  {/* Rating Scale Controls */}
                  {q.question_type === "RATING" && (
                    <div className="mt-5">
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {levels.map((level) => {
                          const score = Number(level.level_value);
                          const isSelected = currentAns.rating_value === score;

                          return (
                            <button
                              key={score}
                              type="button"
                              disabled={isReadOnly || isNa}
                              onClick={() => handleAnswerChange(q.id, { rating_value: score })}
                              className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all duration-150 ${
                                isNa
                                  ? "bg-slate-50 border-slate-100 text-slate-300 dark:bg-slate-800/40 dark:border-slate-800 dark:text-slate-600 cursor-not-allowed"
                                  : isSelected
                                  ? "border-blue-600 bg-blue-50/80 text-blue-700 dark:bg-blue-950/60 dark:border-blue-400 dark:text-blue-300 ring-2 ring-blue-600/20 shadow-sm"
                                  : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/60"
                              }`}
                            >
                              <span className={`text-lg font-bold ${isSelected ? "text-blue-600 dark:text-blue-400" : "text-slate-800 dark:text-slate-200"}`}>
                                {score}
                              </span>
                              <span className="text-[11px] font-semibold mt-1 leading-tight">
                                {level.label_km || level.label}
                              </span>
                              <span className="text-[11px] text-slate-400 mt-0.5 leading-tight">
                                {level.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Text Question Input */}
                  {(q.question_type === "TEXT" || q.question_type === "LONG_TEXT") && (
                    <div className="mt-4">
                      <textarea
                        rows={3}
                        disabled={isReadOnly || isNa}
                        value={currentAns.text_value}
                        onChange={(e) => handleAnswerChange(q.id, { text_value: e.target.value })}
                        placeholder={t("Type your response here...", "សូមបញ្ចូលចម្លើយរបស់អ្នកនៅទីនេះ...")}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  )}

                  {/* Choice Question Input: one option (radio) or several (checkboxes) */}
                  {(q.question_type === "SINGLE_CHOICE" || q.question_type === "MULTI_CHOICE") && (
                    <div className="mt-4 space-y-2">
                      {q.question_type === "MULTI_CHOICE" && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {t("Select all that apply", "ជ្រើសរើសទាំងអស់ដែលត្រូវ")}
                        </p>
                      )}
                      {(q.options || []).map((opt) => {
                        const isMulti = q.question_type === "MULTI_CHOICE";
                        const isSelected = isMulti
                          ? currentAns.option_ids.includes(opt.id)
                          : currentAns.option_id === opt.id;
                        return (
                          <label
                            key={opt.id}
                            className={`flex items-center gap-2.5 p-3 rounded-xl border text-sm cursor-pointer ${
                              isSelected
                                ? "border-blue-600 bg-blue-50/80 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                                : "border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                            }`}
                          >
                            <input
                              type={isMulti ? "checkbox" : "radio"}
                              name={`question-${q.id}`}
                              checked={isSelected}
                              disabled={isReadOnly || isNa}
                              onChange={(e) =>
                                handleAnswerChange(
                                  q.id,
                                  isMulti
                                    ? {
                                        option_id: null,
                                        option_ids: e.target.checked
                                          ? [...currentAns.option_ids, opt.id]
                                          : currentAns.option_ids.filter((id) => id !== opt.id),
                                      }
                                    : { option_id: opt.id, option_ids: [] }
                                )
                              }
                            />
                            <span>{opt.label}{opt.label_km ? ` / ${opt.label_km}` : ""}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {/* Yes / No Question Input */}
                  {q.question_type === "YES_NO" && (
                    <div className="mt-4 flex gap-2.5">
                      {[
                        { value: true, label: "Yes / បាទ/ចាស" },
                        { value: false, label: "No / ទេ" },
                      ].map((choice) => (
                        <button
                          key={choice.label}
                          type="button"
                          disabled={isReadOnly || isNa}
                          onClick={() => handleAnswerChange(q.id, { bool_value: choice.value })}
                          className={`px-5 py-2.5 rounded-xl border text-sm font-semibold disabled:opacity-60 ${
                            currentAns.bool_value === choice.value
                              ? "border-blue-600 bg-blue-50/80 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                              : "border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {choice.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Number and Date Question Inputs */}
                  {(q.question_type === "NUMBER" || q.question_type === "DATE") && (
                    <div className="mt-4">
                      <input
                        type={q.question_type === "NUMBER" ? "number" : "date"}
                        step="any"
                        disabled={isReadOnly || isNa}
                        value={q.question_type === "NUMBER" ? currentAns.number_value ?? "" : currentAns.date_value}
                        onChange={(e) =>
                          handleAnswerChange(
                            q.id,
                            q.question_type === "NUMBER"
                              ? { number_value: e.target.value === "" ? null : Number(e.target.value) }
                              : { date_value: e.target.value }
                          )
                        }
                        className="w-full sm:w-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  )}

                  {/* Optional Question Comments */}
                  {!isNa && (
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={currentAns.comment_text}
                        onChange={(e) => handleAnswerChange(q.id, { comment_text: e.target.value })}
                        placeholder={t("Add specific observations or remarks (optional)...", "បន្ថែមមតិ (ស្រេចចិត្ត)...")}
                        className="w-full text-xs bg-transparent border-0 border-b border-slate-200 dark:border-slate-800 px-1 py-1 text-slate-700 dark:text-slate-300 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* OVERALL QUALITATIVE NARRATIVES */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Sparkles className="h-5 w-5 text-amber-500" />
          {t("Overall Qualitative Assessment", "ការវាយតម្លៃរួម")}
        </h3>

        {/* Strengths */}
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
            <span>{t("Key Strengths & Notable Achievements", "ចំណុចខ្លាំងសំខាន់ៗ")}</span>
          </label>
          <textarea
            rows={3}
            disabled={isReadOnly}
            value={strengths}
            onChange={(e) => {
              setStrengths(e.target.value);
              setIsDirty(true);
              setSaveStatus("DIRTY");
            }}
            placeholder={t("Highlight major strengths, accomplishments, and impactful contributions...", "ចំណុចខ្លាំង និងសមិទ្ធផល...")}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Areas for Improvement */}
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {t("Areas for Growth & Improvement", "ផ្នែកដែលត្រូវកែលម្អ")}
          </label>
          <textarea
            rows={3}
            disabled={isReadOnly}
            value={improvements}
            onChange={(e) => {
              setImprovements(e.target.value);
              setIsDirty(true);
              setSaveStatus("DIRTY");
            }}
            placeholder={t("Suggest constructive steps, coaching opportunities, or competencies to develop...", "អ្វីដែលគួរកែលម្អ ឬបណ្តុះបណ្តាល...")}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* General Summary Comments */}
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {t("Overall Summary Comments", "មតិយោបល់សង្ខេប")}
          </label>
          <textarea
            rows={3}
            disabled={isReadOnly}
            value={overallComment}
            onChange={(e) => {
              setOverallComment(e.target.value);
              setIsDirty(true);
              setSaveStatus("DIRTY");
            }}
            placeholder={t("Final summary commentary for this review cycle...", "មតិសង្ខេប...")}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* FOOTER ACTIONS */}
      {!isReadOnly && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t("Ready to submit evaluation?", "រួចរាល់ដើម្បីដាក់ស្នើ?")}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {answeredCount} of {totalRequired} {t("required questions answered (", "សំណួរចាំបាច់បានឆ្លើយ (")}{progressPercent}%).
            </p>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={triggerSave}
              disabled={saveDraftMutation.isPending}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-sm"
            >
              <Save className="h-4 w-4" />
              {t("Save Draft", "រក្សាទុកព្រាង")}
            </button>
            <button
              type="button"
              onClick={() => setSubmitDialogOpen(true)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white transition-colors shadow-sm"
            >
              <Send className="h-4 w-4" />
              {t("Submit Evaluation", "ដាក់ស្នើ")}
            </button>
          </div>
        </div>
      )}

      {/* SUBMISSION CONFIRMATION DIALOG */}
      <Dialog open={submitDialogOpen} onOpenChange={setSubmitDialogOpen}>
        <DialogHeader>
          <DialogTitle>{t("Submit Evaluation", "ដាក់ស្នើការវាយតម្លៃ")}</DialogTitle>
          <DialogDescription>
            {t("Are you sure you want to submit this evaluation for", "តើអ្នកចង់ដាក់ស្នើការវាយតម្លៃសម្រាប់")} {evaluation.assignment.evaluatee_name}{t("? You cannot change it afterwards.", "មែនទេ? ក្រោយដាក់ស្នើ មិនអាចកែបានទេ។")}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">{t("Required Questions Answered:", "សំណួរចាំបាច់បានឆ្លើយ៖")}</span>
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {answeredCount} / {totalRequired}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">{t("Completion Status:", "វឌ្ឍនភាព៖")}</span>
            <span className={`font-bold ${progressPercent === 100 ? "text-emerald-600" : "text-amber-500"}`}>
              {progressPercent}{t("% Complete", "% រួចរាល់")}
            </span>
          </div>
          {progressPercent < 100 && (
            <p className="text-rose-500 font-medium pt-2 border-t border-slate-200 dark:border-slate-700">
              {t("Every required question needs an answer before you can submit.", "ត្រូវឆ្លើយសំណួរចាំបាច់ទាំងអស់ មុននឹងដាក់ស្នើ។")}
            </p>
          )}
        </div>

        <DialogFooter>
          <button
            type="button"
            onClick={() => setSubmitDialogOpen(false)}
            className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            {t("Cancel", "បោះបង់")}
          </button>
          <button
            type="button"
            disabled={submitMutation.isPending}
            onClick={() => {
              setSubmitDialogOpen(false);
              submitMutation.mutate();
            }}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500"
          >
            {submitMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("Submitting...", "កំពុងដាក់ស្នើ...")}
              </>
            ) : (
              "Confirm & Submit"
            )}
          </button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
