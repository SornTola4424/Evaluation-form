"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Loader2, Plus, Target, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/app/providers";

interface Goal {
  id: number;
  title: string;
  description: string | null;
  due_date: string | null;
  progress_pct: string;
  status: string;
}

interface Discussion {
  meeting: { manager_name: string; meeting_at: string; notes: string | null } | null;
  goals: Goal[];
  can_edit: boolean;
}

interface GoalDraft {
  key: number;
  title: string;
  due_date: string;
}

const inputClass =
  "w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100";

let nextKey = 0;
const newGoal = (title = "", due_date = ""): GoalDraft => ({ key: nextKey++, title, due_date });

// The browser's local time in the format <input type="datetime-local"> needs
function toLocalInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || data.detail || "Could not save");
  return data;
}

function DiscussionForm({ url, data, onDone }: { url: string; data: Discussion; onDone: () => void }) {
  const { t } = useLanguage();
  const [meetingAt, setMeetingAt] = useState(
    toLocalInput(data.meeting ? new Date(data.meeting.meeting_at) : new Date())
  );
  const [notes, setNotes] = useState(data.meeting?.notes || "");
  const [goals, setGoals] = useState<GoalDraft[]>(
    data.goals.length ? data.goals.map((g) => newGoal(g.title, g.due_date || "")) : [newGoal()]
  );

  const save = useMutation({
    mutationFn: () =>
      send(url, "PUT", {
        meeting_at: new Date(meetingAt).toISOString(),
        notes,
        goals: goals.map((g) => ({ title: g.title, due_date: g.due_date || null })),
      }),
    onSuccess: () => {
      toast.success(t("Discussion saved", "បានរក្សាទុកការជជែក"));
      onDone();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const changeGoal = (key: number, change: Partial<GoalDraft>) =>
    setGoals((prev) => prev.map((g) => (g.key === key ? { ...g, ...change } : g)));

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 space-y-1">
        <span>{t("When did you meet?", "បានជួបនៅពេលណា?")}</span>
        <input
          type="datetime-local"
          required
          max={toLocalInput(new Date())}
          value={meetingAt}
          onChange={(e) => setMeetingAt(e.target.value)}
          className={`${inputClass} sm:max-w-64 block`}
        />
      </label>
      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 space-y-1">
        <span>{t("What was discussed", "អ្វីដែលបានជជែក")}</span>
        <textarea
          required
          minLength={5}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={inputClass}
        />
      </label>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
          {t("Next goals", "គោលដៅបន្ទាប់")}
        </legend>
        {goals.map((goal, i) => (
          <div key={goal.key} className="flex flex-wrap sm:flex-nowrap gap-2">
            <input
              aria-label={`Goal ${i + 1}`}
              required
              minLength={3}
              maxLength={300}
              placeholder={t("What should be achieved?", "ត្រូវសម្រេចអ្វី?")}
              value={goal.title}
              onChange={(e) => changeGoal(goal.key, { title: e.target.value })}
              className={inputClass}
            />
            <input
              aria-label={`Goal ${i + 1} due date`}
              type="date"
              value={goal.due_date}
              onChange={(e) => changeGoal(goal.key, { due_date: e.target.value })}
              className={`${inputClass} sm:w-44`}
            />
            {goals.length > 1 && (
              <button
                type="button"
                aria-label={`Remove goal ${i + 1}`}
                onClick={() => setGoals((prev) => prev.filter((g) => g.key !== goal.key))}
                className="p-2 text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
        {goals.length < 10 && (
          <button
            type="button"
            onClick={() => setGoals((prev) => [...prev, newGoal()])}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600"
          >
            <Plus className="h-3.5 w-3.5" /> {t("Add goal", "បន្ថែមគោលដៅ")}
          </button>
        )}
      </fieldset>

      <button
        type="submit"
        disabled={save.isPending}
        className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
      >
        {save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        {t("Save discussion", "រក្សាទុកការជជែក")}
      </button>
    </form>
  );
}

function GoalRow({ goal, onSaved }: { goal: Goal; onSaved: () => void }) {
  const { t } = useLanguage();
  const progress = Number(goal.progress_pct);
  const update = useMutation({
    mutationFn: (value: number) => send(`/api/proxy/v1/goals/${goal.id}/`, "PATCH", { progress_pct: value }),
    onSuccess: onSaved,
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <li className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{goal.title}</p>
        {goal.due_date && (
          <p className="text-xs text-slate-500">{t("Due", "ផុតកំណត់")} {goal.due_date}</p>
        )}
      </div>
      <label className="flex items-center gap-2 text-xs text-slate-500">
        {t("Progress", "វឌ្ឍនភាព")}
        <select
          aria-label={`Progress of ${goal.title}`}
          value={progress}
          disabled={update.isPending}
          onChange={(e) => update.mutate(Number(e.target.value))}
          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          {Array.from(new Set([0, 25, 50, 75, 100, progress]))
            .sort((a, b) => a - b)
            .map((value) => (
              <option key={value} value={value}>{value}%</option>
            ))}
        </select>
      </label>
    </li>
  );
}

/** The manager's talk with the employee about a published result, and the goals they agreed. */
export function DiscussionPanel({ resultId, awaiting }: { resultId: number; awaiting: boolean }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const url = `/api/proxy/v1/results/${resultId}/discussion/`;

  const { data } = useQuery<Discussion>({
    queryKey: ["discussion", resultId],
    queryFn: async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to load the discussion");
      return res.json();
    },
  });

  if (!data || (!data.meeting && !data.can_edit && !awaiting)) return null;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["discussion", resultId] });
  const showForm = data.can_edit && (editing || !data.meeting);

  return (
    <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <CalendarCheck className="h-5 w-5 text-blue-600" />
          {t("Discussion & Next Goals", "ការជជែក និងគោលដៅបន្ទាប់")}
        </h2>
        {data.can_edit && data.meeting && !editing && (
          <button type="button" onClick={() => setEditing(true)} className="text-xs font-semibold text-blue-600">
            {t("Edit", "កែ")}
          </button>
        )}
      </div>

      {showForm ? (
        <DiscussionForm
          url={url}
          data={data}
          onDone={() => {
            setEditing(false);
            refresh();
            queryClient.invalidateQueries({ queryKey: ["result-detail"] });
          }}
        />
      ) : data.meeting ? (
        <>
          <div className="text-sm text-slate-600 dark:text-slate-300">
            <p className="text-xs text-slate-500 mb-1">
              {new Date(data.meeting.meeting_at).toLocaleString()} • {data.meeting.manager_name}
            </p>
            <p className="whitespace-pre-line">{data.meeting.notes}</p>
          </div>
          <ul className="space-y-2">
            {data.goals.map((goal) => (
              <GoalRow key={goal.id} goal={goal} onSaved={refresh} />
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-slate-500 flex items-center gap-2">
          <Target className="h-4 w-4" />
          {t(
            "Your manager will meet you to discuss this result. You can acknowledge it afterwards, or appeal now.",
            "អ្នកគ្រប់គ្រងនឹងជួបអ្នកដើម្បីជជែកអំពីលទ្ធផលនេះ។ បន្ទាប់មកអ្នកអាចទទួលស្គាល់ ឬប្តឹងតវ៉ាឥឡូវនេះ។"
          )}
        </p>
      )}
    </section>
  );
}
