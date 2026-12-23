"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import {
  Globe,
  Sun,
  Moon,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Send,
  User,
  ShieldCheck,
  ChevronRight,
  Info,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

interface ScaleLevel {
  id: number;
  level_value: number;
  label: string;
  label_km?: string;
  description?: string;
}

interface QuestionOption {
  id: number;
  label: string;
  label_km?: string;
  score_value?: number;
}

interface Question {
  id: number;
  section_id: number;
  question_text: string;
  question_text_km?: string;
  help_text?: string;
  question_type: string;
  scale?: {
    id: number;
    name: string;
    min_value: number;
    max_value: number;
    step: number;
    levels: ScaleLevel[];
  };
  options?: QuestionOption[];
  weight: number | string;
  is_required: boolean;
  is_scored: boolean;
  requires_comment_below?: number;
}

interface Section {
  id: number;
  title: string;
  title_km?: string;
  description?: string;
  weight: number | string;
  sort_order: number;
  questions: Question[];
}

interface FormDetail {
  id: number;
  code: string;
  name: string;
  description?: string;
  type_name?: string;
  status: string;
  sections: Section[];
  respondent_info?: {
    is_authenticated: boolean;
    id?: number;
    username?: string;
    name?: string;
    email?: string;
    role?: string;
  };
}

interface AnswerState {
  rating_value?: number | null;
  option_id?: number | null;
  // MULTI_CHOICE: every ticked option
  option_ids?: number[];
  text_value?: string;
  number_value?: number | null;
  bool_value?: boolean | null;
  date_value?: string;
  comment_text?: string;
  is_not_applicable?: boolean;
}

export default function PublicServeFormPage() {
  const params = useParams();
  const router = useRouter();
  const formId = params.id as string;

  const [form, setForm] = useState<FormDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Language & Theme
  const [locale, setLocale] = useState<"en" | "km">("en");
  const t = (en: string, km: string) => (locale === "km" ? km : en);
  const [isDark, setIsDark] = useState(false);

  // Guest inputs
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");

  // Overall qualitative fields
  const [overallComment, setOverallComment] = useState("");
  const [strengths, setStrengths] = useState("");
  const [improvements, setImprovements] = useState("");

  // Answers keyed by question_id
  const [answers, setAnswers] = useState<Record<number, AnswerState>>({});

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [submittedData, setSubmittedData] = useState<{
    evaluation_id: number;
    overall_score?: number | null;
    evaluator_name?: string;
  } | null>(null);

  // Dark mode init
  useEffect(() => {
    if (typeof window !== "undefined") {
      const isDarkMode = document.documentElement.classList.contains("dark");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the theme only exists in the browser
      setIsDark(isDarkMode);
    }
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  // Fetch form data
  useEffect(() => {
    if (!formId) return;
    const fetchForm = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/proxy/v1/public/forms/${formId}/`);
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || err.error || "Failed to load evaluation form");
        }
        const data = await res.json();
        setForm(data);
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : "Error loading form";
        setError(errorMsg);
      } finally {
        setLoading(false);
      }
    };
    fetchForm();
  }, [formId]);

  // All questions flattened for progress calculation
  const allQuestions = useMemo(() => {
    if (!form?.sections) return [];
    return form.sections.flatMap((s) => s.questions || []);
  }, [form]);

  // Count required questions answered
  const requiredQuestions = useMemo(() => {
    return allQuestions.filter((q) => q.is_required);
  }, [allQuestions]);

  const answeredRequiredCount = useMemo(() => {
    let count = 0;
    for (const q of requiredQuestions) {
      const a = answers[q.id];
      if (!a) continue;
      if (a.is_not_applicable) {
        count++;
        continue;
      }
      if (
        (a.rating_value !== undefined && a.rating_value !== null) ||
        (a.option_id !== undefined && a.option_id !== null) ||
        (a.option_ids !== undefined && a.option_ids.length > 0) ||
        (a.text_value && a.text_value.trim().length > 0) ||
        (a.number_value !== undefined && a.number_value !== null) ||
        (a.bool_value !== undefined && a.bool_value !== null) ||
        (a.date_value && a.date_value.length > 0)
      ) {
        count++;
      }
    }
    return count;
  }, [requiredQuestions, answers]);

  const progressPercent = useMemo(() => {
    if (requiredQuestions.length === 0) return 100;
    return Math.round((answeredRequiredCount / requiredQuestions.length) * 100);
  }, [requiredQuestions, answeredRequiredCount]);

  // Handle answer change
  const handleAnswerChange = (questionId: number, partial: Partial<AnswerState>) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || {}),
        ...partial,
      },
    }));
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Check required questions
    const unanswered = requiredQuestions.filter((q) => {
      const a = answers[q.id];
      if (!a) return true;
      if (a.is_not_applicable) return false;
      const hasValue =
        (a.rating_value !== undefined && a.rating_value !== null) ||
        (a.option_id !== undefined && a.option_id !== null) ||
        (a.option_ids !== undefined && a.option_ids.length > 0) ||
        (a.text_value && a.text_value.trim().length > 0) ||
        (a.number_value !== undefined && a.number_value !== null) ||
        (a.bool_value !== undefined && a.bool_value !== null) ||
        (a.date_value && a.date_value.length > 0);
      return !hasValue;
    });

    if (unanswered.length > 0) {
      toast.error(
        locale === "km"
          ? `សូមឆ្លើយសំណួរដែលចាំបាច់ចំនួន ${unanswered.length} ទៀត`
          : `Please answer all required questions (${unanswered.length} remaining)`
      );
      return;
    }

    // Check forced comments
    for (const q of allQuestions) {
      if (q.requires_comment_below && q.question_type === "RATING") {
        const a = answers[q.id];
        if (
          a?.rating_value !== undefined &&
          a.rating_value !== null &&
          !a.is_not_applicable &&
          a.rating_value < q.requires_comment_below
        ) {
          if (!a.comment_text || a.comment_text.trim().length === 0) {
            toast.error(
              locale === "km"
                ? `ពិន្ទុទាបតម្រូវឱ្យមានការពន្យល់សម្រាប់សំណួរ៖ "${q.question_text_km || q.question_text}"`
                : `Score below threshold requires an explanatory comment for: "${q.question_text}"`
            );
            return;
          }
        }
      }
    }

    setSubmitting(true);
    try {
      const formattedAnswers = Object.entries(answers).map(([qId, val]) => ({
        question_id: Number(qId),
        rating_value: val.is_not_applicable ? null : val.rating_value,
        option_id: val.is_not_applicable ? null : val.option_id,
        option_ids: val.is_not_applicable ? [] : val.option_ids || [],
        text_value: val.is_not_applicable ? null : val.text_value,
        number_value: val.is_not_applicable ? null : val.number_value,
        bool_value: val.is_not_applicable ? null : val.bool_value,
        date_value: val.is_not_applicable ? null : val.date_value || null,
        comment_text: val.comment_text || null,
        is_not_applicable: Boolean(val.is_not_applicable),
      }));

      const payload = {
        guest_name: guestName.trim() || null,
        guest_email: guestEmail.trim() || null,
        overall_comment: overallComment.trim() || null,
        strengths: strengths.trim() || null,
        improvements: improvements.trim() || null,
        answers: formattedAnswers,
      };

      const res = await fetch(`/api/proxy/v1/public/forms/${formId}/submit/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.detail || "Failed to submit evaluation");
      }

      toast.success(
        locale === "km"
          ? "ការវាយតម្លៃត្រូវបានបញ្ជូនដោយជោគជ័យ!"
          : "Evaluation submitted successfully!"
      );

      setSubmittedData({
        evaluation_id: data.evaluation_id,
        overall_score: data.overall_score,
        evaluator_name: data.evaluator_name,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "Error submitting form";
      toast.error(errorMsg);
    } finally {
      setSubmitting(false);
    }
  };

  // Reset to submit another
  const handleReset = () => {
    setAnswers({});
    setOverallComment("");
    setStrengths("");
    setImprovements("");
    setSubmittedData(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Loading State
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4 text-center max-w-sm">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/20 animate-pulse">
            <LogoMark className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t("Loading Evaluation Form...", "កំពុងបើកទម្រង់...")}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t("One moment, please", "សូមរង់ចាំបន្តិច")}
            </p>
          </div>
          <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
        </div>
      </div>
    );
  }

  // Error State
  if (error || !form) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-8 border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {t("Form Not Available", "ទម្រង់នេះមិនអាចប្រើបាន")}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {error || "This evaluation form is either unavailable or has not been published."}
          </p>
          <div className="pt-2">
            <button
              onClick={() => router.push("/login")}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm transition-all shadow-sm"
            >
              {t("Go to System Login", "ទៅទំព័រចូលគណនី")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isAuth = Boolean(form.respondent_info?.is_authenticated);

  // Success State
  if (submittedData) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-8 sm:p-10 border border-slate-200 dark:border-slate-800 shadow-2xl text-center space-y-6 animate-in fade-in zoom-in-95 duration-200">
          <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-md shadow-emerald-500/10">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t("Response recorded", "បានទទួលចម្លើយ")}</span>
            </span>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {locale === "km" ? "ការវាយតម្លៃបានជោគជ័យ!" : "Evaluation Submitted!"}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {locale === "km"
                ? "សូមអរគុណសម្រាប់ការផ្តល់មតិកែលម្អ។ ចម្លើយរបស់អ្នកត្រូវបានកត់ត្រាយ៉ាងមានសុវត្ថិភាពនៅក្នុងប្រព័ន្ធ។"
                : "Thank you for completing this evaluation form. Your responses have been processed through the scoring engine."}
            </p>
          </div>

          {/* Submission Receipt Details */}
          <div className="bg-slate-50 dark:bg-slate-950/60 rounded-2xl p-4 border border-slate-200 dark:border-slate-800/80 text-left space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-800/60">
              <span className="text-slate-500">{t("Form:", "ទម្រង់៖")}</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{form.name}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-800/60">
              <span className="text-slate-500">{t("Evaluation ID:", "លេខចម្លើយ៖")}</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                #{submittedData.evaluation_id}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-800/60">
              <span className="text-slate-500">{t("Evaluator:", "អ្នកវាយតម្លៃ៖")}</span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {submittedData.evaluator_name || (isAuth ? form.respondent_info?.name : "Guest Respondent")}
              </span>
            </div>
            {submittedData.overall_score !== null && submittedData.overall_score !== undefined && (
              <div className="flex justify-between py-1">
                <span className="text-slate-500">{t("Score:", "ពិន្ទុ៖")}</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {submittedData.overall_score.toFixed(2)} {t("pts", "ពិន្ទុ")}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={handleReset}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium text-xs transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{locale === "km" ? "ឆ្លើយម្តងទៀត" : "Submit Another Response"}</span>
            </button>
            <Link
              href="/dashboard"
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-md shadow-blue-500/20 transition-all"
            >
              <span>{locale === "km" ? "ទៅផ្ទាំងគ្រប់គ្រង" : "Go to Dashboard"}</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors pb-24">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/20 shrink-0">
            <LogoMark className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-white">
                {t("Evaluation System", "ប្រព័ន្ធវាយតម្លៃ")}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs sm:max-w-md">
              {form.name}
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Language Toggle */}
          <button
            type="button"
            onClick={() => setLocale(locale === "en" ? "km" : "en")}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Switch Language (English / ភាសាខ្មែរ)"
          >
            <Globe className="w-3.5 h-3.5 text-blue-600" />
            <span>{locale === "en" ? "English" : "ភាសាខ្មែរ"}</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title={isDark ? "Light Mode" : "Dark Mode"}
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Auth State Pill */}
          {isAuth ? (
            <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800 text-xs">
              <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold text-xs">
                {form.respondent_info?.name?.slice(0, 2).toUpperCase() || "US"}
              </div>
              <div className="text-left">
                <p className="font-semibold leading-tight text-slate-900 dark:text-white">
                  {form.respondent_info?.name}
                </p>
                <p className="text-[11px] text-slate-400">{t("Signed in", "បានចូលគណនី")}</p>
              </div>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>{t("Guest", "ភ្ញៀវ")}</span>
            </div>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 space-y-8">
        {/* Hero Card */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-bl from-blue-500/10 via-transparent to-transparent rounded-bl-full pointer-events-none" />

          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 dark:border-blue-900/60">
              {form.type_name || "Evaluation Form"}
            </span>
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-900/60 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{t("Open survey", "ការស្ទង់មតិ")}</span>
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {t("Code:", "កូដ៖")} {form.code}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {form.name}
          </h1>

          {form.description && (
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {form.description}
            </p>
          )}

          {/* Respondent Identification Banner */}
          <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80">
            {isAuth ? (
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-900/40 text-xs">
                <User className="w-4 h-4 text-blue-600 shrink-0" />
                <div className="text-slate-700 dark:text-slate-300">
                  {locale === "km" ? (
                    <span>
                      អ្នកកំពុងបំពេញការវាយតម្លៃជា៖ <strong>{form.respondent_info?.name}</strong> ({form.respondent_info?.email})។ ចម្លើយនឹងត្រូវភ្ជាប់ជាមួយគណនីរបស់អ្នក។
                    </span>
                  ) : (
                    <span>
                      {t("Submitting as:", "ដាក់ស្នើក្នុងនាម៖")} <strong>{form.respondent_info?.name}</strong> ({form.respondent_info?.email}{t("). Your answers are saved under your account.", ")។ ចម្លើយនឹងរក្សាទុកក្រោមគណនីរបស់អ្នក។")}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                  <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                  <span>
                    {locale === "km"
                      ? "អ្នកកំពុងបំពេញជាភ្ញៀវ (Guest)។ អ្នកអាចបំពេញដោយអនាមិក ឬបញ្ចូលឈ្មោះ និងអ៊ីមែលរបស់អ្នក (ស្រេចចិត្ត)។"
                      : "You are completing this form as a Guest. You can submit anonymously or enter your name and email below (optional)."}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {locale === "km" ? "ឈ្មោះរបស់អ្នក (ស្រេចចិត្ត)" : "Your Name (Optional)"}
                    </label>
                    <input
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder={t("e.g. John Doe", "សុខ តារា")}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {locale === "km" ? "អ៊ីមែលរបស់អ្នក (ស្រេចចិត្ត)" : "Your Email (Optional)"}
                    </label>
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="e.g. respondent@example.com"
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sections & Questions */}
        <form onSubmit={handleSubmit} className="space-y-8">
          {form.sections?.map((section, sIdx) => {
            const secTitle = locale === "km" && section.title_km ? section.title_km : section.title;
            return (
              <section
                key={section.id}
                className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6"
              >
                {/* Section Header */}
                <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                      {locale === "km" ? `ផ្នែកទី ${sIdx + 1}` : `Section ${sIdx + 1}`}
                    </span>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                      {secTitle}
                    </h2>
                    {section.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {section.description}
                      </p>
                    )}
                  </div>
                  <span className="self-start sm:self-auto px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {section.questions?.length || 0} {locale === "km" ? "សំណួរ" : "Questions"}
                  </span>
                </div>

                {/* Questions List */}
                <div className="space-y-6">
                  {section.questions?.map((q, qIdx) => {
                    const qText = locale === "km" && q.question_text_km ? q.question_text_km : q.question_text;
                    const ans = answers[q.id] || {};
                    const isNA = Boolean(ans.is_not_applicable);

                    // Rating Scale Levels
                    const scaleLevels = q.scale?.levels || [];
                    const isLowScore =
                      q.requires_comment_below &&
                      ans.rating_value !== undefined &&
                      ans.rating_value !== null &&
                      !isNA &&
                      ans.rating_value < q.requires_comment_below;

                    return (
                      <div
                        key={q.id}
                        className={`p-5 rounded-2xl border transition-all ${
                          isNA
                            ? "bg-slate-50/50 dark:bg-slate-950/40 border-slate-200/60 dark:border-slate-800/60 opacity-70"
                            : "bg-slate-50/40 dark:bg-slate-950/30 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                        }`}
                      >
                        {/* Question Text */}
                        <div className="flex items-start justify-between gap-4 mb-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                                #{qIdx + 1}
                              </span>
                              {q.is_required && (
                                <span className="text-red-500 font-bold text-sm" title={t("Required", "ចាំបាច់")}>
                                  *
                                </span>
                              )}
                              <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                {q.question_type}
                              </span>
                            </div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                              {qText}
                            </h3>
                            {locale === "en" && q.question_text_km && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                                {q.question_text_km}
                              </p>
                            )}
                            {q.help_text && (
                              <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                                {q.help_text}
                              </p>
                            )}
                          </div>

                          {/* N/A Checkbox for Scored Questions */}
                          {q.is_scored && (
                            <label className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer shrink-0 select-none">
                              <input
                                type="checkbox"
                                checked={isNA}
                                onChange={(e) =>
                                  handleAnswerChange(q.id, { is_not_applicable: e.target.checked })
                                }
                                className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500"
                              />
                              <span>N/A</span>
                            </label>
                          )}
                        </div>

                        {/* Input Control by Question Type */}
                        {!isNA && (
                          <div className="mt-4 space-y-3">
                            {/* 1. RATING */}
                            {q.question_type === "RATING" && (
                              <div>
                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                  {scaleLevels.length > 0 ? (
                                    scaleLevels.map((lvl) => {
                                      const isSelected = ans.rating_value === lvl.level_value;
                                      const lvlLabel =
                                        locale === "km" && lvl.label_km ? lvl.label_km : lvl.label;
                                      return (
                                        <button
                                          key={lvl.id}
                                          type="button"
                                          onClick={() =>
                                            handleAnswerChange(q.id, { rating_value: lvl.level_value })
                                          }
                                          className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all ${
                                            isSelected
                                              ? "bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-600/20 scale-[1.02]"
                                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                          }`}
                                        >
                                          <span className="text-lg font-bold">{lvl.level_value}</span>
                                          <span className="text-[11px] font-medium mt-1 truncate max-w-full">
                                            {lvlLabel}
                                          </span>
                                        </button>
                                      );
                                    })
                                  ) : (
                                    [1, 2, 3, 4, 5].map((val) => {
                                      const isSelected = ans.rating_value === val;
                                      return (
                                        <button
                                          key={val}
                                          type="button"
                                          onClick={() =>
                                            handleAnswerChange(q.id, { rating_value: val })
                                          }
                                          className={`py-3 px-4 rounded-xl border text-center font-bold text-sm transition-all ${
                                            isSelected
                                              ? "bg-blue-600 text-white border-blue-600 shadow-md"
                                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-100"
                                          }`}
                                        >
                                          {val}
                                        </button>
                                      );
                                    })
                                  )}
                                </div>

                                {/* Forced Comment if Score Below Threshold */}
                                {isLowScore && (
                                  <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 space-y-1.5 animate-in fade-in">
                                    <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-semibold text-xs">
                                      <AlertCircle className="w-3.5 h-3.5" />
                                      <span>
                                        {locale === "km"
                                          ? `ពិន្ទុក្រោម ${q.requires_comment_below} តម្រូវឱ្យមានការពន្យល់បន្ថែម៖`
                                          : `Score below ${q.requires_comment_below} requires explanatory feedback:`}
                                      </span>
                                    </div>
                                    <textarea
                                      required
                                      rows={2}
                                      value={ans.comment_text || ""}
                                      onChange={(e) =>
                                        handleAnswerChange(q.id, { comment_text: e.target.value })
                                      }
                                      placeholder={
                                        locale === "km"
                                          ? "សូមសរសេរមូលហេតុដែលអ្នកបានជ្រើសរើសពិន្ទុនេះ..."
                                          : "Please provide rationale and constructive feedback for this score..."
                                      }
                                      className="w-full p-2.5 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                                    />
                                  </div>
                                )}
                              </div>
                            )}

                            {/* 2. SINGLE_CHOICE */}
                            {q.question_type === "SINGLE_CHOICE" && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {q.options?.map((opt) => {
                                  const isSelected = ans.option_id === opt.id;
                                  const optLabel =
                                    locale === "km" && opt.label_km ? opt.label_km : opt.label;
                                  return (
                                    <label
                                      key={opt.id}
                                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                                        isSelected
                                          ? "bg-blue-50 dark:bg-blue-950/40 border-blue-600 text-blue-900 dark:text-blue-100 font-medium"
                                          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                                      }`}
                                    >
                                      <input
                                        type="radio"
                                        name={`question_${q.id}`}
                                        checked={isSelected}
                                        onChange={() => handleAnswerChange(q.id, { option_id: opt.id })}
                                        className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                                      />
                                      <span className="text-xs">{optLabel}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}

                            {/* 3. MULTI_CHOICE */}
                            {q.question_type === "MULTI_CHOICE" && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {q.options?.map((opt) => {
                                  const selectedIds = ans.option_ids || [];
                                  const isSelected = selectedIds.includes(opt.id);
                                  const optLabel =
                                    locale === "km" && opt.label_km ? opt.label_km : opt.label;
                                  return (
                                    <label
                                      key={opt.id}
                                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                                        isSelected
                                          ? "bg-blue-50 dark:bg-blue-950/40 border-blue-600 text-blue-900 dark:text-blue-100 font-medium"
                                          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={(e) =>
                                          handleAnswerChange(q.id, {
                                            option_id: null,
                                            option_ids: e.target.checked
                                              ? [...selectedIds, opt.id]
                                              : selectedIds.filter((id) => id !== opt.id),
                                          })
                                        }
                                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                                      />
                                      <span className="text-xs">{optLabel}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}

                            {/* 4. TEXT & LONG_TEXT */}
                            {(q.question_type === "TEXT" || q.question_type === "LONG_TEXT") && (
                              <textarea
                                rows={q.question_type === "LONG_TEXT" ? 4 : 2}
                                value={ans.text_value || ""}
                                onChange={(e) =>
                                  handleAnswerChange(q.id, { text_value: e.target.value })
                                }
                                placeholder={
                                  locale === "km"
                                    ? "សរសេរចម្លើយរបស់អ្នកនៅទីនេះ..."
                                    : "Enter your response here..."
                                }
                                className="w-full p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                              />
                            )}

                            {/* 5. NUMBER */}
                            {q.question_type === "NUMBER" && (
                              <input
                                type="number"
                                step="any"
                                value={ans.number_value !== undefined && ans.number_value !== null ? ans.number_value : ""}
                                onChange={(e) =>
                                  handleAnswerChange(q.id, {
                                    number_value: e.target.value ? Number(e.target.value) : null,
                                  })
                                }
                                placeholder="0"
                                className="w-full sm:w-64 p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                              />
                            )}

                            {/* 6. YES_NO */}
                            {q.question_type === "YES_NO" && (
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleAnswerChange(q.id, { bool_value: true })}
                                  className={`px-5 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                                    ans.bool_value === true
                                      ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                                  }`}
                                >
                                  {locale === "km" ? "បាទ / ចាស (Yes)" : "Yes"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAnswerChange(q.id, { bool_value: false })}
                                  className={`px-5 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                                    ans.bool_value === false
                                      ? "bg-red-600 text-white border-red-600 shadow-sm"
                                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                                  }`}
                                >
                                  {locale === "km" ? "ទេ (No)" : "No"}
                                </button>
                              </div>
                            )}

                            {/* 7. DATE */}
                            {q.question_type === "DATE" && (
                              <input
                                type="date"
                                value={ans.date_value || ""}
                                onChange={(e) =>
                                  handleAnswerChange(q.id, { date_value: e.target.value })
                                }
                                className="w-full sm:w-64 p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* Overall Comments Section */}
          <section className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                {locale === "km" ? "ការសរុប និងមតិយោបល់" : "Summary & Feedback"}
              </span>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {locale === "km" ? "មតិស្ថាបនាទូទៅ" : "Overall Observations"}
              </h2>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {locale === "km" ? "ចំណុចខ្លាំង / ការកោតសរសើរ" : "Key Strengths & Notable Achievements"}
                </label>
                <textarea
                  rows={3}
                  value={strengths}
                  onChange={(e) => setStrengths(e.target.value)}
                  placeholder={
                    locale === "km"
                      ? "បញ្ជាក់ពីភាពលេចធ្លោ និងសមិទ្ធផលល្អប្រសើរ..."
                      : "Highlight exceptional performance, leadership, and accomplishments..."
                  }
                  className="w-full p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {locale === "km" ? "ចំណុចដែលត្រូវកែលម្អ / អភិវឌ្ឍ" : "Areas for Growth & Improvement"}
                </label>
                <textarea
                  rows={3}
                  value={improvements}
                  onChange={(e) => setImprovements(e.target.value)}
                  placeholder={
                    locale === "km"
                      ? "ផ្តល់ការណែនាំដើម្បីការរីកចម្រើនបន្ថែម..."
                      : "Suggest specific areas for professional development and improvement..."
                  }
                  className="w-full p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {locale === "km" ? "មតិយោបល់ចុងក្រោយ" : "Final Overall Comments"}
                </label>
                <textarea
                  rows={3}
                  value={overallComment}
                  onChange={(e) => setOverallComment(e.target.value)}
                  placeholder={
                    locale === "km"
                      ? "សរសេរបន្ថែមនូវអ្វីដែលអ្នកចង់ចែករំលែក..."
                      : "Any additional thoughts or summary remarks..."
                  }
                  className="w-full p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </section>

          {/* Sticky Bottom Bar */}
          <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 sm:px-8 py-3.5 shadow-lg">
            <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
              {/* Progress */}
              <div className="flex-1 max-w-xs sm:max-w-md">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {locale === "km" ? "វឌ្ឍនភាពនៃការឆ្លើយ" : "Completion Progress"}
                  </span>
                  <span className="font-mono text-blue-600 dark:text-blue-400 font-bold">
                    {answeredRequiredCount}/{requiredQuestions.length} ({progressPercent}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm shadow-md shadow-blue-600/20 transition-all shrink-0"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{locale === "km" ? "កំពុងបញ្ជូន..." : "Submitting..."}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>{locale === "km" ? "បញ្ជូនការវាយតម្លៃ" : "Submit Evaluation"}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
