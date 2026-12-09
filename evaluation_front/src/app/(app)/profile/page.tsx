"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User,
  Mail,
  Phone,
  Briefcase,
  Building2,
  ShieldCheck,
  Key,
  Camera,
  Award,
  FileSpreadsheet,
  ClipboardList,
  BarChart3,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  ExternalLink,
  Plus,
  ArrowRight,
  Sparkles,
  Clock,
  Globe,
  Settings,
  ChevronRight,
  Star,
  MessageSquare,
  Lock,
} from "lucide-react";
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { toast } from "sonner";
import { useAuth } from "@/app/providers";
import { UserAvatar } from "@/components/ui/avatar";

interface UserDataReport {
  user: {
    id: number;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    full_name: string;
    first_name_km?: string;
    last_name_km?: string;
    phone?: string;
    gender?: string;
    date_of_birth?: string;
    user_type: string;
    status: string;
    language: string;
    timezone: string;
    employee_code?: string;
    department: string;
    position: string;
    teacher_id?: number | null;
    teacher_name?: string | null;
    manager?: { id: number; name: string; email: string } | null;
    roles: string[];
  };
  metrics: {
    average_received_score: number | null;
    total_results: number;
    total_evaluations_received: number;
    total_evaluations_given: number;
    total_forms_created: number;
  };
  evaluation_results: Array<{
    id: number;
    cycle_id: number;
    cycle_name: string;
    final_score: number | null;
    final_grade: string | null;
    rank_in_unit?: number | null;
    response_count: number;
    status: string;
    summary_comment?: string | null;
    published_at?: string | null;
    acknowledged_at?: string | null;
    competency_scores: Array<{
      competency: string;
      relationship_type: string;
      avg_score: number;
    }>;
  }>;
  competency_radar: Array<{
    competency: string;
    score: number;
    full_mark: number;
  }>;
  feedback_received: Array<{
    id: number;
    cycle_name: string;
    form_name: string;
    relationship_type: string;
    score: number | null;
    strengths?: string | null;
    improvements?: string | null;
    comment?: string | null;
    submitted_at?: string | null;
  }>;
  evaluations_given: Array<{
    id: number;
    evaluatee_name: string;
    cycle_name: string;
    form_name: string;
    score: number | null;
    submitted_at?: string | null;
  }>;
  created_forms: Array<{
    id: number;
    code: string;
    name: string;
    status: string;
    created_at?: string | null;
    total_submissions: number;
    guest_submissions: number;
    average_score: number | null;
  }>;
}

export default function ProfilePage() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<"REPORT" | "FORMS" | "EVALUATIONS" | "SETTINGS">("REPORT");
  const [reportData, setReportData] = useState<UserDataReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [avatarTimestamp, setAvatarTimestamp] = useState<number>(Date.now());

  // Personal Info Form State
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [firstNameKm, setFirstNameKm] = useState("");
  const [lastNameKm, setLastNameKm] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [teachersList, setTeachersList] = useState<Array<{ id: number; username: string; full_name: string; email: string }>>([]);
  const [language, setLanguage] = useState("en");
  const [timezone, setTimezone] = useState("Asia/Phnom_Penh");
  const [savingProfile, setSavingProfile] = useState(false);

  // Password Change Form State
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  // Avatar Upload State
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const fetchUserDataReport = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/proxy/v1/reports/user-data/");
      if (res.ok) {
        const data: UserDataReport = await res.json();
        setReportData(data);
        if (data.user) {
          setFirstName(data.user.first_name || "");
          setLastName(data.user.last_name || "");
          setFirstNameKm(data.user.first_name_km || "");
          setLastNameKm(data.user.last_name_km || "");
          setPhone(data.user.phone || "");
          setGender(data.user.gender || "");
          setDateOfBirth(data.user.date_of_birth || "");
          setTeacherId(data.user.teacher_id ? String(data.user.teacher_id) : "");
          setLanguage(data.user.language || "en");
          setTimezone(data.user.timezone || "Asia/Phnom_Penh");
        }
      } else {
        toast.error("Failed to load user data report");
      }
    } catch {
      toast.error("Network error loading profile");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const tabParam = new URLSearchParams(window.location.search).get("tab");
      if (tabParam === "SETTINGS" || tabParam === "FORMS" || tabParam === "EVALUATIONS" || tabParam === "REPORT") {
        setActiveTab(tabParam);
      }
    }
    fetchUserDataReport();
    fetch("/api/proxy/v1/teachers/")
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list)) setTeachersList(list);
      })
      .catch(() => {});
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/proxy/v1/users/me/", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
          first_name_km: firstNameKm,
          last_name_km: lastNameKm,
          phone,
          gender: gender || null,
          date_of_birth: dateOfBirth || null,
          teacher_id: teacherId ? Number(teacherId) : null,
          language,
          timezone,
        }),
      });

      if (res.ok) {
        toast.success("Profile updated successfully");
        await refreshUser();
        await fetchUserDataReport();
      } else {
        const err = await res.json();
        toast.error(err.detail || "Failed to update profile");
      }
    } catch {
      toast.error("Network error updating profile");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters");
      return;
    }

    setChangingPassword(true);
    try {
      const res = await fetch("/api/proxy/v1/auth/change-password/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          old_password: oldPassword,
          new_password: newPassword,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success("Password changed successfully");
        setOldPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        toast.error(data.detail || "Failed to change password");
      }
    } catch {
      toast.error("Network error changing password");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image file must be under 5MB");
      return;
    }

    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("avatar", file);

      const res = await fetch(`/api/proxy/v1/users/${user.id}/avatar/`, {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        toast.success("Avatar uploaded successfully");
        setAvatarTimestamp(Date.now());
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("avatar-updated"));
        }
        await refreshUser();
      } else {
        const err = await res.json();
        toast.error(err.detail || err.error || "Failed to upload avatar");
      }
    } catch {
      toast.error("Network error uploading avatar");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const copyFormLink = (formId: number) => {
    if (typeof window !== "undefined") {
      const url = `${window.location.origin}/serve/forms/${formId}`;
      navigator.clipboard.writeText(url);
      toast.success("Public form link copied to clipboard!");
    }
  };

  if (loading) {
    return (
      <div className="min-h-[500px] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-sm text-muted-foreground font-medium">Loading profile and evaluation data...</p>
      </div>
    );
  }

  const u = reportData?.user || (user as any);
  const metrics = reportData?.metrics || {
    average_received_score: null,
    total_results: 0,
    total_evaluations_received: 0,
    total_evaluations_given: 0,
    total_forms_created: 0,
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Hidden File Input for Avatar Upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleAvatarChange}
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
      />

      {/* Header Profile Card */}
      <div className="bg-card border border-border rounded-3xl p-6 sm:p-8 shadow-sm relative overflow-hidden">
        {/* Subtle decorative background gradient */}
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
          {/* Avatar and Basic User Details */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start md:items-center gap-5 text-center sm:text-left">
            <div className="relative group shrink-0">
              <UserAvatar
                key={avatarTimestamp}
                userId={u?.id}
                name={u?.full_name || u?.username}
                size={88}
                timestamp={avatarTimestamp}
                className="ring-4 ring-blue-500/20 shadow-md text-2xl font-bold"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
                className="absolute inset-0 rounded-full bg-black/50 text-white flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-[10px] font-semibold"
                title="Click to change avatar"
              >
                {uploadingAvatar ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <Camera className="w-5 h-5 mb-0.5" />
                    <span>Upload</span>
                  </>
                )}
              </button>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <h1 className="text-2xl font-bold text-foreground tracking-tight">
                  {u?.full_name || u?.username}
                </h1>
                {u?.employee_code && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-mono text-xs font-semibold">
                    {u.employee_code}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                  {u?.status || "ACTIVE"}
                </span>
              </div>

              <p className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center justify-center sm:justify-start gap-3">
                <span className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-blue-500" />
                  {u?.email}
                </span>
                {u?.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    {u.phone}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-amber-500" />
                  {u?.department || "Department"}
                </span>
                <span className="flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5 text-emerald-500" />
                  {u?.position || "Role"}
                </span>
              </p>

              {/* Roles Badges */}
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 mt-2.5">
                {u?.roles && u.roles.length > 0 ? (
                  u.roles.map((r: string) => (
                    <span
                      key={r}
                      className="px-2 py-0.5 rounded-md bg-accent text-accent-foreground text-[11px] font-medium"
                    >
                      {r}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-muted-foreground italic">Standard User</span>
                )}
              </div>
            </div>
          </div>

          {/* Quick Metrics Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full md:w-auto shrink-0">
            <div className="bg-accent/40 rounded-2xl p-3 text-center border border-border/50">
              <span className="text-[11px] text-muted-foreground font-medium block">Avg Received</span>
              <span className="text-lg font-bold text-blue-600 dark:text-blue-400">
                {metrics.average_received_score !== null ? `${metrics.average_received_score}` : "N/A"}
              </span>
            </div>
            <div className="bg-accent/40 rounded-2xl p-3 text-center border border-border/50">
              <span className="text-[11px] text-muted-foreground font-medium block">Received</span>
              <span className="text-lg font-bold text-foreground">{metrics.total_evaluations_received}</span>
            </div>
            <div className="bg-accent/40 rounded-2xl p-3 text-center border border-border/50">
              <span className="text-[11px] text-muted-foreground font-medium block">Submitted</span>
              <span className="text-lg font-bold text-foreground">{metrics.total_evaluations_given}</span>
            </div>
            <div className="bg-accent/40 rounded-2xl p-3 text-center border border-border/50">
              <span className="text-[11px] text-muted-foreground font-medium block">My Forms</span>
              <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {metrics.total_forms_created}
              </span>
            </div>
          </div>
        </div>

        {/* Action Button: Create Form */}
        <div className="mt-6 pt-5 border-t border-border flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>You can create personal or organizational evaluation forms and collect live submissions.</span>
          </div>
          <Link
            href="/admin/forms"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-sm transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create New Form</span>
          </Link>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-border pb-px overflow-x-auto">
        <button
          onClick={() => setActiveTab("REPORT")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "REPORT"
              ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-accent/40"
          }`}
        >
          <Award className="w-4 h-4" />
          <span>Performance & User Data Report</span>
        </button>

        <button
          onClick={() => setActiveTab("FORMS")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "FORMS"
              ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-accent/40"
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>My Created Forms ({reportData?.created_forms?.length || 0})</span>
        </button>

        <button
          onClick={() => setActiveTab("EVALUATIONS")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "EVALUATIONS"
              ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-accent/40"
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          <span>Evaluator Activity ({reportData?.evaluations_given?.length || 0})</span>
        </button>

        <button
          onClick={() => setActiveTab("SETTINGS")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "SETTINGS"
              ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-accent/40"
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Profile Settings & Security</span>
        </button>
      </div>

      {/* Tab 1: Performance & User Data Report */}
      {activeTab === "REPORT" && (
        <div className="space-y-6">
          {/* Top Section: Radar Chart and Summary Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Competency Radar Chart */}
            <div className="lg:col-span-2 bg-card border border-border rounded-3xl p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-blue-600" />
                    <span>Competency & Performance Profile</span>
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Aggregated scores across all peer, manager, and self-evaluations received
                  </p>
                </div>
              </div>

              {reportData?.competency_radar && reportData.competency_radar.length > 0 ? (
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={reportData.competency_radar} margin={{ top: 10, right: 20, bottom: 10, left: 20 }}>
                      <PolarGrid stroke="#94a3b8" strokeDasharray="3 3" opacity={0.3} />
                      <PolarAngleAxis dataKey="competency" tick={{ fill: "#64748b", fontSize: 11 }} />
                      <PolarRadiusAxis angle={30} domain={[0, "auto"]} tick={{ fill: "#94a3b8", fontSize: 10 }} />
                      <Radar
                        name="Competency Score"
                        dataKey="score"
                        stroke="#2563eb"
                        fill="#3b82f6"
                        fillOpacity={0.45}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0f172a",
                          borderRadius: "12px",
                          border: "none",
                          color: "#fff",
                          fontSize: "12px",
                        }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[240px] flex flex-col items-center justify-center text-center p-6 bg-accent/20 rounded-2xl border border-dashed border-border">
                  <Award className="w-10 h-10 text-muted-foreground mb-2 opacity-50" />
                  <p className="text-sm font-semibold text-foreground">No Competency Results Yet</p>
                  <p className="text-xs text-muted-foreground max-w-sm mt-1">
                    When evaluation cycles complete and scores are calculated, your visual competency radar will display here.
                  </p>
                </div>
              )}

              {/* Competency Pill Bar List */}
              {reportData?.competency_radar && reportData.competency_radar.length > 0 && (
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-4 border-t border-border">
                  {reportData.competency_radar.map((c) => (
                    <div key={c.competency} className="bg-accent/40 rounded-xl p-2.5 border border-border/50">
                      <div className="text-[11px] font-medium text-muted-foreground truncate">{c.competency}</div>
                      <div className="text-sm font-bold text-foreground mt-0.5">{c.score} / {c.full_mark}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Performance Summary Card */}
            <div className="bg-card border border-border rounded-3xl p-6 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2 mb-4">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>Evaluation Status</span>
                </h3>

                <div className="space-y-4">
                  <div className="bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 rounded-2xl p-4 text-center">
                    <span className="text-xs text-blue-700 dark:text-blue-300 font-semibold block uppercase tracking-wider">
                      Overall Performance Score
                    </span>
                    <span className="text-4xl font-extrabold text-blue-600 dark:text-blue-400 mt-2 block">
                      {metrics.average_received_score !== null ? metrics.average_received_score : "—"}
                    </span>
                    <span className="text-[11px] text-muted-foreground mt-1 block">
                      Based on {metrics.total_evaluations_received} submitted evaluation(s)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-accent/30 rounded-xl p-3 border border-border/50 text-center">
                      <span className="text-[11px] text-muted-foreground block">Cycles Assessed</span>
                      <span className="text-xl font-bold text-foreground mt-0.5 block">
                        {reportData?.evaluation_results?.length || 0}
                      </span>
                    </div>
                    <div className="bg-accent/30 rounded-xl p-3 border border-border/50 text-center">
                      <span className="text-[11px] text-muted-foreground block">Feedback Comments</span>
                      <span className="text-xl font-bold text-foreground mt-0.5 block">
                        {reportData?.feedback_received?.length || 0}
                      </span>
                    </div>
                  </div>

                  {u?.manager && (
                    <div className="bg-accent/30 rounded-xl p-3.5 border border-border/50">
                      <span className="text-[11px] text-muted-foreground font-medium block">Reporting Manager</span>
                      <p className="text-xs font-semibold text-foreground mt-0.5">{u.manager.name}</p>
                      <p className="text-[11px] text-muted-foreground">{u.manager.email}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-border">
                <Link
                  href="/my-results"
                  className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-accent hover:bg-accent/80 text-foreground text-xs font-semibold transition-colors"
                >
                  <span>Detailed Cycle Results</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Evaluations Received / Results History Table */}
          <div className="bg-card border border-border rounded-3xl p-6 shadow-sm">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2 mb-4">
              <ClipboardList className="w-4 h-4 text-blue-600" />
              <span>Evaluation Cycle Results</span>
            </h3>

            {reportData?.evaluation_results && reportData.evaluation_results.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-accent/50 text-muted-foreground uppercase text-[10px] font-semibold border-b border-border">
                    <tr>
                      <th className="py-3 px-4">Cycle</th>
                      <th className="py-3 px-4">Final Score</th>
                      <th className="py-3 px-4">Grade</th>
                      <th className="py-3 px-4">Rank in Unit</th>
                      <th className="py-3 px-4">Evaluators</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Published / Acknowledged</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {reportData.evaluation_results.map((r) => (
                      <tr key={r.id} className="hover:bg-accent/30 transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-foreground">
                          {r.cycle_name || `Cycle #${r.cycle_id}`}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-blue-600 dark:text-blue-400">
                          {r.final_score !== null ? r.final_score : "—"}
                        </td>
                        <td className="py-3.5 px-4">
                          {r.final_grade ? (
                            <span className="px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold">
                              {r.final_grade}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground">
                          {r.rank_in_unit ? `#${r.rank_in_unit}` : "—"}
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground">{r.response_count} responses</td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              r.status === "PUBLISHED"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                : r.status === "APPROVED"
                                ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground text-[11px]">
                          {r.acknowledged_at
                            ? `Acknowledged: ${new Date(r.acknowledged_at).toLocaleDateString()}`
                            : r.published_at
                            ? `Published: ${new Date(r.published_at).toLocaleDateString()}`
                            : "—"}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <Link
                            href={`/my-results`}
                            className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-500 font-semibold"
                          >
                            <span>View</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground text-xs">
                No formal evaluation cycle results have been published for your profile yet.
              </div>
            )}
          </div>

          {/* Feedback & Comments Received Wall */}
          <div className="bg-card border border-border rounded-3xl p-6 shadow-sm">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2 mb-4">
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <span>Feedback & Qualitative Highlights Received</span>
            </h3>

            {reportData?.feedback_received && reportData.feedback_received.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {reportData.feedback_received.map((f) => (
                  <div
                    key={f.id}
                    className="bg-accent/25 border border-border rounded-2xl p-4 flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-2">
                        <span className="font-semibold text-foreground">{f.form_name}</span>
                        <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium">
                          {f.relationship_type}
                        </span>
                      </div>

                      {f.score !== null && (
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-500 mb-2">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          <span>Rating: {f.score}</span>
                        </div>
                      )}

                      {f.strengths && (
                        <div className="mb-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                            Strengths:
                          </span>
                          <p className="text-xs text-foreground mt-0.5 bg-emerald-50/50 dark:bg-emerald-950/20 p-2 rounded-lg border border-emerald-200/50 dark:border-emerald-900/30">
                            {f.strengths}
                          </p>
                        </div>
                      )}

                      {f.improvements && (
                        <div className="mb-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
                            Opportunities for Growth:
                          </span>
                          <p className="text-xs text-foreground mt-0.5 bg-amber-50/50 dark:bg-amber-950/20 p-2 rounded-lg border border-amber-200/50 dark:border-amber-900/30">
                            {f.improvements}
                          </p>
                        </div>
                      )}

                      {f.comment && (
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                            General Feedback:
                          </span>
                          <p className="text-xs text-muted-foreground italic mt-0.5">
                            "{f.comment}"
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="text-[10px] text-muted-foreground pt-2 border-t border-border flex justify-between">
                      <span>Cycle: {f.cycle_name}</span>
                      {f.submitted_at && <span>{new Date(f.submitted_at).toLocaleDateString()}</span>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground text-xs">
                No qualitative feedback comments received yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: My Created Forms */}
      {activeTab === "FORMS" && (
        <div className="space-y-6">
          <div className="bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/50 rounded-3xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-blue-600" />
                <span>My Created Evaluation & Survey Forms</span>
              </h3>
              <p className="text-xs text-muted-foreground mt-1 max-w-xl">
                As a registered user, you can author custom evaluation forms, questionnaires, and surveys. Share their public links with students, team members, or guests, and inspect live submission analytics.
              </p>
            </div>
            <Link
              href="/admin/forms"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-md shadow-blue-500/20 transition-all shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Form</span>
            </Link>
          </div>

          <div className="bg-card border border-border rounded-3xl p-6 shadow-sm">
            {reportData?.created_forms && reportData.created_forms.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {reportData.created_forms.map((f) => (
                  <div
                    key={f.id}
                    className="bg-accent/20 border border-border rounded-2xl p-5 flex flex-col justify-between hover:border-blue-500/50 transition-colors shadow-sm"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-950 px-2 py-0.5 rounded">
                          {f.code}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            f.status === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {f.status}
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-foreground line-clamp-1">{f.name}</h4>
                      {f.created_at && (
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Created: {new Date(f.created_at).toLocaleDateString()}
                        </p>
                      )}

                      <div className="mt-4 grid grid-cols-3 gap-2 text-center bg-card/60 p-2.5 rounded-xl border border-border/50">
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Responses</span>
                          <span className="text-sm font-bold text-foreground">{f.total_submissions}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Guests</span>
                          <span className="text-sm font-bold text-foreground">{f.guest_submissions}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Avg Score</span>
                          <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
                            {f.average_score !== null ? f.average_score : "—"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-border flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => copyFormLink(f.id)}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-accent hover:bg-accent/80 text-foreground text-xs font-medium transition-colors"
                          title="Copy public link to share"
                        >
                          <Copy className="w-3.5 h-3.5 text-blue-500" />
                          <span>Copy Link</span>
                        </button>
                        <Link
                          href={`/serve/forms/${f.id}`}
                          target="_blank"
                          className="p-1.5 rounded-lg bg-accent hover:bg-accent/80 text-muted-foreground hover:text-foreground transition-colors"
                          title="Open Form in new tab"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Link>
                      </div>

                      <div className="flex items-center gap-2">
                        <Link
                          href={`/reports/forms/${f.id}`}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 text-blue-700 dark:text-blue-300 text-xs font-medium transition-colors"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>View Report</span>
                        </Link>
                        <Link
                          href="/admin/forms"
                          className="p-1.5 rounded-lg bg-accent hover:bg-accent/80 text-muted-foreground hover:text-foreground transition-colors"
                          title="Edit in Form Builder"
                        >
                          <Settings className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <FileSpreadsheet className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-40" />
                <h4 className="text-sm font-bold text-foreground">You Haven't Created Any Forms Yet</h4>
                <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1 mb-5">
                  Create survey forms, peer evaluations, student feedbacks, or course rubrics using our intuitive form builder.
                </p>
                <Link
                  href="/admin/forms"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-sm transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>Build Your First Form</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Evaluator Activity */}
      {activeTab === "EVALUATIONS" && (
        <div className="space-y-6">
          <div className="bg-card border border-border rounded-3xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-blue-600" />
                  <span>Completed Evaluator Assignments</span>
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Records of evaluation duties you have successfully submitted as an evaluator
                </p>
              </div>
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                {reportData?.evaluations_given?.length || 0} Submitted
              </span>
            </div>

            {reportData?.evaluations_given && reportData.evaluations_given.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-accent/50 text-muted-foreground uppercase text-[10px] font-semibold border-b border-border">
                    <tr>
                      <th className="py-3 px-4">Evaluatee</th>
                      <th className="py-3 px-4">Cycle</th>
                      <th className="py-3 px-4">Form Used</th>
                      <th className="py-3 px-4">Score Awarded</th>
                      <th className="py-3 px-4">Submitted At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {reportData.evaluations_given.map((g) => (
                      <tr key={g.id} className="hover:bg-accent/30 transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-foreground flex items-center gap-2">
                          <UserAvatar name={g.evaluatee_name} size={24} />
                          <span>{g.evaluatee_name}</span>
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground">{g.cycle_name || "—"}</td>
                        <td className="py-3.5 px-4 text-foreground">{g.form_name || "—"}</td>
                        <td className="py-3.5 px-4 font-bold text-blue-600 dark:text-blue-400">
                          {g.score !== null ? g.score : "—"}
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground text-[11px]">
                          {g.submitted_at ? new Date(g.submitted_at).toLocaleString() : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground text-xs">
                You have not submitted any evaluations as an evaluator yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Profile Settings & Security */}
      {activeTab === "SETTINGS" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Personal Info Edit Form */}
          <div className="bg-card border border-border rounded-3xl p-6 shadow-sm">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2 mb-4">
              <User className="w-4 h-4 text-blue-600" />
              <span>Personal Information</span>
            </h3>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    First Name (Khmer)
                  </label>
                  <input
                    type="text"
                    value={firstNameKm}
                    onChange={(e) => setFirstNameKm(e.target.value)}
                    placeholder="ឈ្មោះ (ភាសាខ្មែរ)"
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    Last Name (Khmer)
                  </label>
                  <input
                    type="text"
                    value={lastNameKm}
                    onChange={(e) => setLastNameKm(e.target.value)}
                    placeholder="ត្រកូល (ភាសាខ្មែរ)"
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+855 12 345 678"
                  className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">-- Select --</option>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {u?.user_type !== "TEACHER" && !u?.roles?.includes("ADMIN") && !u?.roles?.includes("SUPER_ADMIN") && (
                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    My Teacher / Advisor
                  </label>
                  <select
                    value={teacherId}
                    onChange={(e) => setTeacherId(e.target.value)}
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">-- Select Your Teacher --</option>
                    {teachersList
                      .filter((tItem) => tItem.id !== u?.id)
                      .map((tItem) => (
                        <option key={tItem.id} value={tItem.id}>
                          {tItem.full_name} ({tItem.email})
                        </option>
                      ))}
                  </select>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Your selected teacher can view your evaluation progress and result reports.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    Interface Language
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="en">English (US)</option>
                    <option value="km">ភាសាខ្មែរ (Khmer)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    Timezone
                  </label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Asia/Phnom_Penh">Asia/Phnom_Penh (UTC+7)</option>
                    <option value="Asia/Bangkok">Asia/Bangkok (UTC+7)</option>
                    <option value="UTC">UTC</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-70 text-white font-semibold text-xs shadow-sm flex items-center justify-center gap-2 transition-all mt-4"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Changes...</span>
                  </>
                ) : (
                  <span>Save Profile Changes</span>
                )}
              </button>
            </form>
          </div>

          {/* Change Password & Security Form */}
          <div className="space-y-6">
            <div className="bg-card border border-border rounded-3xl p-6 shadow-sm">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2 mb-4">
                <Lock className="w-4 h-4 text-amber-500" />
                <span>Security & Change Password</span>
              </h3>

              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-type new password"
                    className="w-full px-3.5 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={changingPassword}
                  className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-70 text-white font-semibold text-xs shadow-sm flex items-center justify-center gap-2 transition-all mt-4"
                >
                  {changingPassword ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    <span>Update Password</span>
                  )}
                </button>
              </form>
            </div>

            {/* Organization Info Card */}
            <div className="bg-card border border-border rounded-3xl p-6 shadow-sm">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2 mb-4">
                <Building2 className="w-4 h-4 text-emerald-600" />
                <span>Organization & Role Affiliation</span>
              </h3>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Department / Unit:</span>
                  <span className="font-semibold text-foreground">{u?.department || "N/A"}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Position Title:</span>
                  <span className="font-semibold text-foreground">{u?.position || "N/A"}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">User Classification:</span>
                  <span className="font-semibold text-foreground">{u?.user_type || "STAFF"}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Assigned System Roles:</span>
                  <span className="font-semibold text-foreground">{u?.roles?.join(", ") || "Standard"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
