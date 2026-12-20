"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  BellRing,
  Calculator,
  FileText,
  Loader2,
  Play,
  Plus,
  RotateCw,
  Send,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/app/providers";
import { StatusBadge } from "@/components/ui/status-badge";
import { STEPS, isFinished, nextStep } from "@/lib/cycle-steps";
import { isSurveyCode, relationshipLabel } from "@/lib/labels";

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
  submitted_count: number;
  results_count: number;
  approved_count: number;
  cycle_forms: CycleFormLink[];
  scopes: { org_unit_id: number | null; org_unit_name?: string }[];
}

interface OrgUnit {
  id: number;
  name: string;
  is_active: boolean;
  members_count: number;
}

type EvaluatorGroup = "SELF" | "MANAGER" | "PEER" | "SUBORDINATE";

interface CycleFormLink {
  form_id: number;
  form_name?: string;
  relationship_type: string;
  weight_in_final: string | number;
}

interface PublishedForm {
  id: number;
  code: string;
  name: string;
}

type FormChoices = Record<EvaluatorGroup, { formId: string; weight: string }>;

const EVALUATOR_GROUPS: { key: EvaluatorGroup; label: string; hint: string }[] = [
  { key: "SELF", label: "Self", hint: "Each employee evaluates themselves" },
  { key: "MANAGER", label: "Manager", hint: "The direct manager evaluates the employee" },
  { key: "PEER", label: "Peer", hint: "Teammates with the same manager (up to 5), anonymous" },
  { key: "SUBORDINATE", label: "Subordinate", hint: "Employees evaluate their manager, anonymous" },
];

const NO_FORMS: FormChoices = {
  SELF: { formId: "", weight: "30" },
  MANAGER: { formId: "", weight: "70" },
  PEER: { formId: "", weight: "20" },
  SUBORDINATE: { formId: "", weight: "20" },
};

const toCycleForms = (choices: FormChoices) =>
  EVALUATOR_GROUPS.filter((g) => choices[g.key].formId).map((g) => ({
    relationship_type: g.key,
    form_id: Number(choices[g.key].formId),
    weight_in_final: choices[g.key].weight,
  }));

const daysFromToday = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function DepartmentsPicker({
  units,
  value,
  onChange,
}: {
  units: OrgUnit[];
  value: number[];
  onChange: (next: number[]) => void;
}) {
  const { t } = useLanguage();
  return (
    <fieldset className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
      <legend className="font-semibold text-slate-700 dark:text-slate-300 px-1">{t("Departments taking part", "នាយកដ្ឋានចូលរួម")}</legend>
      <p className="text-[11px] text-slate-400">
        {value.length === 0 ? "None ticked: every department takes part." : "Units inside a ticked department are included."}
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 max-h-32 overflow-y-auto">
        {units.map((u) => (
          <label key={u.id} className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={value.includes(u.id)}
              onChange={(e) => onChange(e.target.checked ? [...value, u.id] : value.filter((id) => id !== u.id))}
            />
            {u.name} ({u.members_count})
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const isSurvey = (cycle: Cycle) => isSurveyCode(cycle.code);

function CycleSteps({ cycle }: { cycle: Cycle }) {
  const { t } = useLanguage();
  const next = nextStep(cycle);
  if (!next) return null;
  return (
    <div className="space-y-3">
      <ol className="flex gap-1.5">
        {STEPS.map(([en, km], i) => (
          <li key={en} className="flex-1 min-w-0" aria-current={i === next.step ? "step" : undefined}>
            <div
              className={`h-1.5 rounded-full ${
                i < next.step ? "bg-green-600" : i === next.step ? "bg-blue-600" : "bg-slate-200 dark:bg-slate-700"
              }`}
            />
            <span
              className={`hidden sm:block mt-1.5 text-[11px] truncate ${
                i === next.step ? "font-semibold text-blue-700 dark:text-blue-400" : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {t(en, km)}
            </span>
          </li>
        ))}
      </ol>
      {next.step < STEPS.length && (
        <p className="text-sm text-slate-700 dark:text-slate-300">
          <strong className="font-semibold">{t("Next", "បន្ទាប់")}:</strong> {t(next.en, next.km)}
        </p>
      )}
    </div>
  );
}

function CycleFormsPicker({
  forms,
  value,
  onChange,
}: {
  forms: PublishedForm[];
  value: FormChoices;
  onChange: (next: FormChoices) => void;
}) {
  const { t } = useLanguage();
  const used = EVALUATOR_GROUPS.filter((g) => value[g.key].formId);
  const total = used.reduce((sum, g) => sum + (Number(value[g.key].weight) || 0), 0);
  return (
    <div className="space-y-2">
      {EVALUATOR_GROUPS.map((g) => (
        <div key={g.key} className="grid grid-cols-[1fr_64px] sm:grid-cols-[1fr_1.6fr_72px] gap-2 items-center">
          <div className="col-span-2 sm:col-span-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300 block">{g.label}</span>
            <span className="text-[11px] text-slate-400 leading-tight block">{g.hint}</span>
          </div>
          <select
            aria-label={`${g.label} form`}
            value={value[g.key].formId}
            onChange={(e) => onChange({ ...value, [g.key]: { ...value[g.key], formId: e.target.value } })}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
          >
            <option value="">{t("Not used", "មិនប្រើ")}</option>
            {forms.map((f) => (
              <option key={f.id} value={f.id}>{f.name} ({f.code})</option>
            ))}
          </select>
          <input
            aria-label={`${g.label} weight`}
            title={t("Weight in the final score", "ទម្ងន់ក្នុងពិន្ទុចុងក្រោយ")}
            type="number"
            min="1"
            max="100"
            required
            disabled={!value[g.key].formId}
            value={value[g.key].weight}
            onChange={(e) => onChange({ ...value, [g.key]: { ...value[g.key], weight: e.target.value } })}
            className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl disabled:opacity-40"
          />
        </div>
      ))}
      {total > 0 && (
        <p className="text-slate-500 dark:text-slate-400">
          {t("Share of the final score:", "ចំណែកក្នុងពិន្ទុចុងក្រោយ៖")}{" "}
          <strong className="font-semibold">
            {used.map((g) => `${g.label} ${Math.round((Number(value[g.key].weight) / total) * 100)}%`).join(" · ")}
          </strong>
        </p>
      )}
      {forms.length === 0 && (
        <p className="text-amber-600">{t("No published form yet. Create and publish one on the Forms page first.", "មិនទាន់មានទម្រង់ផ្សាយទេ។ សូមបង្កើត និងផ្សាយទម្រង់មួយជាមុនសិន។")}</p>
      )}
    </div>
  );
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

export default function ReviewCyclesPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [types, setTypes] = useState<EvalType[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("CURRENT");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [actionLoading, setActionLoading] = useState<number | null>(null);

  // Form state
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [typeId, setTypeId] = useState<number | "">("");
  const [periodId, setPeriodId] = useState<number | "">("");
  const [startDate, setStartDate] = useState(daysFromToday(0));
  const [endDate, setEndDate] = useState(daysFromToday(90));
  const [selfDeadline, setSelfDeadline] = useState(daysFromToday(30));
  const [evalDeadline, setEvalDeadline] = useState(daysFromToday(45));
  const [calibDeadline, setCalibDeadline] = useState(daysFromToday(60));
  const [releaseDate, setReleaseDate] = useState(daysFromToday(75));
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [publishedForms, setPublishedForms] = useState<PublishedForm[]>([]);
  const [formChoices, setFormChoices] = useState<FormChoices>(NO_FORMS);
  const [units, setUnits] = useState<OrgUnit[]>([]);
  const [unitIds, setUnitIds] = useState<number[]>([]);
  const [formsCycle, setFormsCycle] = useState<Cycle | null>(null);

  const fetchCycles = async () => {
    try {
      const res = await fetch("/api/proxy/v1/cycles/");
      if (res.ok) {
        const data = await res.json();
        setCycles(Array.isArray(data) ? data : (Array.isArray(data?.results) ? data.results : []));
      }
    } catch {
      toast.error(t("Failed to load evaluation cycles", "ទាញវដ្តវាយតម្លៃមិនបាន"));
    } finally {
      setLoading(false);
    }
  };

  const fetchLookups = async () => {
    try {
      const [pRes, tRes, fRes, uRes] = await Promise.all([
        fetch("/api/proxy/v1/academic-periods/"),
        fetch("/api/proxy/v1/evaluation-types/"),
        fetch("/api/proxy/v1/forms/?scope=templates"),
        fetch("/api/proxy/v1/org-units/")
      ]);
      if (fRes.ok) setPublishedForms(await fRes.json());
      if (uRes.ok) setUnits(((await uRes.json()) as OrgUnit[]).filter((u) => u.is_active));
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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sets state only after the request returns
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
          cycle_forms: toCycleForms(formChoices),
          org_unit_ids: unitIds,
        }),
      });
      if (res.ok) {
        toast.success(t("Evaluation cycle created successfully", "បានបង្កើតវដ្តវាយតម្លៃ"));
        setShowCreateModal(false);
        setCode("");
        setName("");
        fetchCycles();
      } else {
        const err = await res.json();
        toast.error(err.error || err.detail || "Failed to create cycle");
      }
    } catch {
      toast.error(t("Network error creating cycle", "បញ្ហាបណ្តាញ បង្កើតវដ្តមិនបាន"));
    }
  };

  const openCreateModal = () => {
    setFormChoices(NO_FORMS);
    setUnitIds([]);
    setShowCreateModal(true);
  };

  const openFormsModal = (cycle: Cycle) => {
    const choices: FormChoices = { ...NO_FORMS };
    (cycle.cycle_forms || []).forEach((link) => {
      if (link.relationship_type in choices) {
        choices[link.relationship_type as EvaluatorGroup] = {
          formId: String(link.form_id),
          weight: String(Number(link.weight_in_final)),
        };
      }
    });
    setFormChoices(choices);
    setUnitIds((cycle.scopes || []).flatMap((s) => (s.org_unit_id ? [s.org_unit_id] : [])));
    setFormsCycle(cycle);
  };

  const handleSaveForms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formsCycle) return;
    try {
      const res = await fetch(`/api/proxy/v1/cycles/${formsCycle.id}/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycle_forms: toCycleForms(formChoices), org_unit_ids: unitIds }),
      });
      if (res.ok) {
        toast.success(t("Evaluation forms saved", "បានរក្សាទុកទម្រង់វាយតម្លៃ"));
        setFormsCycle(null);
        fetchCycles();
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to save forms");
      }
    } catch {
      toast.error(t("Network error saving forms", "បញ្ហាបណ្តាញ រក្សាទុកទម្រង់មិនបាន"));
    }
  };

  // Assign, remind, calculate, publish and close all work the same way
  const runAction = async (cycle: Cycle, action: string) => {
    if (action === "publish-results" && !confirm(t(
      `Publish the results of "${cycle.name}"? Employees will see them at once.`,
      `ប្រកាសលទ្ធផល "${cycle.name}"? បុគ្គលិកនឹងឃើញភ្លាមៗ។`
    ))) return;
    if (action === "close" && !confirm(t(
      `Close "${cycle.name}"? It becomes read-only.`,
      `បិទ "${cycle.name}"? វានឹងអាចមើលបានតែប៉ុណ្ណោះ។`
    ))) return;
    setActionLoading(cycle.id);
    try {
      const res = await fetch(`/api/proxy/v1/cycles/${cycle.id}/${action}/`, { method: "POST" });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message);
        fetchCycles();
      } else {
        toast.error(data.detail || data.error || "The action failed");
      }
    } catch {
      toast.error(t("The server cannot be reached", "មិនអាចភ្ជាប់ម៉ាស៊ីនបម្រើ"));
    } finally {
      setActionLoading(null);
    }
  };

  const inTab = (c: Cycle, tab: string) =>
    tab === "SURVEYS" ? isSurvey(c) : !isSurvey(c) && (c.status === "CLOSED" || c.status === "CANCELLED") === (tab === "CLOSED");
  const filteredCycles = cycles.filter((c) => inTab(c, statusFilter));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t("Review Cycles", "វដ្តវាយតម្លៃ")}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t("Each cycle shows where it is and what to do next.", "វដ្តនីមួយៗបង្ហាញថាដល់ណា និងត្រូវធ្វើអ្វីបន្ទាប់។")}
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" />
          {t("New Evaluation Cycle", "បង្កើតវដ្តថ្មី")}
        </button>
      </div>

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {([
          ["CURRENT", t("Current", "បច្ចុប្បន្ន")],
          ["CLOSED", t("Closed", "បានបិទ")],
          ["SURVEYS", t("Surveys", "ការស្ទង់មតិ")],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setStatusFilter(key)}
            className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${
              statusFilter === key
                ? "border-blue-600 text-blue-600 dark:text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {label} ({cycles.filter((c) => inTab(c, key)).length})
          </button>
        ))}
      </div>

      {/* Cycles List */}
      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      ) : filteredCycles.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
          <RotateCw className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm text-slate-500">
            {statusFilter === "CURRENT"
              ? t("No review is running. Create a cycle to start one.", "គ្មានវដ្តកំពុងដំណើរការ។ សូមបង្កើតវដ្តថ្មី។")
              : t("Nothing here yet.", "មិនទាន់មានទេ។")}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredCycles.map((cycle) => {
            const step = nextStep(cycle)?.step;
            const busy = actionLoading === cycle.id;
            const actionButton = (atStep: number[], label: string, Icon: React.ElementType, onClick: () => void) => {
              const isNext = step !== undefined && atStep.includes(step);
              return (
                <button
                  onClick={onClick}
                  disabled={busy}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 ${
                    isNext
                      ? "bg-blue-600 hover:bg-blue-700 text-white"
                      : "border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {busy && isNext ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Icon className="w-3.5 h-3.5" />}
                  {label}
                </button>
              );
            };
            return (
              <div
                key={cycle.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white break-words">{cycle.name}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                      {cycle.code} · {cycle.start_date} – {cycle.end_date}
                    </p>
                  </div>
                  <StatusBadge status={cycle.status} />
                </div>

                <CycleSteps cycle={cycle} />

                <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div className="col-span-2 min-w-0">
                    <dt className="text-slate-500 dark:text-slate-400">{t("Forms and weights", "ទម្រង់ និងទម្ងន់")}</dt>
                    <dd className="font-medium mt-0.5 break-words">
                      {cycle.cycle_forms?.length
                        ? cycle.cycle_forms
                            .map((l) => `${relationshipLabel(l.relationship_type, t)} – ${l.form_name} (${Number(l.weight_in_final)})`)
                            .join(" · ")
                        : t("None chosen", "មិនទាន់ជ្រើសរើស")}
                    </dd>
                  </div>
                  {!isSurvey(cycle) && (
                    <div className="min-w-0">
                      <dt className="text-slate-500 dark:text-slate-400">{t("Departments", "នាយកដ្ឋាន")}</dt>
                      <dd className="font-medium mt-0.5 break-words">
                        {cycle.scopes?.map((s) => s.org_unit_name).filter(Boolean).join(", ") || t("All", "ទាំងអស់")}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">{t("Evaluations submitted", "ការវាយតម្លៃបានដាក់ស្នើ")}</dt>
                    <dd className="font-medium mt-0.5 tabular-nums">
                      {cycle.submitted_count} / {cycle.assignments_count}
                      {cycle.evaluator_deadline && !isFinished(cycle) && ` · ${t("due", "កំណត់")} ${cycle.evaluator_deadline}`}
                    </dd>
                  </div>
                </dl>

                {!isSurvey(cycle) && cycle.status !== "CLOSED" && (
                  <div className="flex flex-wrap gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                    {!isFinished(cycle) && (
                      <>
                        {cycle.assignments_count === 0 &&
                          actionButton([0], t("Forms & departments", "ទម្រង់ និងនាយកដ្ឋាន"), FileText, () => openFormsModal(cycle))}
                        {actionButton([1], t("Assign", "ចាត់តាំង"), Play, () => runAction(cycle, "generate-assignments"))}
                        {cycle.submitted_count < cycle.assignments_count &&
                          actionButton([2], t("Remind", "រំលឹក"), BellRing, () => runAction(cycle, "remind"))}
                        {actionButton([3], t("Calculate", "គណនា"), Calculator, () => runAction(cycle, "calculate-results"))}
                        {step === 4 &&
                          actionButton([4], t("Review scores", "ពិនិត្យពិន្ទុ"), SlidersHorizontal, () =>
                            router.push(`/admin/calibration?cycle=${cycle.id}`)
                          )}
                        {actionButton([5], t("Publish", "ប្រកាស"), Send, () => runAction(cycle, "publish-results"))}
                      </>
                    )}
                    {cycle.status === "PUBLISHED" &&
                      actionButton([6], t("Close Cycle", "បិទវដ្ត"), Archive, () => runAction(cycle, "close"))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Cycle Forms Modal */}
      {formsCycle && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveForms}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 text-xs max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t("Forms for", "ទម្រង់សម្រាប់")} {formsCycle.name}</h3>
            <CycleFormsPicker forms={publishedForms} value={formChoices} onChange={setFormChoices} />
            <DepartmentsPicker units={units} value={unitIds} onChange={setUnitIds} />
            <div className="flex justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setFormsCycle(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
              >
                {t("Cancel", "បោះបង់")}
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium">
                {t("Save Forms", "រក្សាទុកទម្រង់")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Cycle Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t("Create Evaluation Cycle", "បង្កើតវដ្តវាយតម្លៃ")}</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCycle} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">{t("Cycle Code", "កូដវដ្ត")}</label>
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
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">{t("Evaluation Type", "ប្រភេទវាយតម្លៃ")}</label>
                  <select
                    required
                    value={typeId}
                    onChange={(e) => setTypeId(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  >
                    <option value="">{t("Select type...", "ជ្រើសប្រភេទ...")}</option>
                    {(Array.isArray(types) ? types : []).map((type) => (
                      <option key={type.id} value={type.id}>{type.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">{t("Cycle Name", "ឈ្មោះវដ្ត")}</label>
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
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">{t("Academic Period", "ឆ្នាំសិក្សា")}</label>
                <select
                  value={periodId}
                  onChange={(e) => setPeriodId(e.target.value ? Number(e.target.value) : "")}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                >
                  <option value="">{t("None / Optional", "គ្មាន / ស្រេចចិត្ត")}</option>
                  {(Array.isArray(periods) ? periods : []).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">{t("Start Date", "ថ្ងៃចាប់ផ្តើម")}</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">{t("End Date", "ថ្ងៃបញ្ចប់")}</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300 block">
                  {t("Evaluation Forms & Weights", "ទម្រង់ និងទម្ងន់")}
                </span>
                <CycleFormsPicker forms={publishedForms} value={formChoices} onChange={setFormChoices} />
              </div>

              <DepartmentsPicker units={units} value={unitIds} onChange={setUnitIds} />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">{t("Self-Review Deadline", "ថ្ងៃកំណត់វាយតម្លៃខ្លួនឯង")}</label>
                  <input
                    type="date"
                    value={selfDeadline}
                    onChange={(e) => setSelfDeadline(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">{t("Results Release Date", "ថ្ងៃប្រកាសលទ្ធផល")}</label>
                  <input
                    type="date"
                    value={releaseDate}
                    onChange={(e) => setReleaseDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">{t("Evaluator Deadline", "ថ្ងៃកំណត់សម្រាប់អ្នកវាយតម្លៃ")}</label>
                  <input
                    type="date"
                    value={evalDeadline}
                    onChange={(e) => setEvalDeadline(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">{t("Calibration Deadline", "ថ្ងៃកំណត់កែតម្រូវពិន្ទុ")}</label>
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
                  {t("Also hide student responses when only a few answered (peer and subordinate always are)", "លាក់ចម្លើយសិស្សផងដែរ ពេលមានអ្នកឆ្លើយតិច (មិត្តរួមការងារ និងបុគ្គលិកក្រោមឱវាទ តែងតែលាក់)")}
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t("Cancel", "បោះបង់")}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium"
                >
                  {t("Create Cycle", "បង្កើតវដ្ត")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
