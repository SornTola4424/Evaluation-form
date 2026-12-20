"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth, useLanguage } from "@/app/providers";
import { UserAvatar } from "@/components/ui/avatar";

interface Profile {
  id: number;
  username: string;
  email: string;
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  first_name_km: string | null;
  last_name_km: string | null;
  phone: string | null;
  gender: string | null;
  date_of_birth: string | null;
  user_type: string;
  department: string | null;
  position: string | null;
  teacher_id: number | null;
  manager: { name: string; email: string } | null;
}

interface Teacher {
  id: number;
  full_name: string;
  email: string;
}

const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // the server's limit

const EMPTY = {
  first_name: "", last_name: "", first_name_km: "", last_name_km: "",
  phone: "", gender: "", date_of_birth: "", teacher_id: "",
};

const card = "bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6";
const input =
  "mt-1.5 w-full px-3.5 py-2.5 rounded-xl text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500";
const button =
  "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
      {label}
      {children}
    </label>
  );
}

const sendJson = async (method: string, path: string, body: unknown) => {
  const res = await fetch(`/api/proxy/v1/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || err.error || "Request failed");
  }
};

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const photoInput = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState(EMPTY);
  const [passwords, setPasswords] = useState({ old: "", next: "", again: "" });
  const [busy, setBusy] = useState<"profile" | "password" | "photo" | null>(null);
  const [photoVersion, setPhotoVersion] = useState(0);

  // No background refresh: it would overwrite what the user is typing
  const { data: profile, error } = useQuery<Profile>({
    queryKey: ["profile"],
    queryFn: async () => {
      const res = await fetch("/api/proxy/v1/reports/user-data/");
      if (!res.ok) throw new Error("Profile could not be loaded");
      return (await res.json()).user;
    },
    refetchInterval: false,
    refetchOnWindowFocus: false,
  });
  const isStudent = profile?.user_type === "STUDENT" || Boolean(profile?.teacher_id);
  const { data: teachers = [] } = useQuery<Teacher[]>({
    queryKey: ["teachers"],
    queryFn: async () => (await fetch("/api/proxy/v1/teachers/")).json(),
    enabled: isStudent,
    refetchInterval: false,
  });

  useEffect(() => {
    if (!profile) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fill the form once the profile arrives
    setForm({
      first_name: profile.first_name || "",
      last_name: profile.last_name || "",
      first_name_km: profile.first_name_km || "",
      last_name_km: profile.last_name_km || "",
      phone: profile.phone || "",
      gender: profile.gender || "",
      date_of_birth: profile.date_of_birth || "",
      teacher_id: profile.teacher_id ? String(profile.teacher_id) : "",
    });
  }, [profile]);

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: e.target.value });

  const run = async (what: "profile" | "password" | "photo", action: () => Promise<void>) => {
    setBusy(what);
    try {
      await action();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const saveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    run("profile", async () => {
      await sendJson("PATCH", "users/me/", {
        ...form,
        gender: form.gender || null,
        date_of_birth: form.date_of_birth || null,
        teacher_id: form.teacher_id ? Number(form.teacher_id) : null,
      });
      await Promise.all([refreshUser(), queryClient.invalidateQueries({ queryKey: ["profile"] })]);
      toast.success(t("Profile saved", "បានរក្សាទុកគណនី"));
    });
  };

  const changePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwords.next !== passwords.again) {
      toast.error(t("The new passwords do not match", "ពាក្យសម្ងាត់ថ្មីមិនដូចគ្នាទេ"));
      return;
    }
    run("password", async () => {
      await sendJson("POST", "auth/change-password/", { old_password: passwords.old, new_password: passwords.next });
      setPasswords({ old: "", next: "", again: "" });
      toast.success(t("Password changed", "បានប្តូរពាក្យសម្ងាត់"));
    });
  };

  const uploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;
    if (file.size > MAX_PHOTO_BYTES) {
      toast.error(t("The photo must be smaller than 2 MB", "រូបថតត្រូវតូចជាង 2 MB"));
      return;
    }
    run("photo", async () => {
      const data = new FormData();
      data.append("avatar", file);
      const res = await fetch(`/api/proxy/v1/users/${user.id}/avatar/`, { method: "POST", body: data });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || err.error || "Upload failed");
      }
      setPhotoVersion(Date.now());
      window.dispatchEvent(new Event("avatar-updated"));
      toast.success(t("Photo updated", "បានប្តូររូបថត"));
    });
  };

  if (error) return <p className="text-sm text-rose-600">{(error as Error).message}</p>;
  if (!profile)
    return (
      <div className="py-24 flex justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
      </div>
    );

  const facts: [string, string | null | undefined][] = [
    [t("Username", "ឈ្មោះគណនី"), profile.username],
    [t("Department", "នាយកដ្ឋាន"), profile.department],
    [t("Position", "មុខតំណែង"), profile.position],
    [t("Manager", "អ្នកគ្រប់គ្រង"), profile.manager?.name],
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <section className={card}>
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative self-start">
            <UserAvatar userId={profile.id} name={profile.full_name || profile.username} size={80} timestamp={photoVersion} className="text-2xl" />
            <button
              onClick={() => photoInput.current?.click()}
              disabled={busy === "photo"}
              aria-label={t("Change photo", "ប្តូររូបថត")}
              title={t("Change photo", "ប្តូររូបថត")}
              className="absolute -bottom-1 -right-1 p-2 rounded-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 shadow-sm"
            >
              {busy === "photo" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            </button>
            <input ref={photoInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadPhoto} className="hidden" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight">{profile.full_name || profile.username}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 break-all">{profile.email}</p>
          </div>
        </div>
        <dl className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
              <dd className="text-sm font-medium break-words">{value || "–"}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          {t("HR changes the department, position and manager.", "HR ជាអ្នកកែប្រែនាយកដ្ឋាន មុខតំណែង និងអ្នកគ្រប់គ្រង។")}
        </p>
      </section>

      <form onSubmit={saveProfile} className={`${card} space-y-4`}>
        <h2 className="font-semibold">{t("Personal information", "ព័ត៌មានផ្ទាល់ខ្លួន")}</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("First name", "នាមខ្លួន")}>
            <input className={input} required value={form.first_name} onChange={set("first_name")} />
          </Field>
          <Field label={t("Last name", "នាមត្រកូល")}>
            <input className={input} required value={form.last_name} onChange={set("last_name")} />
          </Field>
          <Field label={t("First name in Khmer", "នាមខ្លួន (ខ្មែរ)")}>
            <input className={input} value={form.first_name_km} onChange={set("first_name_km")} />
          </Field>
          <Field label={t("Last name in Khmer", "នាមត្រកូល (ខ្មែរ)")}>
            <input className={input} value={form.last_name_km} onChange={set("last_name_km")} />
          </Field>
          <Field label={t("Phone", "ទូរសព្ទ")}>
            <input className={input} type="tel" value={form.phone} onChange={set("phone")} />
          </Field>
          <Field label={t("Date of birth", "ថ្ងៃខែឆ្នាំកំណើត")}>
            <input className={input} type="date" value={form.date_of_birth} onChange={set("date_of_birth")} />
          </Field>
          <Field label={t("Gender", "ភេទ")}>
            <select className={input} value={form.gender} onChange={set("gender")}>
              <option value="">{t("Not set", "មិនកំណត់")}</option>
              <option value="MALE">{t("Male", "ប្រុស")}</option>
              <option value="FEMALE">{t("Female", "ស្រី")}</option>
              <option value="OTHER">{t("Other", "ផ្សេងទៀត")}</option>
            </select>
          </Field>
          {isStudent && (
            <Field label={t("My teacher (can see my results)", "គ្រូរបស់ខ្ញុំ (អាចមើលលទ្ធផលខ្ញុំ)")}>
              <select className={input} value={form.teacher_id} onChange={set("teacher_id")}>
                <option value="">{t("None", "គ្មាន")}</option>
                {teachers.filter((x) => x.id !== profile.id).map((x) => (
                  <option key={x.id} value={x.id}>{x.full_name}</option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <button type="submit" disabled={busy === "profile"} className={button}>
          {busy === "profile" && <Loader2 className="w-4 h-4 animate-spin" />}
          {t("Save changes", "រក្សាទុក")}
        </button>
      </form>

      <form onSubmit={changePassword} className={`${card} space-y-4`}>
        <h2 className="font-semibold">{t("Change password", "ប្តូរពាក្យសម្ងាត់")}</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label={t("Current password", "ពាក្យសម្ងាត់បច្ចុប្បន្ន")}>
            <input className={input} type="password" autoComplete="current-password" required value={passwords.old} onChange={(e) => setPasswords({ ...passwords, old: e.target.value })} />
          </Field>
          <Field label={t("New password", "ពាក្យសម្ងាត់ថ្មី")}>
            <input className={input} type="password" autoComplete="new-password" required minLength={6} value={passwords.next} onChange={(e) => setPasswords({ ...passwords, next: e.target.value })} />
          </Field>
          <Field label={t("New password again", "ពាក្យសម្ងាត់ថ្មីម្តងទៀត")}>
            <input className={input} type="password" autoComplete="new-password" required minLength={6} value={passwords.again} onChange={(e) => setPasswords({ ...passwords, again: e.target.value })} />
          </Field>
        </div>
        <button type="submit" disabled={busy === "password"} className={button}>
          {busy === "password" && <Loader2 className="w-4 h-4 animate-spin" />}
          {t("Change password", "ប្តូរពាក្យសម្ងាត់")}
        </button>
      </form>
    </div>
  );
}
