import { isSurveyCode } from "./labels";

export interface CycleProgress {
  id: number;
  code: string;
  name: string;
  status: string;
  cycle_forms: unknown[];
  assignments_count: number;
  submitted_count: number;
  results_count: number;
  approved_count: number;
}

export const isFinished = (cycle: { status: string }) =>
  ["PUBLISHED", "CLOSED", "CANCELLED"].includes(cycle.status);

export const STEPS: [string, string][] = [
  ["Forms", "ទម្រង់"],
  ["Assign", "ចាត់តាំង"],
  ["Answers", "ចម្លើយ"],
  ["Scores", "ពិន្ទុ"],
  ["Approval", "អនុម័ត"],
  ["Publish", "ប្រកាស"],
  ["Close", "បិទ"],
];

/** Where a review cycle is, and what HR does next. `step` is an index in STEPS. */
export function nextStep(c: CycleProgress): { step: number; en: string; km: string } | null {
  if (isSurveyCode(c.code)) return null;
  if (c.status === "CLOSED" || c.status === "CANCELLED") return { step: STEPS.length, en: "Finished", km: "បានបញ្ចប់" };
  if (c.status === "PUBLISHED")
    return {
      step: 6,
      en: "Managers discuss results with staff. Close the cycle when everyone is done.",
      km: "អ្នកគ្រប់គ្រងពិភាក្សាលទ្ធផលជាមួយបុគ្គលិក។ បិទវដ្តពេលរួចរាល់ទាំងអស់។",
    };
  if (!c.cycle_forms?.length)
    return { step: 0, en: "Choose the evaluation forms.", km: "ជ្រើសរើសទម្រង់វាយតម្លៃ។" };
  if (!c.assignments_count)
    return { step: 1, en: "Assign the evaluations to staff.", km: "ចាត់តាំងការវាយតម្លៃទៅបុគ្គលិក។" };
  if (!c.results_count) {
    const left = c.assignments_count - c.submitted_count;
    return left > 0
      ? {
          step: 2,
          en: `Waiting for ${left} of ${c.assignments_count} evaluations. Remind people, or calculate with the answers so far.`,
          km: `រង់ចាំ ${left} ក្នុងចំណោម ${c.assignments_count} ការវាយតម្លៃ។ អាចរំលឹក ឬគណនាតាមចម្លើយដែលមាន។`,
        }
      : { step: 3, en: "Everyone has answered. Calculate the scores.", km: "គ្រប់គ្នាបានឆ្លើយហើយ។ សូមគណនាពិន្ទុ។" };
  }
  const waiting = c.results_count - c.approved_count;
  if (waiting > 0)
    return {
      step: 4,
      en: `${waiting} of ${c.results_count} results wait for approval.`,
      km: `លទ្ធផល ${waiting} ក្នុងចំណោម ${c.results_count} កំពុងរង់ចាំអនុម័ត។`,
    };
  return { step: 5, en: "All results are approved. Publish them.", km: "លទ្ធផលទាំងអស់ត្រូវបានអនុម័ត។ សូមប្រកាស។" };
}
