"use client";

import React, { useState, useEffect } from "react";
import {
  RotateCw,
  Plus,
  Play,
  Calculator,
  Send,
  Calendar,
  Layers,
  CheckCircle2,
  AlertCircle,
  EyeOff,
  Users,
  Award,
  ChevronRight,
  Loader2,
  X,
  Archive,
} from "lucide-react";
import { toast } from "sonner";

interface Cycle {
  id: number;
  code: string;
  name: string;
  description: string;
  evaluation_type_id: number;
  type_name: string;
  period_id: number;
  period_name: string;
  start_date: string;
  end_date: string;
  self_review_deadline: string | null;
  evaluator_deadline: string | null;
  calibration_deadline: string | null;
  result_release_date: string | null;
  status: string;
  is_anonymous: boolean;
  created_by_name: string;
  assignments_count: number;
  results_count: number;
}

interface Period {
  id: number;
  code: string;
  name: string;
}

interface EvalType {
  id: number;
  code: string;
  name: string;
}

export default function CyclesScopePage() {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [types, setTypes] = useState<EvalType[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [actionLoading, setActionLoading] = useState<number | null>(null);

  // Form state
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [typeId, setTypeId] = useState<number | "">("");
  const [periodId, setPeriodId] = useState<number | "">("");
  const [startDate, setStartDate] = useState("2026-09-01");
  const [endDate, setEndDate] = useState("2027-06-30");
  const [selfDeadline, setSelfDeadline] = useState("2026-11-15");
  const [evalDeadline, setEvalDeadline] = useState("2026-12-01");
  const [calibDeadline, setCalibDeadline] = useState("2026-12-15");
  const [releaseDate, setReleaseDate] = useState("2027-01-05");
  const [isAnonymous, setIsAnonymous] = useState(false);

  const fetchCycles = async () => {
    try {
      const res = await fetch("/api/proxy/v1/cycles/");
      if (res.ok) {
        const data = await res.json();
        setCycles(Array.isArray(data) ? data : (Array.isArray(data?.results) ? data.results : []));
      }
    } catch {
      toast.error("Failed to load evaluation cycles");
    } finally {
      setLoading(false);
    }
  };

  const fetchLookups = async () => {
    try {
      const [pRes, tRes] = await Promise.all([
        fetch("/api/proxy/v1/academic-periods/"),
        fetch("/api/proxy/v1/evaluation-types/")
      ]);
      if (pRes.ok) {
        const pData = await pRes.json();
        setPeriods(Array.isArray(pData) ? pData : (Array.isArray(pData?.results) ? pData.results : []));
      }
      if (tRes.ok) {
        const tData = await tRes.json();
        setTypes(Array.isArray(tData) ? tData : (Array.isArray(tData?.results) ? tData.results : []));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchCycles();
    fetchLookups();
  }, []);

  const handleCreateCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/proxy/v1/cycles/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          description: description.trim() || null,
          evaluation_type_id: typeId ? Number(typeId) : undefined,
          period_id: periodId ? Number(periodId) : null,
          start_date: startDate,
          end_date: endDate,
          self_review_deadline: selfDeadline || null,
          evaluator_deadline: evalDeadline || null,
          calibration_deadline: calibDeadline || null,
          result_release_date: releaseDate || null,
          status: "DRAFT",
          is_anonymous: isAnonymous,
        }),
      });
      if (res.ok) {
        toast.success("Evaluation cycle created successfully");
        setShowCreateModal(false);
        setCode("");
        setName("");
        setDescription("");
        fetchCycles();
      } else {
        const err = await res.json();
        toast.error(err.error || err.detail || "Failed to create cycle");
      }
    } catch {
      toast.error("Network error creating cycle");
    }
  };

  const handleGenerateAssignments = async (id: number) => {
    setActionLoading(id);
    try {
      const res = await fetch(`/api/proxy/v1/cycles/${id}/generate-assignments/`, {
        method: "POST"
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message);
        fetchCycles();
      } else {
        toast.error(data.error || "Assignment generation failed");
      }
    } catch {
      toast.error("Error executing PL/SQL generate_assignments");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCalculateResults = async (id: number) => {
    setActionLoading(id);
    try {
      const res = await fetch(`/api/proxy/v1/cycles/${id}/calculate-results/`, {
        method: "POST"
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message);
        fetchCycles();
      } else {
        toast.error(data.error || "Scoring calculation failed");
      }
    } catch {
      toast.error("Error executing PL/SQL calculate_results");
    } finally {
      setActionLoading(null);
    }
  };

  const handlePublishResults = async (id: number) => {
    setActionLoading(id);
    try {
      const res = await fetch(`/api/proxy/v1/cycles/${id}/publish-results/`, {
        method: "POST"
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message);
        fetchCycles();
      } else {
        toast.error(data.error || "Publishing failed");
      }
    } catch {
      toast.error("Error executing PL/SQL publish_results");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCloseCycle = async (cycleId: number) => {
    if (!confirm("Are you sure you want to close/archive this evaluation cycle? It will become read-only.")) return;
    setActionLoading(cycleId);
    try {
      const res = await fetch(`/api/proxy/v1/cycles/${cycleId}/close/`, {
        method: "POST"
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message);
        fetchCycles();
      } else {
        toast.error(data.error || data.detail || "Failed to close cycle");
      }
    } catch {
      toast.error("Error closing evaluation cycle");
    } finally {
      setActionLoading(null);
    }
  };

  const filteredCycles = cycles.filter((c) => {
    if (statusFilter === "ALL") return true;
    if (statusFilter === "ACTIVE") return c.status === "ACTIVE" || c.status === "OPEN";
    return c.status === statusFilter;
  });

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Evaluation Cycles & Scope
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
              Oracle Engine
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage annual performance reviews, 360 feedback, automated assignment generation, and results scoring.
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>New Evaluation Cycle</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 overflow-x-auto">
        {["ALL", "ACTIVE", "DRAFT", "CALIBRATION", "PUBLISHED", "CLOSED"].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              statusFilter === s
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Cycles List */}
      {loading ? (
        <div className="py-20 text-center flex flex-col items-center justify-center text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-3" />
          <p className="text-sm">Loading cycles from Oracle Database...</p>
        </div>
      ) : filteredCycles.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <RotateCw className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">No evaluation cycles found</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Get started by creating your first annual performance review or course evaluation cycle.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {(Array.isArray(filteredCycles) ? filteredCycles : []).map((cycle) => (
            <div
              key={cycle.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 hover:border-slate-300 dark:hover:border-slate-700 transition-all"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-3 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                      {cycle.code}
                    </span>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                        cycle.status === "ACTIVE" || cycle.status === "OPEN"
                          ? "bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-400"
                          : cycle.status === "PUBLISHED"
                          ? "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400"
                          : cycle.status === "CALIBRATION"
                          ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400"
                          : cycle.status === "CLOSED"
                          ? "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {cycle.status}
                    </span>
                    {cycle.is_anonymous && (
                      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-medium">
                        <EyeOff className="w-3 h-3" />
                        Anonymous
                      </span>
                    )}
                    <span className="text-xs text-slate-500">
                      Type: <strong className="text-slate-700 dark:text-slate-300">{cycle.type_name}</strong>
                    </span>
                  </div>

                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">{cycle.name}</h2>
                    {cycle.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {cycle.description}
                      </p>
                    )}
                  </div>

                  {/* Milestones */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs text-slate-600 dark:text-slate-400">
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Duration</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {cycle.start_date} ~ {cycle.end_date}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Evaluator Due</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {cycle.evaluator_deadline || "Not set"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Calibration</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {cycle.calibration_deadline || "Not set"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Results Release</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {cycle.result_release_date || "Not set"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Metrics & Workflow Trigger Actions */}
                <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-4 border-t lg:border-t-0 pt-4 lg:pt-0 border-slate-100 dark:border-slate-800 shrink-0">
                  <div className="flex items-center gap-4 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <Users className="w-4 h-4 text-slate-400" />
                      <span><strong>{cycle.assignments_count}</strong> assignments</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <Award className="w-4 h-4 text-slate-400" />
                      <span><strong>{cycle.results_count}</strong> results</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => handleGenerateAssignments(cycle.id)}
                      disabled={actionLoading === cycle.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors disabled:opacity-50"
                      title="Run Oracle PKG_EVALUATION.generate_assignments"
                    >
                      {actionLoading === cycle.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 text-blue-600" />}
                      <span>Assign</span>
                    </button>

                    <button
                      onClick={() => handleCalculateResults(cycle.id)}
                      disabled={actionLoading === cycle.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-semibold transition-colors disabled:opacity-50"
                      title="Run Oracle PKG_EVALUATION.calculate_results"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>Calculate</span>
                    </button>

                    {cycle.status !== "PUBLISHED" && cycle.status !== "CLOSED" && (
                      <button
                        onClick={() => handlePublishResults(cycle.id)}
                        disabled={actionLoading === cycle.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                        title="Run Oracle PKG_EVALUATION.publish_results"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Publish</span>
                      </button>
                    )}

                    {cycle.status === "PUBLISHED" && (
                      <button
                        onClick={() => handleCloseCycle(cycle.id)}
                        disabled={actionLoading === cycle.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold transition-colors disabled:opacity-50 shadow-xs"
                        title="Archive and close completed cycle"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archive</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Cycle Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Create Evaluation Cycle</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCycle} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Cycle Code</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. PERF-2027"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Evaluation Type</label>
                  <select
                    required
                    value={typeId}
                    onChange={(e) => setTypeId(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  >
                    <option value="">Select type...</option>
                    {(Array.isArray(types) ? types : []).map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Cycle Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Annual Staff Evaluation 2026-2027"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Academic Period</label>
                <select
                  value={periodId}
                  onChange={(e) => setPeriodId(e.target.value ? Number(e.target.value) : "")}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                >
                  <option value="">None / Optional</option>
                  {(Array.isArray(periods) ? periods : []).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Evaluator Deadline</label>
                  <input
                    type="date"
                    value={evalDeadline}
                    onChange={(e) => setEvalDeadline(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Calibration Deadline</label>
                  <input
                    type="date"
                    value={calibDeadline}
                    onChange={(e) => setCalibDeadline(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="anonymousCheck"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="rounded text-blue-600"
                />
                <label htmlFor="anonymousCheck" className="text-slate-700 dark:text-slate-300 font-medium">
                  Enforce Anonymous Peer & Subordinate Evaluation
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium"
                >
                  Create Cycle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
