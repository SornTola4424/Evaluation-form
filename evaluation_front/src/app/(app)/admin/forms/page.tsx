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
  FileText,
  Star,
  Loader2,
  X
} from "lucide-react";
import { toast } from "sonner";

interface FormItem {
  id: number;
  code: string;
  version: number;
  name: string;
  description: string;
  type_name: string;
  total_weight: string;
  status: string;
  sections_count: number;
  questions_count: number;
}

interface Competency {
  id: number;
  code: string;
  name: string;
  name_km: string;
  category: string;
  description: string;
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
    label_km: string;
  }>;
}

export default function FormsBuilderPage() {
  const [activeTab, setActiveTab] = useState<"FORMS" | "COMPETENCIES" | "SCALES">("FORMS");
  const [forms, setForms] = useState<FormItem[]>([]);
  const [competencies, setCompetencies] = useState<Competency[]>([]);
  const [scales, setScales] = useState<Scale[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFormDetail, setSelectedFormDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Form creation state
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [totalWeight, setTotalWeight] = useState("100.00");

  const loadData = async () => {
    try {
      const [fRes, cRes, sRes] = await Promise.all([
        fetch("/api/proxy/v1/forms/"),
        fetch("/api/proxy/v1/competencies/"),
        fetch("/api/proxy/v1/rating-scales/")
      ]);
      if (fRes.ok) setForms(await fRes.json());
      if (cRes.ok) setCompetencies(await cRes.json());
      if (sRes.ok) setScales(await sRes.json());
    } catch {
      toast.error("Failed to load forms data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleInspectForm = async (id: number) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/proxy/v1/forms/${id}/`);
      if (res.ok) {
        setSelectedFormDetail(await res.json());
      }
    } catch {
      toast.error("Failed to load form details");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/proxy/v1/forms/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          version: 1,
          name,
          description,
          evaluation_type: 1, // default type
          total_weight: totalWeight,
          status: "DRAFT"
        }),
      });
      if (res.ok) {
        toast.success("Evaluation form created successfully");
        setShowCreateModal(false);
        loadData();
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to create form");
      }
    } catch {
      toast.error("Error creating form");
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Evaluation Forms & Question Bank
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
              Template Builder
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Build multi-section evaluation forms, assign competency metrics, and manage Likert rating scales.
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>New Form Template</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab("FORMS")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "FORMS"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Form Templates ({forms.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("COMPETENCIES")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "COMPETENCIES"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Star className="w-4 h-4" />
          <span>Competency Bank ({competencies.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("SCALES")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "SCALES"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Rating Scales ({scales.length})</span>
        </button>
      </div>

      {/* Tab 1: Form Templates */}
      {activeTab === "FORMS" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            {forms.map((form) => (
              <div
                key={form.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 hover:border-blue-500/50 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-300">
                      {form.code} v{form.version}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-400">
                      {form.status}
                    </span>
                    <span className="text-xs text-slate-400">Type: {form.type_name}</span>
                  </div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">{form.name}</h3>
                  <p className="text-xs text-slate-500 line-clamp-1">{form.description}</p>
                  <div className="flex items-center gap-4 text-xs text-slate-500 pt-1">
                    <span><strong>{form.sections_count}</strong> sections</span>
                    <span><strong>{form.questions_count}</strong> questions</span>
                    <span>Total Weight: <strong>{form.total_weight}%</strong></span>
                  </div>
                </div>

                <button
                  onClick={() => handleInspectForm(form.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview</span>
                </button>
              </div>
            ))}
          </div>

          {/* Form Inspector Pane */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
              Form Inspector
            </h3>

            {detailLoading ? (
              <div className="py-12 text-center text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" />
                <p className="text-xs">Loading form structure...</p>
              </div>
            ) : selectedFormDetail ? (
              <div className="space-y-4 text-xs">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white block text-sm">
                    {selectedFormDetail.name}
                  </span>
                  <span className="text-slate-400">{selectedFormDetail.code} • Total Weight {selectedFormDetail.total_weight}%</span>
                </div>

                <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                  {selectedFormDetail.sections?.map((sec: any, idx: number) => (
                    <div key={sec.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800">
                      <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-slate-200">
                        <span>Section {idx + 1}: {sec.title}</span>
                        <span className="text-blue-600">{sec.weight}%</span>
                      </div>
                      <div className="mt-2 space-y-2 pl-2 border-l-2 border-slate-200 dark:border-slate-800">
                        {sec.questions?.map((q: any) => (
                          <div key={q.id} className="text-slate-600 dark:text-slate-400">
                            <p className="font-medium text-slate-800 dark:text-slate-300">{q.question_text}</p>
                            <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                              Type: {q.question_type} • Visible: {q.visible_to}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-16 text-center text-slate-400">
                <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-xs">Select a form to inspect sections, questions, and weights.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Competency Bank */}
      {activeTab === "COMPETENCIES" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {competencies.map((comp) => (
            <div
              key={comp.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold">
                  {comp.code}
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-medium">
                  {comp.category}
                </span>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">{comp.name}</h3>
                {comp.name_km && <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">{comp.name_km}</p>}
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">{comp.description || "Core organizational competency metric evaluated across reviews."}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Rating Scales */}
      {activeTab === "SCALES" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {scales.map((scale) => (
            <div
              key={scale.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">{scale.name}</h3>
                  <span className="text-xs text-slate-400 font-mono">Code: {scale.code} • Range: {scale.min_value} to {scale.max_value}</span>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                {scale.levels?.map((lvl) => (
                  <div
                    key={lvl.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs">
                        {lvl.level_value}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{lvl.label}</span>
                    </div>
                    {lvl.label_km && (
                      <span className="text-slate-500 font-medium">{lvl.label_km}</span>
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
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Create Evaluation Form</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateForm} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Form Code</label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="e.g. FORM-360-MGMT"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Form Title</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. 360 Leadership & Performance Review"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Form purpose and guidelines..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium"
                >
                  Create Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
