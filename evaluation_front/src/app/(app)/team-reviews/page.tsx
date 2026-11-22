"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Users,
  CheckCircle2,
  Clock,
  Award,
  ChevronRight,
  ThumbsUp,
  FileText,
  AlertCircle,
  Loader2,
  Send
} from "lucide-react";
import { toast } from "sonner";

interface TeamAssignment {
  id: number;
  cycle_name: string;
  evaluatee_id: number;
  evaluatee_name: string;
  evaluatee_email: string;
  evaluatee_department: string;
  evaluator_name: string;
  relationship_type: string;
  due_date: string;
  status: string;
  evaluation_id: number | null;
  evaluation_status: string;
}

interface TeamResult {
  id: number;
  cycle_name: string;
  evaluatee_id: number;
  evaluatee_name: string;
  calculated_score: string;
  calibrated_score: string | null;
  final_score: string;
  final_grade: string;
  color_hex: string;
  status: string;
  published_at: string | null;
}

export default function TeamReviewsPage() {
  const [assignments, setAssignments] = useState<TeamAssignment[]>([]);
  const [results, setResults] = useState<TeamResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"ASSIGNMENTS" | "RESULTS">("ASSIGNMENTS");
  const [approvingId, setApprovingId] = useState<number | null>(null);

  const loadData = async () => {
    try {
      const [aRes, rRes] = await Promise.all([
        fetch("/api/proxy/v1/evaluations/team/"),
        fetch("/api/proxy/v1/results/team/")
      ]);
      if (aRes.ok) setAssignments(await aRes.json());
      if (rRes.ok) setResults(await rRes.json());
    } catch {
      toast.error("Failed to load team evaluation data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleApproveResult = async (resultId: number) => {
    setApprovingId(resultId);
    try {
      const res = await fetch(`/api/proxy/v1/results/${resultId}/approve/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: "Approved during manager review" })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message);
        loadData();
      } else {
        toast.error(data.error || "Approval failed");
      }
    } catch {
      toast.error("Error approving result");
    } finally {
      setApprovingId(null);
    }
  };

  // Metrics
  const pendingCount = assignments.filter((a) => a.status === "PENDING" || a.evaluation_status === "DRAFT").length;
  const completedCount = assignments.filter((a) => a.status === "COMPLETED" || a.evaluation_status === "SUBMITTED").length;
  const avgScore = results.length
    ? (results.reduce((acc, r) => acc + parseFloat(r.final_score || "0"), 0) / results.length).toFixed(2)
    : "N/A";

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Team Reviews & Performance Approvals
          </h1>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
            Manager Hub
          </span>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Review subordinates' evaluation progress, complete manager assessments, and approve final scoring workflows.
        </p>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-medium text-slate-500">Team Reviews</span>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{assignments.length}</h3>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-medium text-slate-500">Pending Actions</span>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{pendingCount}</h3>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-green-50 dark:bg-green-950/50 text-green-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-medium text-slate-500">Submitted</span>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{completedCount}</h3>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 flex items-center justify-center shrink-0">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-medium text-slate-500">Team Avg Score</span>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{avgScore}</h3>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab("ASSIGNMENTS")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "ASSIGNMENTS"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Team Assignments ({assignments.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("RESULTS")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "RESULTS"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Award className="w-4 h-4" />
          <span>Results & Approvals ({results.length})</span>
        </button>
      </div>

      {/* Content */}
      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
          <p className="text-sm">Loading team reviews...</p>
        </div>
      ) : activeTab === "ASSIGNMENTS" ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-400 border-b border-slate-200 dark:border-slate-800 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Cycle</th>
                  <th className="py-3 px-4">Relationship</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {assignments.map((asg) => (
                  <tr key={asg.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/40">
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 dark:text-white block">{asg.evaluatee_name}</span>
                      <span className="text-[11px] text-slate-400">{asg.evaluatee_department}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-medium">{asg.cycle_name}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                        {asg.relationship_type}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500">{asg.due_date}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          asg.evaluation_status === "SUBMITTED"
                            ? "bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-400"
                            : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400"
                        }`}
                      >
                        {asg.evaluation_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {asg.evaluation_id && (
                        <Link
                          href={`/my-evaluations/${asg.evaluation_id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium"
                        >
                          <span>Review</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-400 border-b border-slate-200 dark:border-slate-800 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Cycle</th>
                  <th className="py-3 px-4">Calculated Score</th>
                  <th className="py-3 px-4">Final Score & Grade</th>
                  <th className="py-3 px-4">Workflow Status</th>
                  <th className="py-3 px-4 text-right">Approval Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.map((res) => (
                  <tr key={res.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/40">
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{res.evaluatee_name}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{res.cycle_name}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-700 dark:text-slate-300">
                      {res.calculated_score}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{res.final_score}</span>
                        <span
                          className="px-2 py-0.5 rounded text-[11px] font-bold text-white shadow-xs"
                          style={{ backgroundColor: res.color_hex }}
                        >
                          Grade {res.final_grade}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {res.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {res.status !== "APPROVED" && res.status !== "PUBLISHED" ? (
                        <button
                          onClick={() => handleApproveResult(res.id)}
                          disabled={approvingId === res.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white font-medium text-xs disabled:opacity-50"
                        >
                          {approvingId === res.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ThumbsUp className="w-3.5 h-3.5" />}
                          <span>Approve</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-green-600 font-semibold text-xs">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approved
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
