"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  UserCog,
  UserPlus,
  Search,
  Shield,
  LockOpen,
  Lock,
  CheckCircle2,
  XCircle,
  Edit3,
  Users,
  Building2,
  X,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth, useLanguage } from "@/app/providers";
import { UserAvatar } from "@/components/ui/avatar";

interface AdminUser {
  id: number;
  username: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  first_name_km: string | null;
  last_name_km: string | null;
  full_name: string;
  full_name_km: string;
  employee_code: string | null;
  phone: string | null;
  user_type: string;
  status: string;
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  failed_login_count: number;
  locked_until: string | null;
  is_locked: boolean;
  roles: string[];
  org_unit_id: number | null;
  org_unit_name: string | null;
  position_id: number | null;
  position_title: string | null;
  manager_id: number | null;
  manager_name: string | null;
  last_login: string | null;
  date_joined: string;
}

interface MetaData {
  roles: Array<{ id: number; code: string; name: string }>;
  org_units: Array<{ id: number; code: string; name: string; unit_type: string }>;
  positions: Array<{ id: number; code: string; title: string }>;
  managers: Array<{ id: number; username: string; first_name: string | null; last_name: string | null; email: string }>;
}

interface UserFormState {
  username: string;
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  first_name_km: string;
  last_name_km: string;
  employee_code: string;
  phone: string;
  user_type: string;
  status: string;
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  role_codes: string[];
  org_unit_id: string;
  position_id: string;
  manager_id: string;
}

const emptyForm: UserFormState = {
  username: "",
  email: "",
  password: "",
  first_name: "",
  last_name: "",
  first_name_km: "",
  last_name_km: "",
  employee_code: "",
  phone: "",
  user_type: "STUDENT",
  status: "ACTIVE",
  is_active: true,
  is_staff: false,
  is_superuser: false,
  role_codes: ["STUDENT"],
  org_unit_id: "",
  position_id: "",
  manager_id: "",
};

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [form, setForm] = useState<UserFormState>(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);

  const { data: users = [], isLoading, refetch, isFetching } = useQuery<AdminUser[]>({
    queryKey: ["admin-users", search, statusFilter, roleFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (roleFilter !== "ALL") params.set("role", roleFilter);
      const res = await fetch(`/api/proxy/v1/admin/users/?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load users");
      return res.json();
    },
  });

  const { data: meta } = useQuery<MetaData>({
    queryKey: ["admin-users-meta"],
    queryFn: async () => {
      const res = await fetch("/api/proxy/v1/admin/users/meta/");
      if (!res.ok) throw new Error("Failed to load metadata");
      return res.json();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: UserFormState) => {
      const body: Record<string, unknown> = {
        email: payload.email.trim(),
        first_name: payload.first_name.trim(),
        last_name: payload.last_name.trim(),
        first_name_km: payload.first_name_km.trim(),
        last_name_km: payload.last_name_km.trim(),
        employee_code: payload.employee_code.trim(),
        phone: payload.phone.trim(),
        user_type: payload.user_type,
        status: payload.status,
        is_active: payload.is_active,
        is_staff: payload.is_staff,
        is_superuser: payload.is_superuser,
        role_codes: payload.role_codes,
        org_unit_id: payload.org_unit_id ? Number(payload.org_unit_id) : null,
        position_id: payload.position_id ? Number(payload.position_id) : null,
        manager_id: payload.manager_id ? Number(payload.manager_id) : null,
      };
      if (payload.password) body.password = payload.password;

      if (editingUser) {
        const res = await fetch(`/api/proxy/v1/admin/users/${editingUser.id}/`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || data.error || "Failed to update user");
        return data;
      } else {
        body.username = payload.username.trim();
        const res = await fetch("/api/proxy/v1/admin/users/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || data.error || "Failed to create user");
        return data;
      }
    },
    onSuccess: () => {
      toast.success(
        editingUser
          ? t("User updated successfully", "បានកែប្រែអ្នកប្រើប្រាស់ដោយជោគជ័យ")
          : t("User created successfully", "បានបង្កើតអ្នកប្រើប្រាស់ដោយជោគជ័យ")
      );
      setModalOpen(false);
      setEditingUser(null);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const unlockMutation = useMutation({
    mutationFn: async (userId: number) => {
      const res = await fetch(`/api/proxy/v1/admin/users/${userId}/unlock/`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || data.error || "Failed to unlock user");
      return data;
    },
    onSuccess: (data) => {
      toast.success(data.message || t("Account unlocked", "បានដោះសោគណនី"));
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async (u: AdminUser) => {
      const nextActive = !u.is_active;
      const res = await fetch(`/api/proxy/v1/admin/users/${u.id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_active: nextActive,
          status: nextActive ? "ACTIVE" : "INACTIVE",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || data.error || "Failed to update status");
      return data;
    },
    onSuccess: () => {
      toast.success(t("User status updated", "បានធ្វើបច្ចុប្បន្នភាពស្ថានភាព"));
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (userId: number) => {
      const res = await fetch(`/api/proxy/v1/admin/users/${userId}/`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || data.error || "Failed to delete user");
      return data;
    },
    onSuccess: (data) => {
      toast.success(data.message || t("User deleted", "បានលុបអ្នកប្រើប្រាស់"));
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const openCreateModal = () => {
    setEditingUser(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEditModal = (u: AdminUser) => {
    setEditingUser(u);
    setForm({
      username: u.username,
      email: u.email,
      password: "",
      first_name: u.first_name || "",
      last_name: u.last_name || "",
      first_name_km: u.first_name_km || "",
      last_name_km: u.last_name_km || "",
      employee_code: u.employee_code || "",
      phone: u.phone || "",
      user_type: u.user_type || "STAFF",
      status: u.status || "ACTIVE",
      is_active: u.is_active,
      is_staff: u.is_staff,
      is_superuser: u.is_superuser,
      role_codes: u.roles || [],
      org_unit_id: u.org_unit_id ? String(u.org_unit_id) : "",
      position_id: u.position_id ? String(u.position_id) : "",
      manager_id: u.manager_id ? String(u.manager_id) : "",
    });
    setModalOpen(true);
  };

  const toggleRole = (code: string) => {
    setForm((prev) => ({
      ...prev,
      role_codes: prev.role_codes.includes(code)
        ? prev.role_codes.filter((c) => c !== code)
        : [...prev.role_codes, code],
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser && (!form.username.trim() || !form.email.trim() || form.password.length < 6)) {
      toast.error(t("Username, email, and password (min 6 chars) are required", "សូមបំពេញឈ្មោះគណនី អ៊ីមែល និងពាក្យសម្ងាត់ (យ៉ាងតិច ៦ តួអក្សរ)"));
      return;
    }
    saveMutation.mutate(form);
  };

  const totalCount = users.length;
  const activeCount = users.filter((u) => u.is_active && u.status === "ACTIVE").length;
  const lockedOrInactiveCount = users.filter((u) => u.is_locked || !u.is_active || u.status !== "ACTIVE").length;
  const adminCount = users.filter((u) => u.is_superuser || u.roles.includes("SUPER_ADMIN") || u.roles.includes("HR_ADMIN")).length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <UserCog className="h-7 w-7 text-indigo-600 dark:text-indigo-400" />
            {t("User Management", "ការគ្រប់គ្រងអ្នកប្រើប្រាស់")}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t(
              "Create, edit, lock/unlock accounts, assign RBAC roles, and configure department memberships.",
              "បង្កើត កែប្រែ ដោះសោគណនី កំណត់តួនាទី និងគ្រប់គ្រងនាយកដ្ឋានរបស់អ្នកប្រើប្រាស់។"
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
            {t("Refresh", "ផ្ទុកឡើងវិញ")}
          </button>
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            {t("Add User", "បន្ថែមអ្នកប្រើប្រាស់")}
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t("Total Users", "អ្នកប្រើប្រាស់សរុប")}
            </span>
            <span className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{totalCount}</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t("Active Accounts", "គណនីសកម្ម")}
            </span>
            <span className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{activeCount}</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t("Locked / Inactive", "ជាប់សោ / អសកម្ម")}
            </span>
            <span className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
              <Lock className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{lockedOrInactiveCount}</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t("Admins & HR", "អ្នកគ្រប់គ្រងប្រព័ន្ធ")}
            </span>
            <span className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <Shield className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{adminCount}</p>
        </div>
      </div>

      {/* Table Container with Search & Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("Search name, username, email, or employee code...", "ស្វែងរកឈ្មោះ អ៊ីមែល ឬលេខកូដបុគ្គលិក...")}
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 outline-none"
            >
              <option value="ALL">{t("All Statuses", "គ្រប់ស្ថានភាព")}</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
              <option value="TERMINATED">TERMINATED</option>
            </select>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 outline-none"
            >
              <option value="ALL">{t("All Roles", "គ្រប់តួនាទី")}</option>
              {(meta?.roles || []).map((r) => (
                <option key={r.id} value={r.code}>
                  {r.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">{t("User", "អ្នកប្រើប្រាស់")}</th>
                <th className="py-3 px-4">{t("Department & Manager", "នាយកដ្ឋាន និងអ្នកគ្រប់គ្រង")}</th>
                <th className="py-3 px-4">{t("Roles", "តួនាទី")}</th>
                <th className="py-3 px-4">{t("Status", "ស្ថានភាព")}</th>
                <th className="py-3 px-4 text-right">{t("Actions", "សកម្មភាព")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
                    {t("Loading users...", "កំពុងផ្ទុកបញ្ជីអ្នកប្រើប្រាស់...")}
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    {t("No users match your filters.", "រកមិនឃើញអ្នកប្រើប្រាស់ទេ។")}
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar userId={u.id} name={u.full_name || u.username} size={36} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-white truncate">
                                {u.full_name || u.username}
                              </span>
                              {u.employee_code && (
                                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                  {u.employee_code}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              @{u.username} • {u.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="text-xs space-y-0.5">
                          <p className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1">
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                            {u.org_unit_name || t("Unassigned", "មិនទាន់កំណត់")}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {u.position_title || u.user_type}
                            {u.manager_name ? ` • Mgr: ${u.manager_name}` : ""}
                          </p>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1 max-w-[220px]">
                          {u.is_superuser && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600/20 dark:bg-indigo-950/70 dark:text-indigo-300">
                              SUPERUSER
                            </span>
                          )}
                          {Array.from(new Set(u.roles)).map((r) => (
                            <span
                              key={`${u.id}-${r}`}
                              className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-col items-start gap-1">
                          {u.is_locked ? (
                            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium bg-rose-50 text-rose-700 ring-1 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300">
                              <Lock className="w-3 h-3" /> Locked ({u.failed_login_count})
                            </span>
                          ) : u.is_active && u.status === "ACTIVE" ? (
                            <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300">
                              ACTIVE
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium bg-amber-50 text-amber-700 ring-1 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300">
                              {u.status || "INACTIVE"}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {(u.is_locked || u.failed_login_count > 0) && (
                            <button
                              onClick={() => unlockMutation.mutate(u.id)}
                              disabled={unlockMutation.isPending}
                              title={t("Unlock Account", "ដោះសោគណនី")}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60 transition-colors"
                            >
                              <LockOpen className="w-3.5 h-3.5" />
                              {t("Unlock", "ដោះសោ")}
                            </button>
                          )}

                          <button
                            onClick={() => openEditModal(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            {t("Edit", "កែប្រែ")}
                          </button>

                          {!isSelf && (
                            <>
                              <button
                                onClick={() => toggleActiveMutation.mutate(u)}
                                disabled={toggleActiveMutation.isPending}
                                title={u.is_active ? t("Deactivate", "បិទដំណើរការ") : t("Activate", "បើកដំណើរការ")}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                  u.is_active
                                    ? "bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300"
                                    : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300"
                                }`}
                              >
                                {u.is_active ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                                {u.is_active ? t("Disable", "បិទ") : t("Enable", "បើក")}
                              </button>

                              <button
                                onClick={() => setDeleteTarget(u)}
                                title={t("Delete User", "លុបអ្នកប្រើប្រាស់")}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                {t("Delete", "លុប")}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Slide-Over Drawer */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingUser
                  ? t(`Edit User: ${editingUser.username}`, `កែប្រែអ្នកប្រើប្រាស់៖ ${editingUser.username}`)
                  : t("Create New User", "បង្កើតអ្នកប្រើប្រាស់ថ្មី")}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t("Username", "ឈ្មោះគណនី")} *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingUser)}
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t("Email", "អ៊ីមែល")} *
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t("First Name", "នាមខ្លួន")}
                  </label>
                  <input
                    type="text"
                    value={form.first_name}
                    onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t("Last Name", "នាមត្រកូល")}
                  </label>
                  <input
                    type="text"
                    value={form.last_name}
                    onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t("Employee Code", "លេខកូដបុគ្គលិក")}
                  </label>
                  <input
                    type="text"
                    value={form.employee_code}
                    onChange={(e) => setForm({ ...form, employee_code: e.target.value })}
                    placeholder="EMP-0099"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t("Phone", "លេខទូរស័ព្ទ")}
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t("User Type", "ប្រភេទគណនី")}
                  </label>
                  <select
                    value={form.user_type}
                    onChange={(e) => setForm({ ...form, user_type: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="STUDENT">STUDENT</option>
                    <option value="TEACHER">TEACHER</option>
                    <option value="STAFF">ADMIN / STAFF</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t("Status", "ស្ថានភាព")}
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                    <option value="TERMINATED">TERMINATED</option>
                  </select>
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {editingUser
                    ? t("Reset Password (leave blank to keep current)", "កំណត់ពាក្យសម្ងាត់ថ្មី (ទុកទទេបើមិនប្តូរ)")
                    : t("Password (min 6 characters) *", "ពាក្យសម្ងាត់ (យ៉ាងតិច ៦ តួអក្សរ) *")}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              {/* Organization & Manager */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t("Organization & Reporting", "នាយកដ្ឋាន និងអ្នកគ្រប់គ្រង")}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {t("Department", "នាយកដ្ឋាន")}
                    </label>
                    <select
                      value={form.org_unit_id}
                      onChange={(e) => setForm({ ...form, org_unit_id: e.target.value })}
                      className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      <option value="">-- None --</option>
                      {(meta?.org_units || []).map((ou) => (
                        <option key={ou.id} value={ou.id}>
                          {ou.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {t("Position", "តំណែង")}
                    </label>
                    <select
                      value={form.position_id}
                      onChange={(e) => setForm({ ...form, position_id: e.target.value })}
                      className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      <option value="">-- None --</option>
                      {(meta?.positions || []).map((pos) => (
                        <option key={pos.id} value={pos.id}>
                          {pos.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {t("Manager", "អ្នកគ្រប់គ្រង")}
                    </label>
                    <select
                      value={form.manager_id}
                      onChange={(e) => setForm({ ...form, manager_id: e.target.value })}
                      className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      <option value="">-- None --</option>
                      {(meta?.managers || [])
                        .filter((m) => !editingUser || m.id !== editingUser.id)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {`${m.first_name || ""} ${m.last_name || ""}`.trim() || m.username}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Roles & Flags */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t("RBAC Roles & Access", "តួនាទី និងសិទ្ធិប្រើប្រាស់")}
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(meta?.roles || []).map((r) => {
                    const checked = form.role_codes.includes(r.code);
                    return (
                      <label
                        key={r.id}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                          checked
                            ? "border-indigo-500 bg-indigo-50/70 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                            : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRole(r.code)}
                          className="rounded text-indigo-600"
                        />
                        <span className="truncate">{r.code}</span>
                      </label>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-4 pt-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    />
                    {t("Account Active", "គណនីសកម្ម")}
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_staff}
                      onChange={(e) => setForm({ ...form, is_staff: e.target.checked })}
                    />
                    Staff Access
                  </label>
                  {currentUser?.is_superuser && (
                    <label className="flex items-center gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.is_superuser}
                        onChange={(e) => setForm({ ...form, is_superuser: e.target.checked })}
                      />
                      Superuser
                    </label>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {t("Cancel", "បោះបង់")}
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
                >
                  {saveMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingUser ? t("Save Changes", "រក្សាទុកការកែប្រែ") : t("Create User", "បង្កើតអ្នកប្រើប្រាស់")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t("Delete User", "លុបអ្នកប្រើប្រាស់")}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  @{deleteTarget.username} • {deleteTarget.email}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t(
                `Are you sure you want to delete "${deleteTarget.full_name || deleteTarget.username}"? This action cannot be undone.`,
                `តើអ្នកប្រាកដជាចង់លុប "${deleteTarget.full_name || deleteTarget.username}" មែនទេ?`
              )}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleteMutation.isPending}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t("Cancel", "បោះបង់")}
              </button>
              <button
                type="button"
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
                disabled={deleteMutation.isPending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
              >
                {deleteMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {t("Confirm Delete", "បញ្ជាក់ការលុប")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
