"use client";

import React, { useState, useEffect } from "react";
import {
  FileSpreadsheet,
  Plus,
  Layers,
  HelpCircle,
  Sliders,
  ChevronDown,
  ChevronRight,
  Eye,
  CheckCircle,
  CheckCircle2,
  FileText,
  Star,
  Loader2,
  X,
  Trash2,
  AlertCircle,
  Sparkles,
  ArrowRight,
  Share2,
  Copy,
  ExternalLink,
  BarChart2,
  User as UserIcon
} from "lucide-react";
import { toast } from "sonner";
import { useAuth, useLanguage } from "@/app/providers";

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
  const { user } = useAuth();
  const { locale, t } = useLanguage();
  const userRoles = user?.roles || [];
  const isAdmin = Boolean(
    user?.is_superuser ||
    user?.is_staff ||
    userRoles.includes("SUPER_ADMIN") ||
    userRoles.includes("HR_ADMIN")
  );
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

  const loadData = async (scopeToLoad: "MINE" | "TEMPLATES" | "ALL" = formScope) => {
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
        if (arr.length > 0) {
          handleInspectForm(arr[0].id);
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
      toast.error("Failed to load forms data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData("MINE");
  }, []);

  const handleInspectForm = async (id: number) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/proxy/v1/forms/${id}/`);
      if (res.ok) {
        const detail = await res.json();
        setSelectedFormDetail(detail);
      }
    } catch {
      toast.error("Failed to load form details");
    } finally {
      setDetailLoading(false);
    }
  };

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
        toast.success(`Form "${newForm.name}" created! You can now add your custom sections and questions.`);
        setShowCreateModal(false);
        setFormCode("");
        setFormName("");
        setFormDescription("");
        await loadData();
        handleInspectForm(newForm.id);
      } else {
        const err = await res.json();
        toast.error(err.error || err.detail || "Failed to create form");
      }
    } catch {
      toast.error("Error creating evaluation form");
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
        toast.success(`Section "${sectionTitle}" added successfully`);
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
      toast.error("Network error adding section");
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
      toast.error("Please add at least one choice option with a label");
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
        toast.success("Question added successfully");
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
      toast.error("Network error adding question");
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
      toast.error("At least one choice option is required");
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

  const handleDeleteForm = async (id: number, name: string) => {
    if (!confirm(`Are you sure you want to delete form "${name}"?`)) return;
    try {
      const res = await fetch(`/api/proxy/v1/forms/${id}/`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(`Form "${name}" deleted`);
        setSelectedFormDetail(null);
        loadData();
      } else {
        toast.error("Failed to delete form");
      }
    } catch {
      toast.error("Error deleting form");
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
      loadData();
      if (selectedFormDetail?.id === form.id) {
        handleInspectForm(form.id);
      }
      if (shareModalForm?.id === form.id) {
        setShareModalForm({ ...shareModalForm, status: nextStatus });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error updating form status";
      toast.error(msg);
    }
  };

  const handleDeleteSection = async (sectionId: number, title: string) => {
    if (!confirm(`Are you sure you want to delete section "${title}"?`)) return;
    try {
      const res = await fetch(`/api/proxy/v1/sections/${sectionId}/`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(`Section "${title}" deleted`);
        if (selectedFormDetail) handleInspectForm(selectedFormDetail.id);
      } else {
        toast.error("Failed to delete section");
      }
    } catch {
      toast.error("Error deleting section");
    }
  };

  const handleDeleteQuestion = async (questionId: number) => {
    if (!confirm("Are you sure you want to delete this question?")) return;
    try {
      const res = await fetch(`/api/proxy/v1/questions/${questionId}/`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Question deleted");
        if (selectedFormDetail) handleInspectForm(selectedFormDetail.id);
      } else {
        toast.error("Failed to delete question");
      }
    } catch {
      toast.error("Error deleting question");
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Evaluation Forms & Question Bank
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
              Template Builder
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Build multi-section evaluation forms, assign competency metrics, and manage Likert rating scales.
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm transition-all shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Form Template</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <button
          onClick={() => setActiveTab("FORMS")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "FORMS"
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Form Templates ({forms.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("COMPETENCIES")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "COMPETENCIES"
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          <Star className="w-4 h-4" />
          <span>Competency Bank ({competencies.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("SCALES")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "SCALES"
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Rating Scales ({scales.length})</span>
        </button>
      </div>

      {/* Tab 1: Form Templates */}
      {activeTab === "FORMS" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Form Cards */}
          <div className="lg:col-span-2 space-y-4">
            {/* Scope Filter Bar */}
            <div className="flex items-center gap-2 mb-2">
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
                <span>My Forms {formScope === "MINE" ? `(${forms.length})` : ""}</span>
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
                <span>Official Templates {formScope === "TEMPLATES" ? `(${forms.length})` : ""}</span>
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
                  <span>All System Forms {formScope === "ALL" ? `(${forms.length})` : ""}</span>
                </button>
              )}
            </div>

            {loading ? (
              <div className="py-12 text-center text-muted-foreground">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" />
                <p className="text-xs">Loading forms...</p>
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
                    ? "Your account workspace is completely isolated. Any form you create belongs strictly to your account. Click below to author your first evaluation template!"
                    : "There are currently no public form templates."}
                </p>
                {formScope === "MINE" && (
                  <button
                    onClick={() => setShowCreateModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Evaluation Form</span>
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
                      onClick={() => handleInspectForm(form.id)}
                      className={`bg-card rounded-2xl border p-5 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        isSelected
                          ? "border-blue-600 ring-1 ring-blue-600/30 shadow-md"
                          : "border-border hover:border-blue-500/50"
                      }`}
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs px-2 py-0.5 rounded bg-muted font-semibold text-foreground">
                            {form.code} v{form.version}
                          </span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                              form.status === "PUBLISHED"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400"
                                : form.status === "DRAFT"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400"
                                : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-400"
                            }`}
                          >
                            {form.status}
                          </span>
                          {isOwner ? (
                            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 font-semibold text-[10px] flex items-center gap-1">
                              <UserIcon className="w-3 h-3" />
                              <span>Created by You ({user?.full_name || "Sorn Tola"})</span>
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 font-medium text-[10px]">
                              By: {form.created_by_name || "System"}
                            </span>
                          )}
                          <span className="text-xs text-muted-foreground">Type: {form.type_name}</span>
                        </div>
                        <h3 className="font-bold text-foreground text-base tracking-tight truncate">
                          {form.name}
                        </h3>
                        <p className="text-xs text-muted-foreground line-clamp-1">
                          {form.description || "Evaluation form template for performance appraisal."}
                        </p>
                        <div className="flex items-center gap-4 text-xs text-muted-foreground pt-1">
                          <span><strong>{form.sections_count}</strong> sections</span>
                          <span><strong>{form.questions_count}</strong> questions</span>
                          <span>Total Weight: <strong>{form.total_weight}%</strong></span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTogglePublish(form);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            form.status === "PUBLISHED"
                              ? "bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/40"
                              : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
                          }`}
                          title={form.status === "PUBLISHED" ? "Set form to Draft" : "Publish form for responses"}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{form.status === "PUBLISHED" ? "Unpublish" : "Publish"}</span>
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setShareModalForm(form);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-900/40 text-xs font-semibold transition-colors"
                          title="Serve Form to Guests and Users"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Serve Form</span>
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            window.location.href = `/reports?form_id=${form.id}`;
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/40 text-xs font-semibold transition-colors"
                          title="View Form Submissions & Analytics Report"
                        >
                          <BarChart2 className="w-3.5 h-3.5" />
                          <span>Report</span>
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleInspectForm(form.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent hover:bg-accent/80 text-xs font-semibold text-foreground transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600" />
                          <span>Inspect</span>
                        </button>
                        {(isOwner || isAdmin) && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteForm(form.id, form.name);
                            }}
                            className="p-1.5 rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 transition-colors"
                            title="Delete Form"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
            )}
          </div>

          {/* Right Column: Form Inspector Pane */}
          <div className="bg-card rounded-2xl border border-border p-5 space-y-4 flex flex-col h-fit sticky top-20">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>Form Structure Inspector</span>
              </h3>
              {selectedFormDetail && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => window.open(`/serve/forms/${selectedFormDetail.id}`, "_blank")}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border text-foreground text-xs font-medium hover:bg-accent transition-colors"
                    title="Open live runner in new tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                    <span>Live Runner</span>
                  </button>
                  <button
                    onClick={() => setShowAddSectionModal(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Section</span>
                  </button>
                </div>
              )}
            </div>

            {detailLoading ? (
              <div className="py-16 text-center text-muted-foreground">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" />
                <p className="text-xs">Loading sections and questions...</p>
              </div>
            ) : selectedFormDetail ? (
              <div className="space-y-4 text-xs">
                <div className="p-3 rounded-xl bg-muted/60 border border-border space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-foreground">
                      {selectedFormDetail.name}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                      {selectedFormDetail.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Code: <strong className="text-foreground">{selectedFormDetail.code}</strong> • Type: <strong className="text-foreground">{selectedFormDetail.type_name}</strong> • Total Weight: <strong className="text-foreground">{selectedFormDetail.total_weight}%</strong>
                  </p>
                </div>

                <div className="space-y-3 max-h-[550px] overflow-y-auto pr-1">
                  {selectedFormDetail.sections?.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground border border-dashed border-border rounded-xl p-4">
                      <p className="mb-2">No sections defined yet.</p>
                      <button
                        onClick={() => setShowAddSectionModal(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add First Section</span>
                      </button>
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
                              Section {idx + 1}: {sec.title}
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
                            <button
                              onClick={() => openAddQuestionModal(sec.id)}
                              className="p-1 rounded hover:bg-accent text-blue-600"
                              title="Add Question to Section"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteSection(sec.id, sec.title)}
                              className="p-1 rounded hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 text-muted-foreground"
                              title="Delete Section"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Questions list */}
                        <div className="space-y-2 pl-2.5 border-l-2 border-border">
                          {sec.questions?.length === 0 ? (
                            <div className="flex items-center justify-between py-1">
                              <p className="text-[11px] text-muted-foreground italic">
                                No questions in this section yet.
                              </p>
                              <button
                                type="button"
                                onClick={() => openAddQuestionModal(sec.id)}
                                className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline font-semibold"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add Question</span>
                              </button>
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
                                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground pt-0.5 flex-wrap">
                                    <span className="px-1.5 py-0.5 rounded bg-muted font-mono font-medium">
                                      {q.question_type}
                                    </span>
                                    <span>Weight: {q.weight}%</span>
                                    {q.is_required && (
                                      <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                        Required
                                      </span>
                                    )}
                                  </div>
                                  {q.options && q.options.length > 0 && (
                                    <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
                                      {q.options.map((opt) => (
                                        <span
                                          key={opt.id}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-[10px] text-muted-foreground border border-border/80"
                                        >
                                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></span>
                                          <span className="font-medium text-foreground">{opt.label}</span>
                                          {opt.label_km && (
                                            <span className="text-muted-foreground font-khmer">({opt.label_km})</span>
                                          )}
                                          {opt.score_value !== undefined && opt.score_value !== null && (
                                            <span className="text-blue-600 dark:text-blue-400 font-semibold">({opt.score_value} pts)</span>
                                          )}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <button
                                  onClick={() => handleDeleteQuestion(q.id)}
                                  className="p-1 rounded hover:bg-red-50 hover:text-red-600 text-muted-foreground opacity-60 group-hover:opacity-100 transition-opacity"
                                  title="Delete Question"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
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
                <p className="text-xs">Select a form to inspect sections, questions, and weights.</p>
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
                  Code: {scale.code} • Range: {scale.min_value} to {scale.max_value}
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
                <h3 className="text-lg font-bold text-foreground">Create Evaluation Form</h3>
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
                    Form Code <span className="text-red-500">*</span>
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
                    Evaluation Type <span className="text-red-500">*</span>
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
                  Form Title <span className="text-red-500">*</span>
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
                    Default Rating Scale
                  </label>
                  <select
                    value={formScaleId}
                    onChange={(e) => setFormScaleId(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">None / Custom per question</option>
                    {(Array.isArray(scales) ? scales : []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.min_value}-{s.max_value})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    Total Weight (%)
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
                <label className="font-semibold text-foreground block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Form objectives, evaluation guidelines, and criteria..."
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/40 flex items-start gap-2.5">
                <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                <p className="text-[11px] text-blue-700 dark:text-blue-300">
                  New forms are initialized clean in <strong>DRAFT</strong> status without any default questions. You can add your custom sections and questions freely.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground hover:bg-accent transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Template</span>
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
                Add Section to {selectedFormDetail.name}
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
                  Section Title (English) <span className="text-red-500">*</span>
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
                  Section Title (Khmer ភាសាខ្មែរ)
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
                <label className="font-semibold text-foreground block mb-1">Section Weight (%)</label>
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
                <label className="font-semibold text-foreground block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={sectionDescription}
                  onChange={(e) => setSectionDescription(e.target.value)}
                  placeholder="Section guidance for evaluators..."
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddSectionModal(false)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground hover:bg-accent transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Add Section</span>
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
              <h3 className="text-base font-bold text-foreground">Add Question</h3>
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
                  Question Text (English) <span className="text-red-500">*</span>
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
                  Question Text (Khmer ភាសាខ្មែរ)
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
                  <label className="font-semibold text-foreground block mb-1">Question Type</label>
                  <select
                    value={questionType}
                    onChange={(e) => handleQuestionTypeChange(e.target.value)}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="RATING">Rating Scale</option>
                    <option value="TEXT">Open Text</option>
                    <option value="BOOLEAN">Yes / No</option>
                    <option value="SINGLE_CHOICE">Single Choice</option>
                    <option value="MULTI_CHOICE">Multiple Choice</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">Question Weight (%)</label>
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
                  <label className="font-semibold text-foreground block mb-1">Rating Scale</label>
                  <select
                    value={questionScaleId}
                    onChange={(e) => setQuestionScaleId(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">Use Form Default Scale</option>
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
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono text-[10px] font-semibold">
                          {questionOptions.length} {t("choices", "ជម្រើស")}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Add choices for respondents to select. Set optional Khmer translation and point values.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddOption}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Option</span>
                    </button>
                  </div>

                  {/* Quick Presets */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[11px]">
                    <span className="text-muted-foreground font-medium">Quick Presets:</span>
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
                      Yes / No / Unsure
                    </button>
                    <button
                      type="button"
                      onClick={() => applyOptionPreset("satisfaction")}
                      className="px-2 py-0.5 rounded-lg bg-card border border-border hover:border-blue-500 text-foreground transition-colors font-medium text-[11px]"
                    >
                      5-Level Agreement
                    </button>
                    <button
                      type="button"
                      onClick={() => applyOptionPreset("rating4")}
                      className="px-2 py-0.5 rounded-lg bg-card border border-border hover:border-blue-500 text-foreground transition-colors font-medium text-[11px]"
                    >
                      Performance (4-Level)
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
                          <span className="w-5 h-5 rounded-full bg-blue-600/10 text-blue-600 text-[10px] font-bold flex items-center justify-center shrink-0">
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
                                placeholder="Points"
                                title="Score value in points"
                                className="w-full px-2 py-1.5 bg-muted/50 border border-border rounded-lg text-foreground text-xs text-center font-mono focus:outline-none focus:ring-1 focus:ring-blue-600"
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveOption(idx)}
                            disabled={questionOptions.length <= 1}
                            className="p-1.5 rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                            title="Delete Option"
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
                <label className="font-semibold text-foreground block mb-1">Competency Link</label>
                <select
                  value={questionCompetencyId}
                  onChange={(e) => setQuestionCompetencyId(e.target.value ? Number(e.target.value) : "")}
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">None (General Question)</option>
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
                  <span className="font-medium text-foreground">Required Question</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={questionScored}
                    onChange={(e) => setQuestionScored(e.target.checked)}
                    className="rounded border-border text-blue-600 focus:ring-blue-600"
                  />
                  <span className="font-medium text-foreground">Include in Scoring</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddQuestionModal(false)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground hover:bg-accent transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Add Question</span>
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
                  <h3 className="font-bold text-foreground text-base">Serve Evaluation Form</h3>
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
                  <span>Available for Guests & Authenticated Users</span>
                </p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  This public runner link allows anyone to complete the evaluation. Guests do not need to sign in; logged-in users have responses automatically tied to their profile.
                </p>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1.5">
                  Public Shareable URL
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
                      toast.success("Public link copied to clipboard!");
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition-colors shadow-sm"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border/80 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground text-xs">
                    Status:{" "}
                    <strong
                      className={
                        shareModalForm.status === "PUBLISHED"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }
                    >
                      {shareModalForm.status}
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
                  <span>Open Live Form Runner</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
