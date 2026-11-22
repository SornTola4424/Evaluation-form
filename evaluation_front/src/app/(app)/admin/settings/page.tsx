"use client";

import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  Database,
  Sliders,
  FileText,
  Bell,
  CheckCircle2,
  AlertCircle,
  Save,
  Server,
  Terminal,
  Loader2,
  RefreshCw
} from "lucide-react";
import { toast } from "sonner";

interface HealthData {
  engine: string;
  status: string;
  version: string | null;
  tables_count: number;
}

interface Setting {
  id: number;
  setting_key: string;
  setting_value: string;
  value_type: string;
  description: string;
  updated_at: string;
}

interface AuditLog {
  id: number;
  actor_name: string;
  actor_username: string;
  action: string;
  entity_type: string;
  entity_id: number;
  ip_address: string;
  created_at: string;
}

interface NotificationItem {
  id: number;
  title: string;
  message: string;
  channel: string;
  status: string;
  created_at: string;
}

export default function SystemAdminSettingsPage() {
  const [activeTab, setActiveTab] = useState<"HEALTH" | "SETTINGS" | "AUDIT" | "NOTIFICATIONS">("HEALTH");
  const [health, setHealth] = useState<HealthData | null>(null);
  const [pkgValid, setPkgValid] = useState<boolean>(false);
  const [settings, setSettings] = useState<Setting[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Record<string, string>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [hRes, sRes, aRes, nRes] = await Promise.all([
        fetch("/api/health"),
        fetch("/api/proxy/v1/admin/settings/"),
        fetch("/api/proxy/v1/admin/audit-logs/"),
        fetch("/api/proxy/v1/notifications/")
      ]);

      if (hRes.ok) {
        const hData = await hRes.json();
        setHealth(hData.database);
        setPkgValid(hData.pkg_evaluation_valid);
      }
      if (sRes.ok) {
        const sData = await sRes.json();
        setSettings(sData);
        const map: Record<string, string> = {};
        sData.forEach((s: Setting) => {
          map[s.setting_key] = s.setting_value;
        });
        setEditValues(map);
      }
      if (aRes.ok) setAuditLogs(await aRes.json());
      if (nRes.ok) {
        const nData = await nRes.json();
        setNotifications(nData.notifications || []);
      }
    } catch {
      toast.error("Failed to load administration data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSetting = async (key: string) => {
    setSavingKey(key);
    try {
      const res = await fetch("/api/proxy/v1/admin/settings/", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          setting_key: key,
          setting_value: editValues[key]
        })
      });
      if (res.ok) {
        toast.success(`Setting '${key}' saved successfully`);
        loadData();
      } else {
        toast.error("Failed to update setting");
      }
    } catch {
      toast.error("Network error updating setting");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              System Administration & Core Settings
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
              Oracle 23ai
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Engine infrastructure health, security policy toggles, PL/SQL package status, and audit event logs.
          </p>
        </div>

        <button
          onClick={loadData}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Engine Status</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab("HEALTH")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "HEALTH"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Server className="w-4 h-4" />
          <span>Database & Engine Health</span>
        </button>

        <button
          onClick={() => setActiveTab("SETTINGS")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "SETTINGS"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>System Settings ({settings.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("AUDIT")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "AUDIT"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Audit Logs ({auditLogs.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("NOTIFICATIONS")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "NOTIFICATIONS"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>Notifications ({notifications.length})</span>
        </button>
      </div>

      {/* Content */}
      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
          <p className="text-sm">Connecting to backend services...</p>
        </div>
      ) : activeTab === "HEALTH" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Oracle Status Card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Oracle Database 23ai Free</h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {health?.status || "CONNECTED"}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-50 dark:border-slate-800/50">
                <span className="text-slate-500">Service Engine</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">FREE (Port 1521)</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-50 dark:border-slate-800/50">
                <span className="text-slate-500">Schema Owner</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">SORNTOLA</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-50 dark:border-slate-800/50">
                <span className="text-slate-500">Domain Tables Count</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{health?.tables_count || 51} tables</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-50 dark:border-slate-800/50">
                <span className="text-slate-500">Client Driver Mode</span>
                <span className="font-bold text-blue-600 dark:text-blue-400">Thin Mode (No Instant Client required)</span>
              </div>
            </div>
          </div>

          {/* PL/SQL Scoring Engine Status */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Terminal className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-900 dark:text-white text-base">PKG_EVALUATION Package</h3>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1 ${
                pkgValid
                  ? "bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-400"
                  : "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400"
              }`}>
                {pkgValid ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                {pkgValid ? "VALID" : "INVALID"}
              </span>
            </div>

            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <p className="leading-relaxed">
                The core scoring, calibration, and assignment generation workflows execute directly inside Oracle compiled PL/SQL procedures for ACID consistency and high-speed execution:
              </p>
              <ul className="list-disc pl-4 space-y-1 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                <li>PKG_EVALUATION.generate_assignments(cycle_id)</li>
                <li>PKG_EVALUATION.submit_evaluation(evaluation_id)</li>
                <li>PKG_EVALUATION.calculate_results(cycle_id)</li>
                <li>PKG_EVALUATION.apply_calibration(session_id, ...)</li>
                <li>PKG_EVALUATION.publish_results(cycle_id)</li>
              </ul>
            </div>
          </div>
        </div>
      ) : activeTab === "SETTINGS" ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
          {settings.map((s) => (
            <div key={s.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 max-w-lg">
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white block">
                  {s.setting_key}
                </span>
                <p className="text-xs text-slate-500">{s.description || "System configuration parameter"}</p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={editValues[s.setting_key] || ""}
                  onChange={(e) => setEditValues({ ...editValues, [s.setting_key]: e.target.value })}
                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono w-48 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  onClick={() => handleSaveSetting(s.setting_key)}
                  disabled={savingKey === s.setting_key}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {savingKey === s.setting_key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : activeTab === "AUDIT" ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Entity</th>
                  <th className="py-3 px-4">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/40 font-mono text-[11px]">
                    <td className="py-2.5 px-4 text-slate-500 font-sans">{log.created_at}</td>
                    <td className="py-2.5 px-4 font-bold text-slate-900 dark:text-white font-sans">{log.actor_name || log.actor_username || "System"}</td>
                    <td className="py-2.5 px-4 text-blue-600 dark:text-blue-400 font-bold">{log.action}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{log.entity_type} #{log.entity_id}</td>
                    <td className="py-2.5 px-4 text-slate-400">{log.ip_address || "127.0.0.1"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {notifications.map((n) => (
            <div key={n.id} className="p-4 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="font-bold text-slate-900 dark:text-white block">{n.title}</span>
                <p className="text-slate-500">{n.message}</p>
                <span className="text-[10px] text-slate-400">Channel: {n.channel} • {n.created_at}</span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400">
                {n.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
