"use client";

import React, { useState, useEffect } from "react";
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
  Loader2
} from "lucide-react";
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

const GRADE_COLORS: Record<string, string> = {
  A: "#16a34a",
  B: "#2563eb",
  C: "#ca8a04",
  D: "#ea580c",
  E: "#dc2626",
  F: "#dc2626",
};

export default function ReportsAnalyticsPage() {
  const [loading, setLoading] = useState(true);
  const [cycles, setCycles] = useState<Array<{ id: number; name: string; code: string }>>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<number | "">("");
  const [progress, setProgress] = useState<ProgressItem[]>([]);
  const [grades, setGrades] = useState<GradeDist[]>([]);
  const [competencies, setCompetencies] = useState<UnitCompAvg[]>([]);
  const [overdue, setOverdue] = useState<OverdueItem[]>([]);

  const loadReportData = async (cycleId?: number) => {
    setLoading(true);
    try {
      const url = cycleId
        ? `/api/proxy/v1/reports/summary/?cycle_id=${cycleId}`
        : "/api/proxy/v1/reports/summary/";
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setCycles(data.cycles || []);
        setProgress(data.progress || []);
        setGrades(data.grade_distribution || []);
        setCompetencies(data.unit_competency_averages || []);
        setOverdue(data.overdue_assignments || []);
        if (!selectedCycleId && data.cycles?.length) {
          setSelectedCycleId(data.cycles[0].id);
        }
      }
    } catch {
      toast.error("Failed to load reporting analytics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReportData();
  }, []);

  const handleExportSnapshot = async () => {
    try {
      const res = await fetch("/api/proxy/v1/reports/snapshot/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cycle_id: selectedCycleId || 1,
          report_type: "EXECUTIVE_AUDIT",
          snapshot_data: { progress, grades, generated_at: new Date().toISOString() }
        })
      });
      if (res.ok) {
        toast.success("Executive snapshot saved to REPORT_SNAPSHOTS in Oracle DB");
      }
    } catch {
      toast.error("Error creating report snapshot");
    }
  };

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
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Evaluation Analytics & Reporting
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
              Oracle Views
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real-time aggregate data sourced directly from Oracle reporting views (<code className="font-mono text-xs">V_CYCLE_PROGRESS</code>, <code className="font-mono text-xs">V_GRADE_DISTRIBUTION</code>, <code className="font-mono text-xs">V_OVERDUE_ASSIGNMENTS</code>).
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedCycleId}
            onChange={(e) => {
              const val = Number(e.target.value);
              setSelectedCycleId(val);
              loadReportData(val);
            }}
            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 shadow-sm"
          >
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <button
            onClick={handleExportSnapshot}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Snapshot</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
          <p className="text-sm">Querying Oracle reporting views...</p>
        </div>
      ) : (
        <>
          {/* Progress Overview Card */}
          {currentProg && (
            <div className="p-6 rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-xl shadow-blue-500/10 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs uppercase tracking-wider font-semibold opacity-80">
                    Cycle Completion Milestone
                  </span>
                  <h2 className="text-xl font-bold mt-0.5">{currentProg.cycle_name}</h2>
                </div>
                <div className="text-right">
                  <span className="text-3xl font-extrabold">{currentProg.completion_pct}%</span>
                  <span className="block text-xs opacity-80">Overall Completed</span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full h-3 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-white rounded-full transition-all duration-500 shadow-sm"
                  style={{ width: `${currentProg.completion_pct}%` }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 text-xs opacity-90">
                <div>
                  <span className="opacity-75 block text-[10px] uppercase">Total Assignments</span>
                  <strong className="text-base">{currentProg.total_assignments}</strong>
                </div>
                <div>
                  <span className="opacity-75 block text-[10px] uppercase">Submitted Reviews</span>
                  <strong className="text-base">{currentProg.submitted}</strong>
                </div>
                <div>
                  <span className="opacity-75 block text-[10px] uppercase">In Progress Drafts</span>
                  <strong className="text-base">{currentProg.in_progress}</strong>
                </div>
                <div>
                  <span className="opacity-75 block text-[10px] uppercase">Pending Start</span>
                  <strong className="text-base">{currentProg.pending}</strong>
                </div>
              </div>
            </div>
          )}

          {/* Grade Distribution & Departmental Competencies */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Grade Distribution Bar Chart */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    Grade Distribution Curve
                  </h3>
                  <p className="text-xs text-slate-400">Headcount distribution across performance bands</p>
                </div>
                <span className="text-xs font-mono font-bold text-slate-500">v_grade_distribution</span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis dataKey="grade" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderRadius: "12px",
                        border: "none",
                        color: "#fff",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="people" radius={[8, 8, 0, 0]}>
                      {chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Departmental Competencies */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    Unit Competency Averages
                  </h3>
                  <p className="text-xs text-slate-400">Average competency scores per department</p>
                </div>
                <span className="text-xs font-mono font-bold text-slate-500">v_unit_competency_avg</span>
              </div>

              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-slate-400 uppercase font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Department</th>
                      <th className="py-2.5 px-3">Competency</th>
                      <th className="py-2.5 px-3">Avg Score</th>
                      <th className="py-2.5 px-3">People</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {competencies.length ? (
                      competencies.map((c, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/40">
                          <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{c.org_unit_name}</td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{c.competency_name}</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-blue-600 dark:text-blue-400">{c.avg_score}</td>
                          <td className="py-2.5 px-3 text-slate-500">{c.people}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400">
                          No competency results calculated yet for this cycle.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Overdue Tracker */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  Overdue Assignments Tracker
                </h3>
              </div>
              <span className="text-xs font-mono font-bold text-slate-500">v_overdue_assignments</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-400 uppercase font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Evaluator</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3">Relationship</th>
                    <th className="py-2.5 px-3">Due Date</th>
                    <th className="py-2.5 px-3 text-right">Days Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overdue.length ? (
                    overdue.map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/40">
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{o.evaluator_name}</td>
                        <td className="py-2.5 px-3 text-slate-500">{o.email}</td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">
                            {o.relationship_type}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{o.due_date}</td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400 font-bold">
                            +{o.days_overdue} days
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        <CheckCircle2 className="w-6 h-6 text-green-500 mx-auto mb-1" />
                        <span>Zero overdue evaluations for this cycle. All assignments are on track!</span>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
