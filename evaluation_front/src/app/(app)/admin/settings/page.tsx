"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/app/providers";

interface Setting {
  id: number;
  setting_key: string;
  setting_value: string;
  description: string;
}

interface LogEntry {
  id: number;
  actor_name: string;
  actor_username: string;
  action: string;
  entity_type: string;
  entity_id: number | null;
  payload_json: Record<string, unknown> | null;
  created_at: string;
}

const SETTINGS: Record<string, { en: string; km: string; hintEn: string; hintKm: string }> = {
  "evaluation.min_responses_for_anonymity": {
    en: "Minimum anonymous answers",
    km: "ចំនួនចម្លើយអនាមិកអប្បបរមា",
    hintEn: "Peer and subordinate scores are hidden, and not counted, until this many people have answered.",
    hintKm: "ពិន្ទុពីមិត្តរួមការងារ និងបុគ្គលិកក្រោមឱវាទ ត្រូវលាក់ និងមិនរាប់បញ្ចូល រហូតដល់មានអ្នកឆ្លើយគ្រប់ចំនួននេះ។",
  },
  "security.max_failed_logins": {
    en: "Wrong passwords before locking",
    km: "ចំនួនពាក្យសម្ងាត់ខុស មុនចាក់សោ",
    hintEn: "The account is locked after this many wrong passwords in a row.",
    hintKm: "គណនីត្រូវចាក់សោ បន្ទាប់ពីបញ្ចូលពាក្យសម្ងាត់ខុសជាប់គ្នាចំនួននេះ។",
  },
  "security.lock_minutes": {
    en: "Lock time (minutes)",
    km: "រយៈពេលចាក់សោ (នាទី)",
    hintEn: "How long a locked account stays locked.",
    hintKm: "រយៈពេលដែលគណនីនៅជាប់សោ។",
  },
};

const ACTIONS: Record<string, [string, string]> = {
  CREATE_CYCLE: ["Created a cycle", "បានបង្កើតវដ្ត"],
  ASSIGN_EVALUATIONS: ["Assigned evaluations", "បានចាត់តាំងការវាយតម្លៃ"],
  SEND_REMINDER: ["Sent a reminder", "បានផ្ញើការរំលឹក"],
  CALCULATE_RESULTS: ["Calculated scores", "បានគណនាពិន្ទុ"],
  ADJUST_SCORE: ["Adjusted a score", "បានកែពិន្ទុ"],
  APPROVE_RESULT: ["Approved a result", "បានអនុម័តលទ្ធផល"],
  PUBLISH_RESULTS: ["Published results", "បានប្រកាសលទ្ធផល"],
  ACCEPT_APPEAL: ["Accepted an appeal", "បានយល់ព្រមការប្តឹងតវ៉ា"],
  REJECT_APPEAL: ["Rejected an appeal", "បានបដិសេធការប្តឹងតវ៉ា"],
  CLOSE_CYCLE: ["Closed a cycle", "បានបិទវដ្ត"],
  REQUEST_REVISION: ["Asked for a revision", "បានស្នើឱ្យកែសម្រួល"],
  CREATE_USER: ["Created a user", "បានបង្កើតអ្នកប្រើ"],
  UPDATE_USER: ["Changed a user", "បានកែប្រែអ្នកប្រើ"],
  DELETE_USER: ["Deleted a user", "បានលុបអ្នកប្រើ"],
  UPDATE_SETTING: ["Changed a setting", "បានកែការកំណត់"],
};

const describe = (log: LogEntry) => {
  const p = log.payload_json || {};
  const subject = p.name || p.username || (p.setting && SETTINGS[p.setting as string]?.en) || `#${log.entity_id ?? ""}`;
  const extra = [p.new_score && `→ ${p.new_score}`, p.new_value && `→ ${p.new_value}`, p.reason].filter(Boolean);
  return [subject, ...extra].join(" · ");
};

const get = async (path: string) => {
  const res = await fetch(path);
  if (!res.ok) throw new Error("Could not load");
  return res.json();
};

const card = "bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800";

export default function SystemPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"settings" | "activity">("settings");
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const health = useQuery({ queryKey: ["health"], queryFn: () => get("/api/health"), retry: false });
  const settings = useQuery<Setting[]>({ queryKey: ["settings"], queryFn: () => get("/api/proxy/v1/admin/settings/") });
  const logs = useQuery<LogEntry[]>({ queryKey: ["audit-logs"], queryFn: () => get("/api/proxy/v1/admin/audit-logs/") });

  const healthy = Boolean(health.data?.database) && Boolean(health.data?.pkg_evaluation_valid);

  const save = async (e: React.FormEvent, key: string) => {
    e.preventDefault();
    setSaving(key);
    try {
      const res = await fetch("/api/proxy/v1/admin/settings/", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setting_key: key, setting_value: edited[key] }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || err.error || "Not saved");
      }
      await queryClient.invalidateQueries({ queryKey: ["settings"] });
      await queryClient.invalidateQueries({ queryKey: ["audit-logs"] });
      setEdited((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== key)));
      toast.success(t("Setting saved", "បានរក្សាទុក"));
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t("System", "ប្រព័ន្ធ")}</h1>
        {health.isLoading ? null : (
          <span
            className={`self-start inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold ${
              healthy
                ? "bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300"
                : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
            }`}
          >
            {healthy ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {healthy
              ? t("Database and scoring are working", "មូលដ្ឋានទិន្នន័យ និងការគណនាដំណើរការល្អ")
              : health.data?.database
                ? t("Scoring is not working", "ការគណនាពិន្ទុមិនដំណើរការ")
                : t("The database cannot be reached", "មិនអាចភ្ជាប់មូលដ្ឋានទិន្នន័យ")}
          </span>
        )}
      </div>

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
        {([["settings", t("Settings", "ការកំណត់")], ["activity", t("Activity log", "កំណត់ត្រាសកម្មភាព")]] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${
              tab === key ? "border-blue-600 text-blue-600 dark:text-blue-400" : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "settings" ? (
        <div className={`${card} divide-y divide-slate-100 dark:divide-slate-800`}>
          {settings.isLoading && <Loader2 className="w-6 h-6 animate-spin m-8 mx-auto text-blue-600" />}
          {(settings.data || []).map((s) => {
            const info = SETTINGS[s.setting_key];
            const value = edited[s.setting_key] ?? s.setting_value;
            const label = info ? t(info.en, info.km) : s.setting_key;
            return (
              <form key={s.id} onSubmit={(e) => save(e, s.setting_key)} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="max-w-lg">
                  <p className="text-sm font-medium">{label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{info ? t(info.hintEn, info.hintKm) : s.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    required
                    aria-label={label}
                    value={value}
                    onChange={(e) => setEdited({ ...edited, [s.setting_key]: e.target.value })}
                    className="w-24 px-3 py-2 rounded-xl text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={value === s.setting_value || saving === s.setting_key}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40"
                  >
                    {t("Save", "រក្សាទុក")}
                  </button>
                </div>
              </form>
            );
          })}
        </div>
      ) : (
        <div className={`${card} divide-y divide-slate-100 dark:divide-slate-800`}>
          {logs.isLoading && <Loader2 className="w-6 h-6 animate-spin m-8 mx-auto text-blue-600" />}
          {logs.data?.length === 0 && (
            <p className="p-8 text-center text-sm text-slate-500">{t("Nothing recorded yet.", "មិនទាន់មានកំណត់ត្រា។")}</p>
          )}
          {(logs.data || []).map((log) => (
            <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-baseline gap-x-4 gap-y-0.5 text-sm">
              <span className="sm:w-44 shrink-0 text-xs text-slate-500 dark:text-slate-400 tabular-nums">{new Date(log.created_at).toLocaleString()}</span>
              <span className="min-w-0">
                <strong className="font-medium">{log.actor_name || log.actor_username || t("Deleted user", "អ្នកប្រើដែលបានលុប")}</strong>{" "}
                {ACTIONS[log.action] ? t(...ACTIONS[log.action]).toLowerCase() : log.action}
                <span className="text-slate-500 dark:text-slate-400 break-words"> · {describe(log)}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
