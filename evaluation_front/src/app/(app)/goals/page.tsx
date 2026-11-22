"use client";

import React, { useState, useEffect } from "react";
import {
  Target,
  Plus,
  TrendingUp,
  CheckCircle,
  Calendar,
  Layers,
  Sparkles,
  MessageSquare,
  Clock,
  Loader2,
  X,
  Edit3
} from "lucide-react";
import { toast } from "sonner";

interface Goal {
  id: number;
  user_name: string;
  title: string;
  description: string;
  category: string;
  weight: string;
  target_date: string | null;
  progress_pct: number;
  status: string;
  updates: Array<{
    id: number;
    progress_pct: number;
    comment_text: string;
    created_at: string;
  }>;
}

interface DevPlan {
  id: number;
  evaluatee_name: string;
  cycle_name: string;
  area_for_growth: string;
  action_plan: string;
  target_date: string | null;
  status: string;
}

interface Meeting {
  id: number;
  manager_name: string;
  employee_name: string;
  meeting_date: string;
  notes: string;
  action_items: string;
  status: string;
}

export default function GoalsPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [devPlans, setDevPlans] = useState<DevPlan[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"GOALS" | "PLANS" | "1ON1">("GOALS");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState<Goal | null>(null);

  // New Goal form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Technical");
  const [weight, setWeight] = useState("20.00");
  const [targetDate, setTargetDate] = useState("2027-01-31");

  // Update progress modal state
  const [newProgress, setNewProgress] = useState(0);
  const [updateComment, setUpdateComment] = useState("");

  const loadData = async () => {
    try {
      const [gRes, pRes, mRes] = await Promise.all([
        fetch("/api/proxy/v1/goals/"),
        fetch("/api/proxy/v1/development-plans/"),
        fetch("/api/proxy/v1/meetings/")
      ]);
      if (gRes.ok) setGoals(await gRes.json());
      if (pRes.ok) setDevPlans(await pRes.json());
      if (mRes.ok) setMeetings(await mRes.json());
    } catch {
      toast.error("Failed to load goals data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/proxy/v1/goals/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          category,
          weight,
          target_date: targetDate,
          status: "IN_PROGRESS"
        }),
      });
      if (res.ok) {
        toast.success("Goal created successfully");
        setShowAddModal(false);
        setTitle("");
        setDescription("");
        loadData();
      } else {
        toast.error("Failed to create goal");
      }
    } catch {
      toast.error("Network error creating goal");
    }
  };

  const handleUpdateProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showUpdateModal) return;

    try {
      const res = await fetch(`/api/proxy/v1/goals/${showUpdateModal.id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          progress_pct: newProgress,
          comment: updateComment || "Updated milestone progress",
          status: newProgress >= 100 ? "ACHIEVED" : "IN_PROGRESS"
        }),
      });
      if (res.ok) {
        toast.success("Goal progress updated and logged to history");
        setShowUpdateModal(null);
        setUpdateComment("");
        loadData();
      } else {
        toast.error("Failed to update progress");
      }
    } catch {
      toast.error("Error updating progress");
    }
  };

  const activeGoals = goals.filter((g) => g.status !== "ACHIEVED" && g.status !== "CANCELLED");
  const achievedGoals = goals.filter((g) => g.status === "ACHIEVED");
  const avgProgress = goals.length
    ? Math.round(goals.reduce((acc, g) => acc + g.progress_pct, 0) / goals.length)
    : 0;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Goals, OKRs & Growth Plans
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
              Talent Management
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track individual performance objectives, align team OKRs, and monitor post-evaluation development milestones.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>New Goal</span>
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center shrink-0">
            <Target className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-medium text-slate-500">Active Goals</span>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{activeGoals.length}</h3>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-green-50 dark:bg-green-950/50 text-green-600 flex items-center justify-center shrink-0">
            <CheckCircle className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-medium text-slate-500">Achieved OKRs</span>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{achievedGoals.length}</h3>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-medium text-slate-500">Avg Completion</span>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{avgProgress}%</h3>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-medium text-slate-500">Growth Plans</span>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{devPlans.length}</h3>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab("GOALS")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "GOALS"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Target className="w-4 h-4" />
          <span>Active Goals & OKRs ({goals.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("PLANS")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "PLANS"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Development Plans ({devPlans.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("1ON1")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "1ON1"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>1-on-1 Check-ins ({meetings.length})</span>
        </button>
      </div>

      {/* Content */}
      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
          <p className="text-sm">Loading goals and development plans...</p>
        </div>
      ) : activeTab === "GOALS" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((goal) => (
            <div
              key={goal.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 hover:border-blue-500/50 transition-all flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                    {goal.category}
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      goal.status === "ACHIEVED"
                        ? "bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-400"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400"
                    }`}
                  >
                    {goal.status}
                  </span>
                </div>

                <h3 className="font-bold text-slate-900 dark:text-white text-base">{goal.title}</h3>
                {goal.description && (
                  <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{goal.description}</p>
                )}
              </div>

              {/* Progress Bar & Actions */}
              <div className="space-y-3 pt-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Progress</span>
                    <span className="font-bold text-slate-900 dark:text-white">{goal.progress_pct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(goal.progress_pct, 100)}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400">
                  <span>Target: {goal.target_date || "Continuous"}</span>
                  <button
                    onClick={() => {
                      setShowUpdateModal(goal);
                      setNewProgress(goal.progress_pct);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Update Progress</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : activeTab === "PLANS" ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm text-slate-900 dark:text-white">
            Personal Development & Performance Improvement Plans
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {devPlans.map((plan) => (
              <div key={plan.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">{plan.evaluatee_name}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-700 font-medium">
                    {plan.status}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Area for Growth: </span>
                  <span className="text-slate-600 dark:text-slate-400">{plan.area_for_growth}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Action Plan: </span>
                  <span className="text-slate-600 dark:text-slate-400">{plan.action_plan}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm text-slate-900 dark:text-white">
            1-on-1 Coaching & Review Check-ins
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {meetings.map((m) => (
              <div key={m.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {m.manager_name} & {m.employee_name}
                  </span>
                  <span className="text-slate-400">{m.meeting_date}</span>
                </div>
                {m.notes && <p className="text-slate-600 dark:text-slate-400">Notes: {m.notes}</p>}
                {m.action_items && (
                  <p className="text-blue-600 dark:text-blue-400 font-medium">Action Items: {m.action_items}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Goal Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Create Performance Goal</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateGoal} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Goal Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Master Oracle Cloud Infrastructure & DB Free"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Key milestones and measurable success criteria..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  >
                    <option value="Technical">Technical</option>
                    <option value="Leadership">Leadership</option>
                    <option value="Delivery">Delivery & Execution</option>
                    <option value="Innovation">Innovation</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Target Date</label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium"
                >
                  Create Goal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Progress Modal */}
      {showUpdateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Update Goal Progress</h3>
              <button onClick={() => setShowUpdateModal(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateProgress} className="space-y-4 text-xs">
              <div className="space-y-2">
                <div className="flex items-center justify-between font-bold text-sm">
                  <span>Current Completion</span>
                  <span className="text-blue-600">{newProgress}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={newProgress}
                  onChange={(e) => setNewProgress(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Status Comment</label>
                <textarea
                  rows={2}
                  required
                  value={updateComment}
                  onChange={(e) => setUpdateComment(e.target.value)}
                  placeholder="Summary of milestone achievements..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowUpdateModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium"
                >
                  Save Progress
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
