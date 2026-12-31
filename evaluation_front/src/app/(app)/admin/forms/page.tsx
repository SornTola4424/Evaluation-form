"use client";

import React, { useRef, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  FileSpreadsheet,
  Plus,
  Layers,
  Eye,
  CheckCircle,
  CheckCircle2,
  FileText,
  Loader2,
  X,
  Trash2,
  Sparkles,
  Share2,
  Copy,
  ExternalLink,
  BarChart2,
  User as UserIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth, useLanguage } from "@/app/providers";
import { isAdminUser, statusLabel } from "@/lib/labels";

interface FormItem {
  id: number;
  code: string;
  version: number;
  name: string;
  description: string;
  evaluation_type_id: number;
  type_name: string;
  total_weight: string;
  status: string;
  created_by_id?: number;
  created_by_name?: string;
  is_mine?: boolean;
  sections_count: number;
  questions_count: number;
}

interface EvaluationType {
  id: number;
  code: string;
  name: string;
  description?: string;
}

interface Competency {
  id: number;
  code: string;
  name: string;
  name_km?: string;
  category: string;
  description?: string;
}

interface Scale {
  id: number;
  code: string;
  name: string;
  min_value: number;
  max_value: number;
  levels: Array<{
    id: number;
    level_value: number;
    label: string;
    label_km?: string;
  }>;
}

interface QuestionOptionItem {
  id: number;
  label: string;
  label_km?: string;
  score_value?: number;
  sort_order?: number;
}

interface Question {
  id: number;
  question_text: string;
  question_text_km?: string;
  help_text?: string;
  question_type: string;
  weight: string | number;
  is_required: boolean;
  is_scored: boolean;
  visible_to: string;
  competency_name?: string;
  competency_name_km?: string;
  options?: QuestionOptionItem[];
}

interface Section {
  id: number;
  title: string;
  title_km?: string;
  description?: string;
  weight: string | number;
  sort_order: number;
  questions: Question[];
}

interface FormDetail {
  id: number;
  code: string;
  version: number;
  name: string;
  description: string;
  type_name: string;
  total_weight: string;
  status: string;
  sections: Section[];
}

export default function FormsBuilderPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useLanguage();
  const isAdmin = isAdminUser(user);
  const [activeTab, setActiveTab] = useState<"FORMS" | "COMPETENCIES" | "SCALES">("FORMS");
  const [formScope, setFormScope] = useState<"MINE" | "TEMPLATES" | "ALL">("MINE");
  const [forms, setForms] = useState<FormItem[]>([]);
  const [evaluationTypes, setEvaluationTypes] = useState<EvaluationType[]>([]);
  const [competencies, setCompetencies] = useState<Competency[]>([]);
  const [scales, setScales] = useState<Scale[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFormDetail, setSelectedFormDetail] = useState<FormDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAddSectionModal, setShowAddSectionModal] = useState(false);
  const [showAddQuestionModal, setShowAddQuestionModal] = useState(false);
  const [targetSectionId, setTargetSectionId] = useState<number | null>(null);
  const [shareModalForm, setShareModalForm] = useState<FormItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form creation state
  const [formCode, setFormCode] = useState("");
  const [formName, setFormName] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formTypeId, setFormTypeId] = useState<number | "">("");
  const [formScaleId, setFormScaleId] = useState<number | "">("");
  const [formTotalWeight, setFormTotalWeight] = useState("100.00");

  // Section creation state
  const [sectionTitle, setSectionTitle] = useState("");
  const [sectionTitleKm, setSectionTitleKm] = useState("");
  const [sectionDescription, setSectionDescription] = useState("");
  const [sectionWeight, setSectionWeight] = useState("50.00");

  // Question creation state
  const [questionText, setQuestionText] = useState("");
  const [questionTextKm, setQuestionTextKm] = useState("");
  const [questionHelpText, setQuestionHelpText] = useState("");
  const [questionType, setQuestionType] = useState("RATING");
  const [questionWeight, setQuestionWeight] = useState("1.00");
  const [questionCompetencyId, setQuestionCompetencyId] = useState<number | "">("");
  const [questionScaleId, setQuestionScaleId] = useState<number | "">("");
  const [questionRequired, setQuestionRequired] = useState(true);
  const [questionScored, setQuestionScored] = useState(true);
  const [questionOptions, setQuestionOptions] = useState<Array<{ label: string; label_km?: string; score_value?: number }>>([
    { label: "", label_km: "", score_value: 5 },
    { label: "", label_km: "", score_value: 3 },
  ]);

  // The form asked for last. A slower answer about another form must not replace it.
  const wantedFormId = useRef<number | null>(null);

  const handleInspectForm = async (id: number) => {
    wantedFormId.current = id;
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/proxy/v1/forms/${id}/`);
      if (res.ok) {
        const detail = await res.json();
        if (wantedFormId.current === id) setSelectedFormDetail(detail);
        // Keep the form's card in the list in step after a section or question is added or removed
        const sections: Array<{ questions?: unknown[] }> = detail.sections || [];
        setForms((prev) =>
          prev.map((f) =>
            f.id === id
              ? {
                  ...f,
                  sections_count: sections.length,
                  questions_count: sections.reduce((n, s) => n + (s.questions?.length || 0), 0),
                }
              : f
          )
        );
      }
    } catch {
      toast.error(t("Failed to load form details", "ទាញព័ត៌មានទម្រង់មិនបាន"));
    } finally {
      if (wantedFormId.current === id) setDetailLoading(false);
    }
  };

  const loadData = async (scopeToLoad: "MINE" | "TEMPLATES" | "ALL" = formScope, openFormId?: number) => {
    setLoading(true);
    try {
      let formsUrl = "/api/proxy/v1/forms/";
      if (scopeToLoad === "TEMPLATES") {
        formsUrl = "/api/proxy/v1/forms/?scope=templates";
      } else if (scopeToLoad === "ALL") {
        formsUrl = "/api/proxy/v1/forms/?scope=all";
      }

      const [fRes, tRes, cRes, sRes] = await Promise.all([
        fetch(formsUrl),
        fetch("/api/proxy/v1/evaluation-types/"),
        fetch("/api/proxy/v1/competencies/"),
        fetch("/api/proxy/v1/rating-scales/")
      ]);

      if (fRes.ok) {
        const formData = await fRes.json();
        const arr = Array.isArray(formData) ? formData : (Array.isArray(formData?.results) ? formData.results : []);
        setForms(arr);
        const toOpen = openFormId ?? arr[0]?.id;
        if (toOpen) {
          handleInspectForm(toOpen);
        } else {
          setSelectedFormDetail(null);
        }
      }
      if (tRes.ok) {
        const typeData = await tRes.json();
        const arr = Array.isArray(typeData) ? typeData : (Array.isArray(typeData?.results) ? typeData.results : []);
        setEvaluationTypes(arr);
        if (arr.length > 0 && !formTypeId) {
          setFormTypeId(arr[0].id);
        }
      }
      if (cRes.ok) {
        const compData = await cRes.json();
        const arr = Array.isArray(compData) ? compData : (Array.isArray(compData?.results) ? compData.results : []);
        setCompetencies(arr);
      }
      if (sRes.ok) {
        const scaleData = await sRes.json();
        const arr = Array.isArray(scaleData) ? scaleData : (Array.isArray(scaleData?.results) ? scaleData.results : []);
        setScales(arr);
        if (arr.length > 0 && !formScaleId) {
          setFormScaleId(arr[0].id);
        }
      }
    } catch {
      toast.error(t("Failed to load forms data", "ទាញទម្រង់មិនបាន"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the requests return
    loadData("MINE");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- first load only
  }, []);

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/proxy/v1/forms/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: formCode.trim().toUpperCase(),
          version: 1,
          name: formName.trim(),
          description: formDescription.trim(),
          evaluation_type_id: formTypeId ? Number(formTypeId) : undefined,
          default_scale_id: formScaleId ? Number(formScaleId) : undefined,
          total_weight: formTotalWeight,
          status: "DRAFT",
          sections: [],
        }),
      });

      if (res.ok) {
        const newForm = await res.json();
        toast.success(t(`Form "${newForm.name}" created! You can now add your custom sections and questions.`, `បានបង្កើតទម្រង់ "${newForm.name}"។ ឥឡូវអាចបន្ថែមផ្នែក និងសំណួរ។`));
        setShowCreateModal(false);
        setFormCode("");
        setFormName("");
        setFormDescription("");
        // Show the new form at once, so the next section cannot go to the form shown before
        wantedFormId.current = newForm.id;
        setSelectedFormDetail(newForm);
        await loadData(formScope, newForm.id);
      } else {
        const err = await res.json();
        toast.error(err.error || err.detail || "Failed to create form");
      }
    } catch {
      toast.error(t("Error creating evaluation form", "បង្កើតទម្រង់មិនបាន"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFormDetail) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/proxy/v1/forms/${selectedFormDetail.id}/sections/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: sectionTitle.trim(),
          title_km: sectionTitleKm.trim() || undefined,
          description: sectionDescription.trim() || undefined,
          weight: sectionWeight,
          sort_order: (selectedFormDetail.sections?.length || 0) + 1,
        }),
      });

      if (res.ok) {
        toast.success(t(`Section "${sectionTitle}" added successfully`, `បានបន្ថែមផ្នែក "${sectionTitle}"`));
        setShowAddSectionModal(false);
        setSectionTitle("");
        setSectionTitleKm("");
        setSectionDescription("");
        handleInspectForm(selectedFormDetail.id);
      } else {
        const err = await res.json();
        toast.error(err.error || err.detail || "Failed to add section");
      }
    } catch {
      toast.error(t("Network error adding section", "បញ្ហាបណ្តាញ បន្ថែមផ្នែកមិនបាន"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetSectionId || !selectedFormDetail) return;

    const isChoice = questionType === "SINGLE_CHOICE" || questionType === "MULTI_CHOICE";
    const validOptions = questionOptions
      .filter((o) => o.label.trim().length > 0)
      .map((o, idx) => ({
        label: o.label.trim(),
        label_km: o.label_km?.trim() || undefined,
        score_value: Number(o.score_value) || 0,
        sort_order: idx + 1,
      }));

    if (isChoice && validOptions.length === 0) {
      toast.error(t("Please add at least one choice option with a label", "សូមបន្ថែមជម្រើសយ៉ាងតិចមួយ"));
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/proxy/v1/sections/${targetSectionId}/questions/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question_text: questionText.trim(),
          question_text_km: questionTextKm.trim() || undefined,
          help_text: questionHelpText.trim() || undefined,
          question_type: questionType,
          competency_id: questionCompetencyId ? Number(questionCompetencyId) : undefined,
          scale_id: questionType === "RATING" && questionScaleId ? Number(questionScaleId) : undefined,
          weight: questionWeight,
          is_required: questionRequired,
          is_scored: questionScored,
          sort_order: 99,
          options: isChoice ? validOptions : undefined,
        }),
      });

      if (res.ok) {
        toast.success(t("Question added successfully", "បានបន្ថែមសំណួរ"));
        setShowAddQuestionModal(false);
        setQuestionText("");
        setQuestionTextKm("");
        setQuestionHelpText("");
        setQuestionOptions([
          { label: "", label_km: "", score_value: 5 },
          { label: "", label_km: "", score_value: 3 },
        ]);
        handleInspectForm(selectedFormDetail.id);
      } else {
        const err = await res.json();
        toast.error(err.error || err.detail || "Failed to add question");
      }
    } catch {
      toast.error(t("Network error adding question", "បញ្ហាបណ្តាញ បន្ថែមសំណួរមិនបាន"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddOption = () => {
    setQuestionOptions((prev) => [
      ...prev,
      { label: "", label_km: "", score_value: 0 },
    ]);
  };

  const handleRemoveOption = (index: number) => {
    if (questionOptions.length <= 1) {
      toast.error(t("At least one choice option is required", "ត្រូវមានជម្រើសយ៉ាងតិចមួយ"));
      return;
    }
    setQuestionOptions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleOptionChange = (
    index: number,
    field: "label" | "label_km" | "score_value",
    value: string | number
  ) => {
    setQuestionOptions((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const applyOptionPreset = (preset: "abcd" | "yes_no_maybe" | "satisfaction" | "rating4") => {
    if (preset === "abcd") {
      setQuestionOptions([
        { label: "Option A", label_km: "ជម្រើស ក", score_value: 4 },
        { label: "Option B", label_km: "ជម្រើស ខ", score_value: 3 },
        { label: "Option C", label_km: "ជម្រើស គ", score_value: 2 },
        { label: "Option D", label_km: "ជម្រើស ឃ", score_value: 1 },
      ]);
    } else if (preset === "yes_no_maybe") {
      setQuestionOptions([
        { label: "Yes", label_km: "បាទ / ចាស", score_value: 5 },
        { label: "No", label_km: "ទេ", score_value: 0 },
        { label: "Not Sure", label_km: "មិនច្បាស់", score_value: 2.5 },
      ]);
    } else if (preset === "satisfaction") {
      setQuestionOptions([
        { label: "Strongly Agree", label_km: "យល់ស្របខ្លាំង", score_value: 5 },
        { label: "Agree", label_km: "យល់ស្រប", score_value: 4 },
        { label: "Neutral", label_km: "មធ្យម / អព្យាក្រឹត", score_value: 3 },
        { label: "Disagree", label_km: "មិនយល់ស្រប", score_value: 2 },
        { label: "Strongly Disagree", label_km: "មិនយល់ស្របទាំងស្រុង", score_value: 1 },
      ]);
    } else if (preset === "rating4") {
      setQuestionOptions([
        { label: "Excellent", label_km: "ល្អឥតខ្ចោះ", score_value: 4 },
        { label: "Good", label_km: "ល្អ", score_value: 3 },
        { label: "Fair", label_km: "សមរម្យ", score_value: 2 },
        { label: "Poor", label_km: "ខ្សោយ", score_value: 1 },
      ]);
    }
  };

  const handleQuestionTypeChange = (newType: string) => {
    setQuestionType(newType);
    if ((newType === "SINGLE_CHOICE" || newType === "MULTI_CHOICE") && questionOptions.length === 0) {
      setQuestionOptions([
        { label: "", label_km: "", score_value: 5 },
        { label: "", label_km: "", score_value: 3 },
      ]);
    }
  };

  const openAddQuestionModal = (sectionId: number) => {
    setTargetSectionId(sectionId);
    setQuestionText("");
    setQuestionTextKm("");
    setQuestionHelpText("");
    setQuestionWeight("1.00");
    if (questionOptions.length === 0 || (questionOptions.length === 2 && !questionOptions[0].label && !questionOptions[1].label)) {
      setQuestionOptions([
        { label: "", label_km: "", score_value: 5 },
        { label: "", label_km: "", score_value: 3 },
      ]);
    }
    setShowAddQuestionModal(true);
  };

  const canEditQuestions = selectedFormDetail?.status !== "PUBLISHED";

  const handleDeleteForm = async (id: number, name: string) => {
    if (!confirm(t(`Are you sure you want to delete form "${name}"?`, `តើអ្នកពិតជាចង់លុបទម្រង់ "${name}" មែនទេ?`))) return;
    try {
      const res = await fetch(`/api/proxy/v1/forms/${id}/`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(t(`Form "${name}" deleted`, `បានលុបទម្រង់ "${name}"`));
        setSelectedFormDetail(null);
        loadData();
      } else {
        toast.error(t("Failed to delete form", "លុបទម្រង់មិនបាន"));
      }
    } catch {
      toast.error(t("Error deleting form", "លុបទម្រង់មិនបាន"));
    }
  };

  const handleTogglePublish = async (form: FormItem) => {
    try {
      const nextStatus = form.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
      const res = await fetch(`/api/proxy/v1/forms/${form.id}/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || err.detail || "Failed to update form status");
      }
      toast.success(
        nextStatus === "PUBLISHED"
          ? `Form "${form.name}" is now PUBLISHED and open for responses!`
          : `Form "${form.name}" has been set to DRAFT.`
      );
      loadData(formScope, form.id);
      if (shareModalForm?.id === form.id) {
        setShareModalForm({ ...shareModalForm, status: nextStatus });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error updating form status";
      toast.error(msg);
    }
  };

  const handleDeleteSection = async (sectionId: number, title: string) => {
    if (!confirm(t(`Are you sure you want to delete section "${title}"?`, `តើអ្នកពិតជាចង់លុបផ្នែក "${title}" មែនទេ?`))) return;
    try {
      const res = await fetch(`/api/proxy/v1/sections/${sectionId}/`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(t(`Section "${title}" deleted`, `បានលុបផ្នែក "${title}"`));
        if (selectedFormDetail) handleInspectForm(selectedFormDetail.id);
      } else {
        toast.error(t("Failed to delete section", "លុបផ្នែកមិនបាន"));
      }
    } catch {
      toast.error(t("Error deleting section", "លុបផ្នែកមិនបាន"));
    }
  };

  const handleDeleteQuestion = async (questionId: number) => {
    if (!confirm(t("Are you sure you want to delete this question?", "តើអ្នកពិតជាចង់លុបសំណួរនេះមែនទេ?"))) return;
    try {
      const res = await fetch(`/api/proxy/v1/questions/${questionId}/`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(t("Question deleted", "បានលុបសំណួរ"));
        if (selectedFormDetail) handleInspectForm(selectedFormDetail.id);
      } else {
        toast.error(t("Failed to delete question", "លុបសំណួរមិនបាន"));
      }
    } catch {
      toast.error(t("Error deleting question", "លុបសំណួរមិនបាន"));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{t("Forms", "ទម្រង់វាយតម្លៃ")}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("Build a form, publish it, then use it in a review or share its link.", "បង្កើតទម្រង់ ផ្សាយ រួចប្រើក្នុងវដ្តវាយតម្លៃ ឬចែករំលែកតំណ។")}
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shrink-0"
        >
          <Plus className="w-4 h-4" />
          {t("New form", "បង្កើតទម្រង់")}
        </button>
      </div>

      <div className="flex gap-1 border-b border-border overflow-x-auto">
        {([
          ["FORMS", t("Forms", "ទម្រង់")],
          ["COMPETENCIES", `${t("Competencies", "សមត្ថភាព")} (${competencies.length})`],
          ["SCALES", `${t("Rating scales", "មាត្រដ្ឋានពិន្ទុ")} (${scales.length})`],
        ] as const).map(([key, label]) => (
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

      {/* Tab 1: Form Templates */}
      {activeTab === "FORMS" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Left Column: Form Cards */}
          <div className="min-w-0 space-y-4">
            {/* Scope Filter Bar */}
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <button
                onClick={() => {
                  setFormScope("MINE");
                  loadData("MINE");
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                  formScope === "MINE"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>{t("My forms", "ទម្រង់របស់ខ្ញុំ")} {formScope === "MINE" ? `(${forms.length})` : ""}</span>
              </button>
              <button
                onClick={() => {
                  setFormScope("TEMPLATES");
                  loadData("TEMPLATES");
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                  formScope === "TEMPLATES"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{t("Published", "បានផ្សាយ")} {formScope === "TEMPLATES" ? `(${forms.length})` : ""}</span>
              </button>
              {Boolean(isAdmin) && (
                <button
                  onClick={() => {
                    setFormScope("ALL");
                    loadData("ALL");
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                    formScope === "ALL"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-card border border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{t("All", "ទាំងអស់")} {formScope === "ALL" ? `(${forms.length})` : ""}</span>
                </button>
              )}
            </div>

            {loading ? (
              <div className="py-12 text-center text-muted-foreground">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" />
                <p className="text-xs">{t("Loading forms...", "កំពុងទាញទម្រង់...")}</p>
              </div>
            ) : forms.length === 0 ? (
              <div className="bg-card rounded-2xl border border-border p-8 text-center text-muted-foreground space-y-3">
                <FileSpreadsheet className="w-10 h-10 mx-auto opacity-40 text-blue-600" />
                <h3 className="text-base font-semibold text-foreground">
                  {formScope === "MINE"
                    ? "You haven't created any evaluation forms yet"
                    : formScope === "TEMPLATES"
                    ? "No Public Templates Available"
                    : "No Forms Found"}
                </h3>
                <p className="text-xs max-w-sm mx-auto">
                  {formScope === "MINE"
                    ? t("Create your first form, then publish it to collect answers.", "បង្កើតទម្រង់ដំបូង រួចផ្សាយដើម្បីទទួលចម្លើយ។")
                    : "There are currently no public form templates."}
                </p>
                {formScope === "MINE" && (
                  <button
                    onClick={() => setShowCreateModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t("Create Evaluation Form", "បង្កើតទម្រង់វាយតម្លៃ")}</span>
                  </button>
                )}
              </div>
            ) : (
              forms.map((form) => {
                  const isSelected = selectedFormDetail?.id === form.id;
                  const isOwner = form.is_mine || form.created_by_id === user?.id;
                  return (
                    <div
                      key={form.id}
                      className={`bg-card rounded-2xl border p-5 space-y-4 ${
                        isSelected ? "border-blue-600 ring-1 ring-blue-600/30" : "border-border"
                      }`}
                    >
                      <button type="button" onClick={() => handleInspectForm(form.id)} className="block w-full text-left">
                        <span className="flex items-start justify-between gap-3">
                          <span className="font-bold text-foreground text-base break-words min-w-0">{form.name}</span>
                          <span
                            className={`shrink-0 text-[11px] px-2.5 py-0.5 rounded-full font-semibold ${
                              form.status === "PUBLISHED"
                                ? "bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300"
                                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                          >
                            {form.status === "PUBLISHED" ? t("Published", "បានផ្សាយ") : t("Draft", "ព្រាង")}
                          </span>
                        </span>
                        <span className="block text-xs text-muted-foreground mt-1">
                          {form.code} · {form.sections_count} {t("sections", "ផ្នែក")} · {form.questions_count} {t("questions", "សំណួរ")}
                          {!isOwner && ` · ${t("by", "ដោយ")} ${form.created_by_name || "System"}`}
                        </span>
                        {Number(form.total_weight) !== 100 && (
                          <span className="block text-xs text-amber-700 dark:text-amber-400 mt-1">
                            {t(
                              `Section weights add up to ${Number(form.total_weight)}%, not 100%.`,
                              `ទម្ងន់ផ្នែកសរុប ${Number(form.total_weight)}% មិនមែន 100% ទេ។`
                            )}
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          onClick={() => handleInspectForm(form.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {t("Open", "បើក")}
                        </button>
                        {form.status === "PUBLISHED" && (
                          <button
                            onClick={() => setShareModalForm(form)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-border hover:bg-accent text-xs font-semibold"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            {t("Share link", "ចែករំលែក")}
                          </button>
                        )}
                        <button
                          onClick={() => router.push(`/reports?form_id=${form.id}`)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-border hover:bg-accent text-xs font-semibold"
                        >
                          <BarChart2 className="w-3.5 h-3.5" />
                          {t("Report", "របាយការណ៍")}
                        </button>
                        {(isOwner || isAdmin) && (
                          <>
                            <button
                              onClick={() => handleTogglePublish(form)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-border hover:bg-accent text-xs font-semibold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {form.status === "PUBLISHED" ? t("Unpublish", "ឈប់ផ្សាយ") : t("Publish", "ផ្សាយ")}
                            </button>
                            <button
                              onClick={() => handleDeleteForm(form.id, form.name)}
                              className="ml-auto p-2 rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                              title={t("Delete form", "លុបទម្រង់")}
                              aria-label={t("Delete form", "លុបទម្រង់")}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
            )}
          </div>

          {/* Right Column: Form Inspector Pane */}
          <div className="bg-card rounded-2xl border border-border p-5 space-y-4 flex flex-col h-fit min-w-0 lg:sticky lg:top-20">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>{t("Questions", "សំណួរ")}</span>
              </h3>
              {selectedFormDetail && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => window.open(`/serve/forms/${selectedFormDetail.id}`, "_blank")}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border text-foreground text-xs font-medium hover:bg-accent transition-colors"
                    title={t("Open the form in a new tab", "បើកទម្រង់ក្នុង tab ថ្មី")}
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                    <span>{t("Preview", "មើលសាកល្បង")}</span>
                  </button>
                  {canEditQuestions && !detailLoading && (
                    <button
                      onClick={() => setShowAddSectionModal(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t("Add Section", "បន្ថែមផ្នែក")}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {detailLoading ? (
              <div className="py-16 text-center text-muted-foreground">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" />
                <p className="text-xs">{t("Loading sections and questions...", "កំពុងទាញសំណួរ...")}</p>
              </div>
            ) : selectedFormDetail ? (
              <div className="space-y-4 text-xs">
                <div className="p-3 rounded-xl bg-muted/60 border border-border space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-foreground">
                      {selectedFormDetail.name}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                      {selectedFormDetail.status === "PUBLISHED" ? t("Published", "បានផ្សាយ") : t("Draft", "ព្រាង")}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {selectedFormDetail.code} · {selectedFormDetail.type_name}
                  </p>
                  {!canEditQuestions && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      {t("Unpublish this form to change its sections or questions.", "ឈប់ផ្សាយទម្រង់នេះសិន ដើម្បីកែផ្នែក ឬសំណួរ។")}
                    </p>
                  )}
                </div>

                <div className="space-y-3 max-h-[550px] overflow-y-auto pr-1">
                  {selectedFormDetail.sections?.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground border border-dashed border-border rounded-xl p-4">
                      <p className="mb-2">{t("No sections yet.", "មិនទាន់មានផ្នែក។")}</p>
                      {canEditQuestions && (
                        <button
                          onClick={() => setShowAddSectionModal(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{t("Add First Section", "បន្ថែមផ្នែកដំបូង")}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    selectedFormDetail.sections?.map((sec, idx) => (
                      <div
                        key={sec.id}
                        className="p-3.5 rounded-xl bg-muted/40 border border-border space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5">
                            <span className="font-semibold text-foreground text-xs block">
                              {t("Section", "ផ្នែក")} {idx + 1}: {sec.title}
                            </span>
                            {sec.title_km && (
                              <span className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">
                                {sec.title_km}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-blue-600 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded">
                              {sec.weight}%
                            </span>
                            {canEditQuestions && (
                              <button
                                onClick={() => openAddQuestionModal(sec.id)}
                                className="p-1 rounded hover:bg-accent text-blue-600"
                                title={t("Add Question to Section", "បន្ថែមសំណួរក្នុងផ្នែក")}
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canEditQuestions && (
                              <button
                                onClick={() => handleDeleteSection(sec.id, sec.title)}
                                className="p-1 rounded hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 text-muted-foreground"
                                title={t("Delete Section", "លុបផ្នែក")}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Questions list */}
                        <div className="space-y-2 pl-2.5 border-l-2 border-border">
                          {sec.questions?.length === 0 ? (
                            <div className="flex items-center justify-between py-1">
                              <p className="text-[11px] text-muted-foreground italic">
                                {t("No questions in this section yet.", "ផ្នែកនេះមិនទាន់មានសំណួរ។")}
                              </p>
                              {canEditQuestions && (
                                <button
                                  type="button"
                                  onClick={() => openAddQuestionModal(sec.id)}
                                  className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline font-semibold"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>{t("Add Question", "បន្ថែមសំណួរ")}</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            sec.questions?.map((q, qIdx) => (
                              <div
                                key={q.id}
                                className="group flex items-start justify-between gap-2 p-2 rounded-lg bg-card/60 border border-border/60 hover:border-border transition-colors"
                              >
                                <div className="space-y-0.5 min-w-0 flex-1">
                                  <p className="font-medium text-foreground text-xs leading-snug">
                                    {qIdx + 1}. {q.question_text}
                                  </p>
                                  {q.question_text_km && (
                                    <p className="text-[11px] text-muted-foreground font-khmer">
                                      {q.question_text_km}
                                    </p>
                                  )}
                                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground pt-0.5 flex-wrap">
                                    <span className="px-1.5 py-0.5 rounded bg-muted font-mono font-medium">
                                      {q.question_type}
                                    </span>
                                    <span>{t("Weight:", "ទម្ងន់៖")} {q.weight}%</span>
                                    {q.is_required && (
                                      <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                        {t("Required", "ចាំបាច់")}
                                      </span>
                                    )}
                                  </div>
                                  {q.options && q.options.length > 0 && (
                                    <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
                                      {q.options.map((opt) => (
                                        <span
                                          key={opt.id}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-[11px] text-muted-foreground border border-border/80"
                                        >
                                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></span>
                                          <span className="font-medium text-foreground">{opt.label}</span>
                                          {opt.label_km && (
                                            <span className="text-muted-foreground font-khmer">({opt.label_km})</span>
                                          )}
                                          {opt.score_value !== undefined && opt.score_value !== null && (
                                            <span className="text-blue-600 dark:text-blue-400 font-semibold">({opt.score_value} {t("pts)", "ពិន្ទុ)")}</span>
                                          )}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                {canEditQuestions && (
                                  <button
                                    onClick={() => handleDeleteQuestion(q.id)}
                                    className="p-1 rounded hover:bg-red-50 hover:text-red-600 text-muted-foreground opacity-60 group-hover:opacity-100 transition-opacity"
                                    title={t("Delete Question", "លុបសំណួរ")}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="py-16 text-center text-muted-foreground">
                <FileText className="w-8 h-8 mx-auto mb-2 opacity-40 text-blue-600" />
                <p className="text-xs">{t("Choose a form to see its questions.", "ជ្រើសទម្រង់ ដើម្បីមើលសំណួរ។")}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Competency Bank */}
      {activeTab === "COMPETENCIES" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(Array.isArray(competencies) ? competencies : []).map((comp) => (
            <div
              key={comp.id}
              className="bg-card rounded-2xl border border-border p-5 space-y-3 shadow-sm hover:border-blue-500/40 transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold">
                  {comp.code}
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
                  {comp.category}
                </span>
              </div>
              <div>
                <h3 className="font-bold text-foreground text-sm">{comp.name}</h3>
                {comp.name_km && <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">{comp.name_km}</p>}
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {comp.description || "Core organizational competency metric evaluated across reviews."}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Rating Scales */}
      {activeTab === "SCALES" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(Array.isArray(scales) ? scales : []).map((scale) => (
            <div
              key={scale.id}
              className="bg-card rounded-2xl border border-border p-6 space-y-4 shadow-sm"
            >
              <div>
                <h3 className="font-bold text-foreground text-base">{scale.name}</h3>
                <span className="text-xs text-muted-foreground font-mono">
                  {t("Code:", "កូដ៖")} {scale.code} {t("• Range:", "• ចន្លោះ៖")} {scale.min_value} to {scale.max_value}
                </span>
              </div>

              <div className="space-y-2 pt-1">
                {scale.levels?.map((lvl) => (
                  <div
                    key={lvl.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-muted/50 border border-border text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs shrink-0">
                        {lvl.level_value}
                      </span>
                      <span className="font-semibold text-foreground">{lvl.label}</span>
                    </div>
                    {lvl.label_km && (
                      <span className="text-muted-foreground font-medium">{lvl.label_km}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Form Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl max-w-lg w-full p-6 border border-border shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-blue-600" />
                <h3 className="text-lg font-bold text-foreground">{t("Create Evaluation Form", "បង្កើតទម្រង់វាយតម្លៃ")}</h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateForm} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    {t("Form Code", "កូដទម្រង់")} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="e.g. FORM-360-MGMT"
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    {t("Evaluation Type", "ប្រភេទវាយតម្លៃ")} <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formTypeId}
                    onChange={(e) => setFormTypeId(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {(Array.isArray(evaluationTypes) ? evaluationTypes : []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">
                  {t("Form Title", "ឈ្មោះទម្រង់")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Annual 360 Leadership & Performance Review"
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    {t("Default Rating Scale", "មាត្រដ្ឋានពិន្ទុលំនាំដើម")}
                  </label>
                  <select
                    value={formScaleId}
                    onChange={(e) => setFormScaleId(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">{t("None / Custom per question", "គ្មាន / កំណត់តាមសំណួរ")}</option>
                    {(Array.isArray(scales) ? scales : []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.min_value}-{s.max_value})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    {t("Total Weight (%)", "ទម្ងន់សរុប (%)")}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={formTotalWeight}
                    onChange={(e) => setFormTotalWeight(e.target.value)}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">{t("Description", "ការពិពណ៌នា")}</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder={t("Form objectives, evaluation guidelines, and criteria...", "គោលបំណង និងការណែនាំ...")}
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/40 flex items-start gap-2.5">
                <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                <p className="text-[11px] text-blue-700 dark:text-blue-300">
                  {t("The form starts empty as a draft. Add sections and questions, then publish it.", "ទម្រង់ចាប់ផ្តើមទទេជាព្រាង។ បន្ថែមផ្នែក និងសំណួរ រួចផ្សាយ។")}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground hover:bg-accent transition-colors"
                >
                  {t("Cancel", "បោះបង់")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t("Create form", "បង្កើតទម្រង់")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Section Modal */}
      {showAddSectionModal && selectedFormDetail && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl max-w-md w-full p-6 border border-border shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-base font-bold text-foreground">
                {t("Add Section to", "បន្ថែមផ្នែកទៅ")} {selectedFormDetail.name}
              </h3>
              <button
                onClick={() => setShowAddSectionModal(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSection} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-foreground block mb-1">
                  {t("Section Title (English)", "ចំណងជើងផ្នែក (អង់គ្លេស)")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={sectionTitle}
                  onChange={(e) => setSectionTitle(e.target.value)}
                  placeholder="e.g. Core Competencies & Execution"
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">
                  {t("Section Title (Khmer)", "ចំណងជើងផ្នែក (ខ្មែរ)")}
                </label>
                <input
                  type="text"
                  value={sectionTitleKm}
                  onChange={(e) => setSectionTitleKm(e.target.value)}
                  placeholder="e.g. សមត្ថភាពស្នូល និងការអនុវត្តការងារ"
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600 font-khmer"
                />
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">{t("Section Weight (%)", "ទម្ងន់ផ្នែក (%)")}</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={sectionWeight}
                  onChange={(e) => setSectionWeight(e.target.value)}
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">{t("Description", "ការពិពណ៌នា")}</label>
                <textarea
                  rows={2}
                  value={sectionDescription}
                  onChange={(e) => setSectionDescription(e.target.value)}
                  placeholder={t("Section guidance for evaluators...", "ការណែនាំសម្រាប់អ្នកវាយតម្លៃ...")}
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddSectionModal(false)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground hover:bg-accent transition-colors"
                >
                  {t("Cancel", "បោះបង់")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t("Add Section", "បន្ថែមផ្នែក")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Question Modal */}
      {showAddQuestionModal && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl max-w-lg sm:max-w-xl w-full p-6 border border-border shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-base font-bold text-foreground">{t("Add Question", "បន្ថែមសំណួរ")}</h3>
              <button
                onClick={() => setShowAddQuestionModal(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddQuestion} className="space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-foreground block mb-1">
                  {t("Question Text (English)", "សំណួរ (អង់គ្លេស)")} <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="e.g. Demonstrates proactive initiative and teamwork"
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">
                  {t("Question Text (Khmer)", "សំណួរ (ខ្មែរ)")}
                </label>
                <textarea
                  rows={2}
                  value={questionTextKm}
                  onChange={(e) => setQuestionTextKm(e.target.value)}
                  placeholder="e.g. បង្ហាញគំនិតផ្តួចផ្តើម និងការសហការជាក្រុម"
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600 font-khmer"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-foreground block mb-1">{t("Question Type", "ប្រភេទសំណួរ")}</label>
                  <select
                    value={questionType}
                    onChange={(e) => handleQuestionTypeChange(e.target.value)}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="RATING">{t("Rating Scale", "មាត្រដ្ឋានពិន្ទុ")}</option>
                    <option value="TEXT">{t("Open Text", "សរសេរចម្លើយ")}</option>
                    <option value="BOOLEAN">{t("Yes / No", "បាទ/ចាស ឬ ទេ")}</option>
                    <option value="SINGLE_CHOICE">{t("Single Choice", "ជ្រើសមួយ")}</option>
                    <option value="MULTI_CHOICE">{t("Multiple Choice", "ជ្រើសច្រើន")}</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">{t("Question Weight (%)", "ទម្ងន់សំណួរ (%)")}</label>
                  <input
                    type="number"
                    step="0.01"
                    value={questionWeight}
                    onChange={(e) => setQuestionWeight(e.target.value)}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {questionType === "RATING" && (
                <div>
                  <label className="font-semibold text-foreground block mb-1">{t("Rating Scale", "មាត្រដ្ឋានពិន្ទុ")}</label>
                  <select
                    value={questionScaleId}
                    onChange={(e) => setQuestionScaleId(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">{t("Use Form Default Scale", "ប្រើមាត្រដ្ឋានរបស់ទម្រង់")}</option>
                    {(Array.isArray(scales) ? scales : []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.min_value}-{s.max_value})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(questionType === "SINGLE_CHOICE" || questionType === "MULTI_CHOICE") && (
                <div className="p-3.5 rounded-2xl bg-muted/40 border border-border space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <label className="font-bold text-foreground block text-xs">
                          {t(
                            questionType === "MULTI_CHOICE" ? "Multiple Choice Options" : "Single Choice Options",
                            questionType === "MULTI_CHOICE" ? "ជម្រើសច្រើន (Multiple Choice)" : "ជម្រើសតែមួយ (Single Choice)"
                          )}
                          <span className="text-red-500 ml-1">*</span>
                        </label>
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono text-[11px] font-semibold">
                          {questionOptions.length} {t("choices", "ជម្រើស")}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {t("Add choices for respondents to select. Set optional Khmer translation and point values.", "បន្ថែមជម្រើស។ ពាក្យខ្មែរ និងពិន្ទុ អាចទុកទទេ។")}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddOption}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t("Add Option", "បន្ថែមជម្រើស")}</span>
                    </button>
                  </div>

                  {/* Quick Presets */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[11px]">
                    <span className="text-muted-foreground font-medium">{t("Quick Presets:", "ជម្រើសរហ័ស៖")}</span>
                    <button
                      type="button"
                      onClick={() => applyOptionPreset("abcd")}
                      className="px-2 py-0.5 rounded-lg bg-card border border-border hover:border-blue-500 text-foreground transition-colors font-medium text-[11px]"
                    >
                      A / B / C / D
                    </button>
                    <button
                      type="button"
                      onClick={() => applyOptionPreset("yes_no_maybe")}
                      className="px-2 py-0.5 rounded-lg bg-card border border-border hover:border-blue-500 text-foreground transition-colors font-medium text-[11px]"
                    >
                      {t("Yes / No / Unsure", "បាទ/ចាស / ទេ / មិនច្បាស់")}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyOptionPreset("satisfaction")}
                      className="px-2 py-0.5 rounded-lg bg-card border border-border hover:border-blue-500 text-foreground transition-colors font-medium text-[11px]"
                    >
                      {t("5-Level Agreement", "ការយល់ស្រប 5 កម្រិត")}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyOptionPreset("rating4")}
                      className="px-2 py-0.5 rounded-lg bg-card border border-border hover:border-blue-500 text-foreground transition-colors font-medium text-[11px]"
                    >
                      {t("Performance (4-Level)", "ការអនុវត្ត 4 កម្រិត")}
                    </button>
                  </div>

                  {/* Options List */}
                  <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                    {questionOptions.map((opt, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-card border border-border/80 space-y-2 hover:border-border transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="w-5 h-5 rounded-full bg-blue-600/10 text-blue-600 text-[11px] font-bold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <div className="sm:col-span-6">
                              <input
                                type="text"
                                required
                                value={opt.label}
                                onChange={(e) => handleOptionChange(idx, "label", e.target.value)}
                                placeholder={`Choice ${idx + 1} English label *`}
                                className="w-full px-2.5 py-1.5 bg-muted/50 border border-border rounded-lg text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <input
                                type="text"
                                value={opt.label_km || ""}
                                onChange={(e) => handleOptionChange(idx, "label_km", e.target.value)}
                                placeholder="ជម្រើសជាភាសាខ្មែរ"
                                className="w-full px-2.5 py-1.5 bg-muted/50 border border-border rounded-lg text-foreground text-xs font-khmer focus:outline-none focus:ring-1 focus:ring-blue-600"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <input
                                type="number"
                                step="0.5"
                                value={opt.score_value ?? 0}
                                onChange={(e) => handleOptionChange(idx, "score_value", Number(e.target.value))}
                                placeholder={t("Points", "ពិន្ទុ")}
                                title={t("Score value in points", "ពិន្ទុនៃជម្រើស")}
                                className="w-full px-2 py-1.5 bg-muted/50 border border-border rounded-lg text-foreground text-xs text-center font-mono focus:outline-none focus:ring-1 focus:ring-blue-600"
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveOption(idx)}
                            disabled={questionOptions.length <= 1}
                            className="p-1.5 rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                            title={t("Delete Option", "លុបជម្រើស")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="font-semibold text-foreground block mb-1">{t("Competency", "សមត្ថភាព")}</label>
                <select
                  value={questionCompetencyId}
                  onChange={(e) => setQuestionCompetencyId(e.target.value ? Number(e.target.value) : "")}
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">{t("None (General Question)", "គ្មាន (សំណួរទូទៅ)")}</option>
                  {(Array.isArray(competencies) ? competencies : []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={questionRequired}
                    onChange={(e) => setQuestionRequired(e.target.checked)}
                    className="rounded border-border text-blue-600 focus:ring-blue-600"
                  />
                  <span className="font-medium text-foreground">{t("Required Question", "សំណួរចាំបាច់")}</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={questionScored}
                    onChange={(e) => setQuestionScored(e.target.checked)}
                    className="rounded border-border text-blue-600 focus:ring-blue-600"
                  />
                  <span className="font-medium text-foreground">{t("Include in Scoring", "រាប់ក្នុងពិន្ទុ")}</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddQuestionModal(false)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground hover:bg-accent transition-colors"
                >
                  {t("Cancel", "បោះបង់")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t("Add Question", "បន្ថែមសំណួរ")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Serve & Share Form Modal */}
      {shareModalForm && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl max-w-lg w-full p-6 border border-border shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 flex items-center justify-center">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-foreground text-base">{t("Share form", "ចែករំលែកទម្រង់")}</h3>
                  <p className="text-xs text-muted-foreground">{shareModalForm.name}</p>
                </div>
              </div>
              <button
                onClick={() => setShareModalForm(null)}
                className="text-muted-foreground hover:text-foreground p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-900/40 space-y-1.5 text-slate-700 dark:text-slate-300">
                <p className="font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-500" />
                  <span>{t("Anyone with the link can answer", "អ្នកមានតំណអាចឆ្លើយបាន")}</span>
                </p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {t("Guests do not need to sign in. Answers from signed-in users are saved under their name.", "ភ្ញៀវមិនបាច់ចូលគណនីទេ។ ចម្លើយរបស់អ្នកដែលបានចូលគណនី ត្រូវរក្សាទុកតាមឈ្មោះរបស់គេ។")}
                </p>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1.5">
                  {t("Link", "តំណ")}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${typeof window !== "undefined" ? window.location.origin : ""}/serve/forms/${shareModalForm.id}`}
                    className="flex-1 px-3 py-2.5 bg-muted/60 border border-border rounded-xl font-mono text-xs text-foreground focus:outline-none select-all"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${window.location.origin}/serve/forms/${shareModalForm.id}`;
                      navigator.clipboard.writeText(url);
                      toast.success(t("Link copied", "បានចម្លងតំណ"));
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition-colors shadow-sm"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{t("Copy", "ចម្លង")}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border/80 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground text-xs">
                    {t("Status:", "ស្ថានភាព៖")}{" "}
                    <strong
                      className={
                        shareModalForm.status === "PUBLISHED"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }
                    >
                      {statusLabel(shareModalForm.status, t)}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(shareModalForm)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                      shareModalForm.status === "PUBLISHED"
                        ? "bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-950/60 dark:text-amber-300"
                        : "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
                    }`}
                  >
                    {shareModalForm.status === "PUBLISHED" ? "Unpublish" : "Publish Form"}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    window.open(`/serve/forms/${shareModalForm.id}`, "_blank");
                    setShareModalForm(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent hover:bg-accent/80 text-foreground font-semibold text-xs transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                  <span>{t("Open form", "បើកទម្រង់")}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
