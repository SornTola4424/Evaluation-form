"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/app/providers";

interface OrgUnit {
  id: number;
  code: string;
  name: string;
  unit_type: string;
  parent_id: number | null;
  parent_name: string | null;
  is_active: boolean;
  members_count: number;
}

interface Position {
  id: number;
  code: string;
  title: string;
  is_active: boolean;
}

const UNIT_TYPES = ["COMPANY", "FACULTY", "DIVISION", "DEPARTMENT", "TEAM", "CLASS"];
const API = "/api/proxy/v1";
const field =
  "w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100";
const card = "rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4";
const primary =
  "inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50";

async function load<T>(path: string): Promise<T> {
  const res = await fetch(`${API}/${path}/`);
  if (!res.ok) throw new Error(`Failed to load ${path}`);
  return res.json();
}

/** Create (no id) or update one department or position. */
function useSave(path: string, onSaved: () => void) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: { id?: number; [key: string]: unknown }) => {
      const res = await fetch(id ? `${API}/${path}/${id}/` : `${API}/${path}/`, {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.detail || "Could not save");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [path] });
      toast.success(t("Saved", "បានរក្សាទុក"));
      onSaved();
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

const EMPTY_UNIT = { id: undefined as number | undefined, code: "", name: "", unit_type: "DEPARTMENT", parent_id: "" };
const EMPTY_POSITION = { id: undefined as number | undefined, code: "", title: "" };

export default function DepartmentsPage() {
  const { t } = useLanguage();
  const [unit, setUnit] = useState(EMPTY_UNIT);
  const [position, setPosition] = useState(EMPTY_POSITION);
  const units = useQuery({ queryKey: ["org-units"], queryFn: () => load<OrgUnit[]>("org-units") });
  const positions = useQuery({ queryKey: ["positions"], queryFn: () => load<Position[]>("positions") });
  const saveUnit = useSave("org-units", () => setUnit(EMPTY_UNIT));
  const savePosition = useSave("positions", () => setPosition(EMPTY_POSITION));

  const activeButton = (active: boolean, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
        active
          ? "bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-400"
          : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
      }`}
      title={active ? t("Click to deactivate", "ចុចដើម្បីបិទ") : t("Click to activate", "ចុចដើម្បីបើក")}
    >
      {active ? t("Active", "សកម្ម") : t("Inactive", "អសកម្ម")}
    </button>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
          <Building2 className="h-7 w-7 text-blue-600" />
          {t("Departments & Positions", "នាយកដ្ឋាន និងមុខតំណែង")}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {t(
            "Assign employees to these in Users, then choose departments when you create a cycle.",
            "ដាក់បុគ្គលិកចូលក្នុងទំព័រអ្នកប្រើប្រាស់ រួចជ្រើសនាយកដ្ឋានពេលបង្កើតវដ្តវាយតម្លៃ។"
          )}
        </p>
      </div>

      <div className={card}>
        <h2 className="font-bold text-slate-900 dark:text-white">{t("Departments", "នាយកដ្ឋាន")}</h2>
        <form
          className="grid sm:grid-cols-[1fr_2fr_1fr_1.5fr_auto] gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveUnit.mutate({ ...unit, parent_id: unit.parent_id ? Number(unit.parent_id) : null });
          }}
        >
          <input aria-label={t("Department code", "កូដនាយកដ្ឋាន")} required maxLength={50} placeholder={t("Code", "កូដ")} value={unit.code}
            onChange={(e) => setUnit({ ...unit, code: e.target.value })} className={field} />
          <input aria-label={t("Department name", "ឈ្មោះនាយកដ្ឋាន")} required maxLength={200} placeholder={t("Name", "ឈ្មោះ")} value={unit.name}
            onChange={(e) => setUnit({ ...unit, name: e.target.value })} className={field} />
          <select aria-label={t("Department type", "ប្រភេទនាយកដ្ឋាន")} value={unit.unit_type}
            onChange={(e) => setUnit({ ...unit, unit_type: e.target.value })} className={field}>
            {UNIT_TYPES.map((type) => <option key={type}>{type}</option>)}
          </select>
          <select aria-label={t("Part of", "ចំណុះឲ្យ")} value={unit.parent_id}
            onChange={(e) => setUnit({ ...unit, parent_id: e.target.value })} className={field}>
            <option value="">{t("Not part of another", "មិនស្ថិតក្រោមអង្គភាពផ្សេង")}</option>
            {units.data?.filter((u) => u.id !== unit.id).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <div className="flex gap-2">
            <button type="submit" disabled={saveUnit.isPending} className={primary}>
              {unit.id ? t("Save department", "រក្សាទុក") : t("Add department", "បន្ថែមនាយកដ្ឋាន")}
            </button>
            {unit.id && (
              <button type="button" onClick={() => setUnit(EMPTY_UNIT)} className="text-xs text-slate-500">
                {t("Cancel", "បោះបង់")}
              </button>
            )}
          </div>
        </form>

        {units.isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        ) : units.error ? (
          <p className="text-sm text-rose-600">{units.error.message}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase">
                <tr>
                  <th className="py-2 pr-4">{t("Code", "កូដ")}</th>
                  <th className="py-2 pr-4">{t("Name", "ឈ្មោះ")}</th>
                  <th className="py-2 pr-4">{t("Type", "ប្រភេទ")}</th>
                  <th className="py-2 pr-4">{t("Part of", "ស្ថិតក្រោម")}</th>
                  <th className="py-2 pr-4">{t("Employees", "បុគ្គលិក")}</th>
                  <th className="py-2 pr-4">{t("Status", "ស្ថានភាព")}</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                {units.data?.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2 pr-4 font-mono">{u.code}</td>
                    <td className="py-2 pr-4 font-semibold">{u.name}</td>
                    <td className="py-2 pr-4">{u.unit_type}</td>
                    <td className="py-2 pr-4">{u.parent_name || "—"}</td>
                    <td className="py-2 pr-4">{u.members_count}</td>
                    <td className="py-2 pr-4">
                      {activeButton(u.is_active, () => saveUnit.mutate({ id: u.id, is_active: !u.is_active }))}
                    </td>
                    <td className="py-2 text-right">
                      <button type="button" className="font-semibold text-blue-600"
                        onClick={() => setUnit({ id: u.id, code: u.code, name: u.name, unit_type: u.unit_type, parent_id: u.parent_id ? String(u.parent_id) : "" })}>
                        {t("Edit", "កែ")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className={card}>
        <h2 className="font-bold text-slate-900 dark:text-white">{t("Positions", "មុខតំណែង")}</h2>
        <form
          className="grid sm:grid-cols-[1fr_2fr_auto] gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            savePosition.mutate(position);
          }}
        >
          <input aria-label={t("Position code", "កូដតួនាទី")} required maxLength={50} placeholder={t("Code", "កូដ")} value={position.code}
            onChange={(e) => setPosition({ ...position, code: e.target.value })} className={field} />
          <input aria-label={t("Position title", "ឈ្មោះតួនាទី")} required maxLength={200} placeholder={t("Title", "ចំណងជើង")} value={position.title}
            onChange={(e) => setPosition({ ...position, title: e.target.value })} className={field} />
          <div className="flex gap-2">
            <button type="submit" disabled={savePosition.isPending} className={primary}>
              {position.id ? t("Save position", "រក្សាទុក") : t("Add position", "បន្ថែមមុខតំណែង")}
            </button>
            {position.id && (
              <button type="button" onClick={() => setPosition(EMPTY_POSITION)} className="text-xs text-slate-500">
                {t("Cancel", "បោះបង់")}
              </button>
            )}
          </div>
        </form>
        {positions.error && <p className="text-sm text-rose-600">{positions.error.message}</p>}
        <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs text-slate-700 dark:text-slate-300">
          {positions.data?.map((p) => (
            <li key={p.id} className="py-2 flex items-center gap-4">
              <span className="font-mono w-28">{p.code}</span>
              <span className="font-semibold flex-1">{p.title}</span>
              {activeButton(p.is_active, () => savePosition.mutate({ id: p.id, is_active: !p.is_active }))}
              <button type="button" className="font-semibold text-blue-600"
                onClick={() => setPosition({ id: p.id, code: p.code, title: p.title })}>
                {t("Edit", "កែ")}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
