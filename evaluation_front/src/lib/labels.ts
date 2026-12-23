// The words people read for the codes the database stores, in one place.
type Translate = (en: string, km: string) => string;

const RELATIONSHIPS: Record<string, [string, string]> = {
  SELF: ["Self", "ខ្លួនឯង"],
  MANAGER: ["Manager", "អ្នកគ្រប់គ្រង"],
  PEER: ["Peer", "មិត្តរួមការងារ"],
  SUBORDINATE: ["Subordinate", "បុគ្គលិកក្រោមឱវាទ"],
  STUDENT: ["Student", "សិស្សនិស្សិត"],
  EXTERNAL: ["Survey", "ស្ទង់មតិ"],
};

// The only three roles. Teachers and students are told apart by user_type, not by role.
const ROLES: Record<string, [string, string]> = {
  HR: ["HR", "ធនធានមនុស្ស"],
  MANAGER: ["Manager", "អ្នកគ្រប់គ្រង"],
  STAFF: ["Staff", "បុគ្គលិក"],
};

/** Roles that open the admin pages (users, cycles, results, reports, system settings). */
export const ADMIN_ROLES = ["HR"];
/** Role every new account starts with. */
export const DEFAULT_ROLES = ["STAFF"];

const STATUSES: Record<string, [string, string, string]> = {
  // cycles
  DRAFT: ["Draft", "ព្រាង", "slate"],
  OPEN: ["Open", "កំពុងបើក", "green"],
  ACTIVE: ["Open", "កំពុងបើក", "green"],
  IN_REVIEW: ["In review", "កំពុងពិនិត្យ", "amber"],
  CALIBRATION: ["Calibration", "កំពុងកែតម្រូវពិន្ទុ", "amber"],
  CLOSED: ["Closed", "បានបិទ", "slate"],
  CANCELLED: ["Cancelled", "បានបោះបង់", "slate"],
  // evaluations
  PENDING: ["Not started", "មិនទាន់ចាប់ផ្តើម", "slate"],
  IN_PROGRESS: ["In progress", "កំពុងបំពេញ", "amber"],
  SUBMITTED: ["Submitted", "បានដាក់ស្នើ", "green"],
  LOCKED: ["Submitted", "បានដាក់ស្នើ", "green"],
  RETURNED: ["Revision requested", "ត្រូវកែសម្រួល", "rose"],
  // results
  CALCULATED: ["Waiting for approval", "រង់ចាំអនុម័ត", "amber"],
  CALIBRATED: ["Adjusted, waiting for approval", "បានកែពិន្ទុ រង់ចាំអនុម័ត", "amber"],
  APPROVED: ["Approved", "បានអនុម័ត", "blue"],
  PUBLISHED: ["Published", "បានប្រកាស", "green"],
  DISPUTED: ["Appealed", "បានប្តឹងតវ៉ា", "rose"],
};

const TONES: Record<string, string> = {
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  green: "bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  rose: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
  blue: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
};

export const relationshipLabel = (code: string, t: Translate) =>
  RELATIONSHIPS[code] ? t(...RELATIONSHIPS[code]) : code;

export const roleLabel = (code: string, t: Translate) =>
  ROLES[code] ? t(...ROLES[code]) : code;

export const statusLabel = (code: string, t: Translate) => {
  const found = STATUSES[code];
  return found ? t(found[0], found[1]) : code;
};

export const statusTone = (code: string) => TONES[STATUSES[code]?.[2] ?? "slate"];

/** Survey cycles only collect answers from a form's public link; the rest are staff reviews. */
export const isSurveyCode = (cycleCode: string) => cycleCode.startsWith("CYC-FORM-");

export const isAdminUser = (
  user: { is_superuser?: boolean; is_staff?: boolean; roles?: string[] } | null | undefined
) =>
  Boolean(
    user?.is_superuser ||
      user?.is_staff ||
      user?.roles?.some((role) => ADMIN_ROLES.includes(role))
  );
