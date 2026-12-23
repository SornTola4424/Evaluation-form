/* eslint-disable @typescript-eslint/no-explicit-any -- the API answers are plain JSON, read field by field */
import { test, expect, Browser, Page, Locator } from '@playwright/test';

/**
 * Fills the whole system with data, every record entered on screen, signed in as the
 * person who would really enter it. Start from an empty database (only admin):
 *
 *   cd Evaluation_backend && venv/bin/python khmer_reset_data.py --yes
 *   cd evaluation_front  && npx playwright test full-system --headed
 *
 * People: admin (HR), 5 managers, 25 staff. Username = first name, password 12345678.
 *
 *   1  HR: head office + 5 departments, 3 positions, 30 people, one system setting
 *   2  everyone completes their own profile (Khmer name, phone, birthday, gender, photo)
 *   3  HR builds the annual and probation forms; a staff member builds and shares a survey
 *   4  the survey is answered by staff and by guests from its public link
 *   5  Annual Review 2026: assigned, every evaluation filled in, one sent back and fixed
 *   6  scores calculated and calibrated, approved by managers and HR, published
 *   7  managers hold review discussions and set goals; staff update goals, acknowledge,
 *      two appeal (one accepted, one rejected); the cycle is closed
 *   8  Mid-year Review 2027: open, partly done, some drafts, late self-reviews, reminders
 *   9  Probation Review 2027: prepared but not started
 *  10  HR looks at reports and the activity log
 */
const API = '/api/proxy/v1';
const PASSWORD = '12345678';
const ADMIN = { username: 'admin', password: process.env.ADMIN_PASSWORD ?? 'admin123' };
const SHOTS = process.env.E2E_SHOTS;

test.describe.configure({ mode: 'serial' });
test.setTimeout(60 * 60 * 1000);
test.use({
  launchOptions: { slowMo: Number(process.env.SLOWMO ?? 0) },
  actionTimeout: 15000,
  navigationTimeout: 30000,
  viewport: { width: 1366, height: 860 },
});

// ---------------------------------------------------------------------------------------------
const HEAD_OFFICE = { code: 'HQ', name: 'Head Office - ការិយាល័យកណ្តាល' };
const DEPARTMENTS = [
  { code: 'FIN', name: 'Finance - ហិរញ្ញវត្ថុ' },
  { code: 'MKT', name: 'Marketing - ទីផ្សារ' },
  { code: 'SAL', name: 'Sales - ផ្នែកលក់' },
  { code: 'ITS', name: 'IT Support - ជំនួយបច្ចេកទេស' },
  { code: 'OPS', name: 'Operations - ប្រតិបត្តិការ' },
];
const POSITIONS = [
  { code: 'MGR', title: 'Department Manager' },
  { code: 'SNR', title: 'Senior Officer' },
  { code: 'OFF', title: 'Officer' },
];

type Person = {
  username: string; first: string; last: string; km: [string, string]; gender: 'MALE' | 'FEMALE';
  dept: number; role: 'MANAGER' | 'STAFF'; level: number; id?: number;
};
// [first, last, Khmer first, Khmer last, gender, how well they did this year (2-5)]
const MANAGER_ROWS: [string, string, string, string, 'MALE' | 'FEMALE', number][] = [
  ['Bunthoeun', 'Heng', 'ប៊ុនធឿន', 'ហេង', 'MALE', 4],
  ['Sreymom', 'Phan', 'ស្រីមុំ', 'ផាន់', 'FEMALE', 5],
  ['Rathana', 'Kim', 'រតនា', 'គឹម', 'FEMALE', 4],
  ['Vibol', 'Nhem', 'វិបុល', 'ញឹម', 'MALE', 3],
  ['Chanthou', 'Long', 'ចន្ធូ', 'ឡុង', 'FEMALE', 4],
];
const STAFF_ROWS: [string, string, string, string, 'MALE' | 'FEMALE', number][] = [
  ['Dara', 'Meas', 'ដារ៉ា', 'មាស', 'MALE', 5], ['Sophea', 'Nov', 'សុភា', 'នូវ', 'FEMALE', 4],
  ['Pisey', 'Ros', 'ពិសី', 'រស់', 'FEMALE', 4], ['Vanna', 'Yim', 'វណ្ណា', 'យឹម', 'MALE', 3],
  ['Kimly', 'Sar', 'គីមលី', 'សារ', 'FEMALE', 4],
  ['Sokun', 'Touch', 'សុគន្ធ', 'ទូច', 'FEMALE', 5], ['Rachana', 'Prak', 'រចនា', 'ប្រាក់', 'FEMALE', 4],
  ['Makara', 'Sok', 'មករា', 'សុខ', 'MALE', 3], ['Nimol', 'Pen', 'និមល', 'ប៉ែន', 'MALE', 4],
  ['Thida', 'Chhay', 'ធីតា', 'ឆាយ', 'FEMALE', 2],
  ['Piseth', 'Hun', 'ពិសិដ្ឋ', 'ហ៊ុន', 'MALE', 4], ['Sreyleak', 'Mao', 'ស្រីល័ក្ខ', 'ម៉ៅ', 'FEMALE', 5],
  ['Veasna', 'Ly', 'វាសនា', 'លី', 'MALE', 3], ['Bopha', 'Keo', 'បុប្ផា', 'កែវ', 'FEMALE', 4],
  ['Kosal', 'Yin', 'កុសល', 'យិន', 'MALE', 4],
  ['Chenda', 'Som', 'ចិន្តា', 'សោម', 'FEMALE', 4], ['Ratha', 'Nuon', 'រដ្ឋា', 'នួន', 'MALE', 5],
  ['Sovann', 'Pich', 'សុវណ្ណ', 'ពេជ្រ', 'MALE', 3], ['Leakhena', 'Ung', 'លក្ខិណា', 'អ៊ុង', 'FEMALE', 4],
  ['Samnang', 'Chim', 'សំណាង', 'ជឹម', 'MALE', 4],
  ['Sothy', 'Kong', 'សុធី', 'គង់', 'MALE', 4], ['Kunthea', 'Oum', 'គន្ធា', 'អ៊ុំ', 'FEMALE', 3],
  ['Rithy', 'Sun', 'រិទ្ធី', 'ស៊ុន', 'MALE', 5], ['Dalin', 'Hor', 'ដាលីន', 'ហោ', 'FEMALE', 4],
  ['Vuthy', 'Chan', 'វុទ្ធី', 'ចាន់', 'MALE', 3],
];
const person = (row: (typeof STAFF_ROWS)[number], dept: number, role: Person['role']): Person => ({
  username: row[0].toLowerCase(), first: row[0], last: row[1], km: [row[2], row[3]], gender: row[4],
  level: row[5], dept, role,
});
const managers = MANAGER_ROWS.map((r, i) => person(r, i, 'MANAGER'));
const staff = STAFF_ROWS.map((r, n) => person(r, Math.floor(n / 5), 'STAFF'));
const everyone = [...managers, ...staff];
const fullName = (p: Person) => `${p.first} ${p.last}`;
const managerOf = (p: Person) => managers[p.dept];
const byName = (first: string) => everyone.find((p) => p.first === first)!;

const FORMS = {
  annual: { code: 'FORM-ANNUAL', name: 'Annual Performance Review - ការវាយតម្លៃការងារប្រចាំឆ្នាំ' },
  probation: { code: 'FORM-PROBATION', name: 'Probation Review - ការវាយតម្លៃរយៈពេលសាកល្បង' },
  survey: { code: 'SURVEY-OFFICE-2026', name: 'Office Satisfaction Survey 2026 - ការស្ទង់មតិការិយាល័យ' },
};
const CYCLES = {
  annual: { code: 'ANNUAL-2026', name: 'Annual Review 2026 - ការវាយតម្លៃប្រចាំឆ្នាំ ២០២៦' },
  midyear: { code: 'MIDYEAR-2027', name: 'Mid-year Review 2027 - ការវាយតម្លៃពាក់កណ្តាលឆ្នាំ ២០២៧' },
  probation: { code: 'PROBATION-2027', name: 'Probation Review 2027 - ការវាយតម្លៃសាកល្បង ២០២៧' },
};
const Q = {
  quality: 'Delivers quality work on time',
  team: 'Works well with the team',
  customer: 'Serves customers and colleagues well',
  training: 'Most useful training next year',
  strengths: 'Main strengths',
  goals: 'Met the goals agreed last year',
  achievement: 'Describe the main achievement',
};
const ids: Record<string, number> = {};

// ---------------------------------------------------------------------------------------------
let hr: Page;
const sessions = new Map<string, Page>();
let browserRef: Browser;

async function signIn(username: string, password = PASSWORD) {
  const page = await (await browserRef.newContext({ baseURL: 'http://localhost:3000' })).newPage();
  page.on('dialog', (d) => d.accept());
  await page.goto('/login');
  await page.fill('input[type="text"]', username);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard');
  return page;
}

/** One window per person at a time; a few stay open at most, to keep Chrome light. */
async function as(p: Person) {
  let page = sessions.get(p.username);
  if (!page || page.isClosed()) {
    if (sessions.size >= 6) {
      const [oldest, old] = sessions.entries().next().value!;
      sessions.delete(oldest);
      if (!old.isClosed()) await old.context().close();
    }
    page = await signIn(p.username);
  } else {
    sessions.delete(p.username); // move to the end: most recently used
  }
  sessions.set(p.username, page);
  return page;
}

async function api(page: Page, method: string, path: string, data?: unknown) {
  return page.evaluate(
    async ([m, url, body]) => {
      const res = await fetch(url as string, {
        method: m as string,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: res.status, body: await res.json().catch(() => null) };
    },
    [method, API + path, data] as const
  );
}
const list = (body: any) => {
  const rows = body?.results ?? body;
  if (!Array.isArray(rows)) throw new Error(`Expected a list, got ${JSON.stringify(body)?.slice(0, 300)}`);
  return rows as any[];
};
async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

/** The input, select or textarea right after a label (these forms do not link the two). */
function field(scope: Page | Locator, label: string) {
  return scope
    .locator(`xpath=.//label[contains(normalize-space(.), "${label}")]/following-sibling::*[self::input or self::select or self::textarea][1]`)
    .last();
}
/** A control inside one question: the innermost box holding both the question's text and that control. */
const inQ = (page: Page, text: string, control: Locator) =>
  page.locator('div').filter({ hasText: text }).filter({ has: control }).last().locator(control);

const cycleCard = (page: Page, code: string, button: string) =>
  page.locator('div.rounded-2xl').filter({ hasText: code }).filter({ has: page.getByRole('button', { name: button }) }).last();

const clamp = (n: number) => Math.max(1, Math.min(5, n));
/** What an evaluator gives: the evaluatee's level, a little higher or lower depending on who. */
const ratingFor = (evaluator: Person | undefined, evaluateeId: number, relationship: string) => {
  const target = everyone.find((p) => p.id === evaluateeId)!;
  const nudge = relationship === 'SELF' ? 0 : ((everyone.indexOf(evaluator!) + everyone.indexOf(target)) % 3) - 1;
  return clamp(target.level + nudge);
};

// ---------------------------------------------------------------------------------------------
test.beforeAll(async ({ browser }) => {
  browserRef = browser;
  hr = await signIn(ADMIN.username, ADMIN.password);
});
test.afterAll(async () => {
  for (const page of sessions.values()) if (!page.isClosed()) await page.context().close();
});

const loadPeople = async () => {
  const users = list((await api(hr, 'GET', '/admin/users/')).body);
  for (const p of everyone) p.id = users.find((u: any) => u.username === p.username)?.id;
  return users;
};

test('1. HR sets up the departments, positions, all 30 people and a system setting', async () => {
  expect((await api(hr, 'GET', '/users/me/')).body.roles).toContain('HR');
  if ((await loadPeople()).length >= 31) return; // entered by an earlier run

  await hr.goto('/admin/departments');
  const addUnit = async (code: string, name: string, parent?: string) => {
    await hr.getByLabel('Department code').fill(code);
    await hr.getByLabel('Department name').fill(name);
    if (parent) await hr.getByLabel('Part of').selectOption({ label: parent });
    await hr.getByRole('button', { name: 'Add department' }).click();
    await expect(hr.locator('tr', { hasText: name })).toBeVisible();
  };
  await addUnit(HEAD_OFFICE.code, HEAD_OFFICE.name);
  for (const d of DEPARTMENTS) await addUnit(d.code, d.name, HEAD_OFFICE.name);
  for (const p of POSITIONS) {
    await hr.getByLabel('Position code').fill(p.code);
    await hr.getByLabel('Position title').fill(p.title);
    await hr.getByRole('button', { name: 'Add position' }).click();
    await expect(hr.getByText(p.title, { exact: true })).toBeVisible();
  }
  await shot(hr, '01-departments');

  const addUser = async (p: Person, n: number) => {
    await hr.getByRole('button', { name: 'Add User' }).click();
    const modal = hr.locator('form').filter({ has: hr.getByRole('button', { name: 'Create User' }) });
    await field(modal, 'Username').fill(p.username);
    await field(modal, 'Email').fill(`${p.username}@company.com.kh`);
    await field(modal, 'First Name').fill(p.first);
    await field(modal, 'Last Name').fill(p.last);
    await field(modal, 'Employee Code').fill(`EMP-${String(n).padStart(3, '0')}`);
    await field(modal, 'User Type').selectOption('STAFF');
    await field(modal, 'Password').fill(PASSWORD);
    await field(modal, 'Department').selectOption({ label: DEPARTMENTS[p.dept].name });
    const title = p.role === 'MANAGER' ? 'Department Manager' : p.level >= 5 ? 'Senior Officer' : 'Officer';
    await field(modal, 'Position').selectOption({ label: title });
    if (p.role === 'STAFF') await field(modal, 'Manager').selectOption({ label: fullName(managerOf(p)) });
    for (const role of ['HR', 'Manager', 'Staff']) {
      const box = modal.getByRole('checkbox', { name: role, exact: true });
      const want = role === (p.role === 'MANAGER' ? 'Manager' : 'Staff');
      if ((await box.isChecked()) !== want) await box.click();
    }
    await modal.getByRole('button', { name: 'Create User' }).click();
    await expect(modal).toHaveCount(0);
  };
  await hr.goto('/admin/users');
  for (const [n, m] of managers.entries()) await addUser(m, n + 1);
  await hr.reload(); // so the Manager list has the new managers
  for (const [n, s] of staff.entries()) await addUser(s, n + 6);
  await shot(hr, '02-users');

  const users = await loadPeople();
  for (const p of everyone) {
    const u = users.find((x: any) => x.username === p.username);
    expect(u, p.username).toBeTruthy();
    expect(u.roles, p.username).toEqual([p.role]);
  }

  // HR tightens the login lock from 5 wrong passwords to 6... and keeps the rest
  await hr.goto('/admin/settings');
  const box = hr.getByLabel('Wrong passwords before locking');
  await box.fill('6');
  await box.locator('xpath=ancestor::form[1]').getByRole('button', { name: 'Save' }).click();
  await expect(hr.getByText('Setting saved').first()).toBeVisible();
});

test('2. everyone completes their own profile', async () => {
  if (!everyone[0].id) await loadPeople();
  const last = (await api(hr, 'GET', '/admin/users/')).body.find((u: any) => u.username === staff[24].username);
  if (last?.first_name_km) return; // done by an earlier run
  const photo = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAJUlEQVR4nGP4z8BAEmIY1TCqYVTDqIZRDaMaRjWMahjVMBgAADl3/xFEZ1pfAAAAAElFTkSuQmCC', 'base64');
  for (const [n, p] of everyone.entries()) {
    const page = await as(p);
    await page.goto('/profile');
    await page.getByLabel('First name in Khmer').fill(p.km[0]);
    await page.getByLabel('Last name in Khmer').fill(p.km[1]);
    await page.getByLabel('Phone').fill(`0${12 + (n % 7)} ${String(345000 + n * 1371).slice(0, 3)} ${String(100 + n * 7).slice(-3)}`);
    await page.getByLabel('Date of birth').fill(`${1985 + (n % 14)}-${String(1 + (n % 12)).padStart(2, '0')}-${String(3 + (n % 25)).padStart(2, '0')}`);
    await page.getByLabel('Gender').selectOption(p.gender);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Profile saved').first()).toBeVisible();
    if (n % 3 === 0) {
      await page.locator('input[type="file"]').setInputFiles({ name: `${p.username}.png`, mimeType: 'image/png', buffer: photo });
      await expect(page.getByText('Photo updated').first()).toBeVisible();
    }
    if (n === 5) await shot(page, '03-profile');
  }
});

// ---------------------------------------------------------------------------------------------
type QuestionSpec = { text: string; km: string; type: string; options?: [string, string][]; weight?: string };

async function buildForm(page: Page, form: { code: string; name: string }, description: string,
  sections: { title: string; km: string; weight: string; questions: QuestionSpec[] }[]) {
  const old = list((await api(page, 'GET', '/forms/')).body).find((f: any) => f.code === form.code);
  if (old?.status === 'PUBLISHED') return old.id as number;
  if (old) expect((await api(page, 'DELETE', `/forms/${old.id}/`)).status).toBeLessThan(300);
  await page.goto('/admin/forms');
  await page.getByRole('button', { name: 'New form' }).click();
  const create = page.locator('form').filter({ has: page.getByRole('button', { name: 'Create form' }) });
  await create.getByPlaceholder('e.g. FORM-360-MGMT').fill(form.code);
  await create.getByPlaceholder('e.g. Annual 360 Leadership & Performance Review').fill(form.name);
  await field(create, 'Default Rating Scale').selectOption({ index: 1 });
  await field(create, 'Description').fill(description);
  await create.getByRole('button', { name: 'Create form' }).click();
  await expect(create).toHaveCount(0);

  for (const [si, section] of sections.entries()) {
    await page.getByRole('button', { name: /Add (First )?Section/ }).first().click();
    const sec = page.locator('form').filter({ has: page.getByPlaceholder('e.g. Core Competencies & Execution') });
    await sec.getByPlaceholder('e.g. Core Competencies & Execution').fill(section.title);
    await sec.getByPlaceholder('e.g. សមត្ថភាពស្នូល និងការអនុវត្តការងារ').fill(section.km);
    await field(sec, 'Section Weight').fill(section.weight);
    await sec.getByRole('button', { name: 'Add Section' }).click();
    await expect(sec).toHaveCount(0);

    for (const q of section.questions) {
      // An empty section has an "Add Question" button; after that it is the + icon
      const sectionBox = page.locator('div').filter({ hasText: `Section ${si + 1}:` })
        .filter({ has: page.getByTitle('Add Question to Section') }).last();
      const empty = sectionBox.getByRole('button', { name: 'Add Question', exact: true });
      await ((await empty.count()) ? empty.first() : sectionBox.getByTitle('Add Question to Section').first()).click();
      const modal = page.locator('form').filter({ has: page.getByPlaceholder('e.g. Demonstrates proactive initiative and teamwork') });
      await modal.getByPlaceholder('e.g. Demonstrates proactive initiative and teamwork').fill(q.text);
      await modal.getByPlaceholder('e.g. បង្ហាញគំនិតផ្តួចផ្តើម និងការសហការជាក្រុម').fill(q.km);
      await field(modal, 'Question Type').selectOption(q.type);
      if (q.type === 'RATING') {
        await field(modal, 'Question Weight').fill(q.weight ?? '33.33');
        await field(modal, 'Competency').selectOption({ index: 1 + (section.questions.indexOf(q) % 4) });
      }
      for (const [i, [label, km]] of (q.options ?? []).entries()) {
        const input = modal.getByPlaceholder(`Choice ${i + 1} English label *`);
        if (!(await input.count())) await modal.getByRole('button', { name: 'Add Option' }).click();
        await input.fill(label);
        await modal.getByPlaceholder('ជម្រើសជាភាសាខ្មែរ').nth(i).fill(km);
      }
      const scored = modal.getByRole('checkbox', { name: 'Include in Scoring' });
      if ((await scored.count()) && (await scored.isChecked()) !== (q.type === 'RATING')) await scored.click();
      await modal.getByRole('button', { name: 'Add Question' }).click();
      await expect(modal).toHaveCount(0);
    }
  }
  const forms = list((await api(page, 'GET', '/forms/')).body);
  const id = forms.find((f: any) => f.code === form.code).id;
  await page.goto('/admin/forms');
  const card = page.locator('div').filter({ hasText: form.name })
    .filter({ has: page.getByRole('button', { name: 'Publish', exact: true }) }).last();
  await card.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect.poll(async () => (await api(page, 'GET', `/forms/${id}/`)).body.status).toBe('PUBLISHED');
  return id;
}

const ANNUAL_QUESTIONS: QuestionSpec[] = [
  { text: Q.quality, km: 'ផ្តល់ការងារមានគុណភាព ទាន់ពេលវេលា', type: 'RATING' },
  { text: Q.team, km: 'សហការជាមួយក្រុមបានល្អ', type: 'RATING' },
  { text: Q.customer, km: 'បម្រើអតិថិជន និងសហការីបានល្អ', type: 'RATING', weight: '33.34' },
  { text: Q.training, km: 'វគ្គបណ្តុះបណ្តាលដែលមានប្រយោជន៍បំផុតឆ្នាំក្រោយ', type: 'SINGLE_CHOICE',
    options: [['Leadership', 'ភាពជាអ្នកដឹកនាំ'], ['Technical', 'បច្ចេកទេស'], ['Communication', 'ការប្រាស្រ័យទាក់ទង']] },
  { text: Q.strengths, km: 'ចំណុចខ្លាំងចម្បង', type: 'MULTI_CHOICE',
    options: [['Reliable', 'អាចទុកចិត្តបាន'], ['Creative', 'មានគំនិតច្នៃប្រឌិត'], ['Fast learner', 'រៀនបានលឿន']] },
  { text: Q.goals, km: 'សម្រេចបានគោលដៅដែលបានព្រមព្រៀងកាលពីឆ្នាំមុន', type: 'BOOLEAN' },
  { text: Q.achievement, km: 'រៀបរាប់សមិទ្ធផលចម្បង', type: 'TEXT' },
];

test('3. HR builds the review forms; a staff member builds and shares a survey', async () => {
  ids.annualForm = await buildForm(hr, FORMS.annual, 'Used for the yearly review: self, manager, peers and team.', [
    { title: 'Performance', km: 'ការអនុវត្តការងារ', weight: '100', questions: ANNUAL_QUESTIONS },
  ]);
  await shot(hr, '04-annual-form');
  ids.probationForm = await buildForm(hr, FORMS.probation, 'For new staff at the end of their probation.', [
    { title: 'Probation', km: 'រយៈពេលសាកល្បង', weight: '100', questions: [
      { text: 'Learns the job quickly', km: 'រៀនការងារបានលឿន', type: 'RATING', weight: '50' },
      { text: 'Follows the rules and policies', km: 'គោរពវិន័យ និងគោលការណ៍', type: 'RATING', weight: '50' },
      { text: 'Confirm as permanent staff?', km: 'បញ្ជាក់ជាបុគ្គលិកពេញសិទ្ធិ?', type: 'BOOLEAN' },
    ] },
  ]);

  // Any user may build and share a form: Sokun from Marketing runs the office survey
  const sokun = await as(byName('Sokun'));
  ids.surveyForm = await buildForm(sokun, FORMS.survey, 'Tell us how the office works for you. Answers are anonymous.', [
    { title: 'Workplace', km: 'កន្លែងធ្វើការ', weight: '100', questions: [
      { text: 'The office is clean and comfortable', km: 'ការិយាល័យស្អាត និងមានផាសុកភាព', type: 'RATING', weight: '50' },
      { text: 'I have the tools I need', km: 'ខ្ញុំមានឧបករណ៍គ្រប់គ្រាន់', type: 'RATING', weight: '50' },
      { text: 'Best day for the team lunch', km: 'ថ្ងៃល្អបំផុតសម្រាប់អាហារថ្ងៃត្រង់ក្រុម', type: 'SINGLE_CHOICE',
        options: [['Friday', 'ថ្ងៃសុក្រ'], ['Saturday', 'ថ្ងៃសៅរ៍']] },
      { text: 'One thing we should improve', km: 'រឿងមួយដែលយើងគួរកែលម្អ', type: 'TEXT' },
    ] },
  ]);
  await shot(sokun, '05-survey-form');
});

test('4. the survey is answered from its public link by staff and guests', async () => {
  const before = (await api(hr, 'GET', `/reports/forms/${ids.surveyForm}/`)).body;
  if (JSON.stringify(before).includes('Lim Bora')) return; // done by an earlier run
  const answered = JSON.stringify(before);
  const answer = async (page: Page, n: number, guest?: string[]) => {
    await page.goto(`/serve/forms/${ids.surveyForm}`);
    if (guest) {
      await page.getByPlaceholder('e.g. John Doe').fill(guest[0]);
      await page.getByPlaceholder('e.g. respondent@example.com').fill(guest[1]);
    }
    await inQ(page, 'The office is clean and comfortable', page.getByRole('button', { name: new RegExp(`^${3 + (n % 3)}`) })).click();
    await inQ(page, 'I have the tools I need', page.getByRole('button', { name: new RegExp(`^${2 + (n % 4)}`) })).click();
    await inQ(page, 'Best day for the team lunch', page.getByLabel(n % 2 ? /Saturday/ : /Friday/)).check();
    await inQ(page, 'One thing we should improve', page.getByPlaceholder('Enter your response here'))
      .fill(['More plants', 'Faster Wi-Fi', 'A bigger meeting room', 'Better coffee'][n % 4]);
    await page.getByRole('button', { name: 'Submit Evaluation' }).click();
    await expect(page.getByText('Evaluation Submitted!')).toBeVisible();
  };
  for (const [n, p] of staff.filter((s) => s.first !== 'Sokun').slice(0, 14).entries()) {
    if (!answered.includes(`"evaluator_name":"${fullName(p)}"`)) await answer(await as(p), n);
  }
  for (const [n, guest] of [['Sok Chenda', 'chenda.visitor@gmail.com'], ['Lim Bora', 'bora.lim@gmail.com']].entries()) {
    const page = await (await browserRef.newContext({ baseURL: 'http://localhost:3000' })).newPage();
    await answer(page, n + 20, guest);
    await shot(page, '06-guest-survey');
    await page.context().close();
  }
  const sokun = await as(byName('Sokun'));
  const report = (await api(sokun, 'GET', `/reports/forms/${ids.surveyForm}/`)).body;
  expect(JSON.stringify(report)).toContain('Sok Chenda');
});

// ---------------------------------------------------------------------------------------------
async function newCycle(c: { code: string; name: string }, dates: Record<string, string>,
  forms: Partial<Record<'Self' | 'Manager' | 'Peer' | 'Subordinate', number>>, anonymous = false) {
  const old = list((await api(hr, 'GET', '/cycles/')).body).find((x: any) => x.code === c.code);
  if (old) return old.id as number;
  await hr.goto('/admin/cycles');
  await hr.getByRole('button', { name: 'New Evaluation Cycle' }).click();
  const modal = hr.locator('form').filter({ has: hr.getByPlaceholder('e.g. PERF-2027') });
  await modal.getByPlaceholder('e.g. PERF-2027').fill(c.code);
  await modal.getByPlaceholder('e.g. Annual Staff Evaluation').fill(c.name);
  await field(modal, 'Evaluation Type').selectOption({ index: 1 });
  for (const [label, value] of Object.entries(dates)) await field(modal, label).fill(value);
  for (const [group, id] of Object.entries(forms)) await hr.getByLabel(`${group} form`).selectOption(String(id));
  for (const d of DEPARTMENTS) await hr.getByRole('checkbox', { name: d.name }).check();
  if (anonymous) await hr.locator('#anonymousCheck').check();
  await modal.locator('button[type="submit"]').click();
  await expect(modal).toHaveCount(0);
  return list((await api(hr, 'GET', '/cycles/')).body).find((x: any) => x.code === c.code).id as number;
}

const tasksOf = async (page: Page, cycleId: number) =>
  list((await api(page, 'GET', `/evaluations/my/?cycle_id=${cycleId}`)).body);

/** Answer one evaluation on screen, like a person would. */
async function fill(page: Page, evaluationId: number, r: number, remark: string, submit = true) {
  await page.goto(`/my-evaluations/${evaluationId}`);
  await expect(page.getByText(Q.quality).first()).toBeVisible();
  for (const [i, text] of [Q.quality, Q.team, Q.customer].entries()) {
    await inQ(page, text, page.getByRole('button', { name: new RegExp(`^${clamp(r + (i === 2 && r < 5 ? 1 : 0) - (i === 1 && r > 3 ? 1 : 0))}\\b`) })).click();
  }
  await inQ(page, Q.training, page.getByLabel(['Leadership', 'Technical', 'Communication'][r % 3], { exact: false })).check();
  await inQ(page, Q.strengths, page.getByLabel(/Reliable/)).check();
  if (r >= 4) await inQ(page, Q.strengths, page.getByLabel(/Fast learner/)).check();
  await inQ(page, Q.goals, page.getByRole('button', { name: r >= 3 ? /^Yes/ : /^No/ })).click();
  await inQ(page, Q.achievement, page.getByPlaceholder('Type your response here')).fill(remark);
  await page.getByPlaceholder('Final summary commentary').fill(remark);
  if (!submit) {
    await page.getByRole('button', { name: 'Save Draft' }).first().click();
    await expect(page.getByText(/saved/i).first()).toBeVisible();
    return;
  }
  await page.getByRole('button', { name: 'Submit Evaluation' }).first().click();
  await page.getByRole('button', { name: 'Confirm & Submit' }).click();
  await page.waitForURL(/\/my-evaluations$/);
}

const REMARKS: Record<string, string[]> = {
  SELF: ['I finished every monthly report on time.', 'I trained two new colleagues this year.', 'I improved our filing system.'],
  MANAGER: ['Reliable and keeps deadlines.', 'Good results; can take more initiative.', 'Strong work with customers.'],
  PEER: ['Always ready to help the team.', 'Shares knowledge with others.', 'Good to work with on projects.'],
  SUBORDINATE: ['Gives clear direction.', 'Listens to the team.', 'Supports us when work is busy.'],
};
const remarkFor = (p: Person, rel: string, n: number) => `${REMARKS[rel][n % 3]}`;

test('5. Annual Review 2026: every evaluation filled in on screen; one sent back and fixed', async () => {
  if (!everyone[0].id) await loadPeople();
  ids.annualCycle = await newCycle(CYCLES.annual, {
    'Start Date': '2026-11-15', 'End Date': '2026-12-31', 'Self-Review Deadline': '2026-12-28',
    'Evaluator Deadline': '2026-12-30', 'Calibration Deadline': '2026-12-31',
  }, { Self: ids.annualForm, Manager: ids.annualForm, Peer: ids.annualForm, Subordinate: ids.annualForm });
  const annualStatus = (await api(hr, 'GET', `/cycles/${ids.annualCycle}/`)).body.status;
  if (annualStatus !== 'DRAFT' && annualStatus !== 'OPEN') return; // finished by an earlier run
  if (annualStatus === 'DRAFT') {
    await hr.goto('/admin/cycles');
    await cycleCard(hr, CYCLES.annual.code, 'Assign').getByRole('button', { name: 'Assign' }).click();
    await expect(cycleCard(hr, CYCLES.annual.code, 'Remind')).toContainText(/0 \/ \d+/);
    await shot(hr, '07-annual-cycle');
  }

  for (const p of everyone) {
    const page = await as(p);
    for (const [n, e] of (await tasksOf(page, ids.annualCycle)).entries()) {
      if (e.status === 'SUBMITTED') continue;
      await fill(page, e.evaluation_id, ratingFor(p, e.evaluatee_id, e.relationship_type),
        remarkFor(p, e.relationship_type, n + everyone.indexOf(p)));
    }
  }

  // Bunthoeun sends Vanna's self-review back; Vanna changes it and submits again
  const vannaTask = (await tasksOf(await as(byName('Vanna')), ids.annualCycle)).find((e) => e.relationship_type === 'SELF');
  const sentBack = (await api(await as(byName('Vanna')), 'GET', `/evaluations/${vannaTask.evaluation_id}/`)).body.revision_note;
  if (!sentBack) {
  const boss = await as(managers[0]);
  await boss.goto('/team-reviews');
  const row = boss.locator('tr').filter({ hasText: 'Vanna' }).filter({ hasText: 'Self' }).first();
  await row.getByRole('button', { name: 'Request Revision' }).click();
  await boss.locator('textarea').last().fill('Please add the cash-flow project you led in October.');
  await boss.getByRole('button', { name: 'Return for Revision' }).click();
  await shot(boss, '08-team-reports');
  }
  const vanna = await as(byName('Vanna'));
  const self = (await tasksOf(vanna, ids.annualCycle)).find((e) => e.relationship_type === 'SELF');
  if (self.status !== 'SUBMITTED') {
    await vanna.goto(`/my-evaluations/${self.evaluation_id}`);
    await expect(vanna.getByText('Please add the cash-flow project you led in October.')).toBeVisible();
    await fill(vanna, self.evaluation_id, 4, 'I also led the cash-flow project in October.');
  }

  const progress = list((await api(hr, 'GET', `/reports/summary/?cycle_id=${ids.annualCycle}`)).body.progress)
    .find((x: any) => x.cycle_id === ids.annualCycle);
  expect(progress.pending + progress.in_progress).toBe(0);
});

// ---------------------------------------------------------------------------------------------
const resultsOf = async (cycleId: number) =>
  list((await api(hr, 'GET', `/calibration/results/?cycle_id=${cycleId}`)).body);

test('6. scores calculated, calibrated, approved by managers and HR, and published', async () => {
  const code = CYCLES.annual.code;
  if (['PUBLISHED', 'CLOSED'].includes((await api(hr, 'GET', `/cycles/${ids.annualCycle}/`)).body.status)) return;
  await hr.goto('/admin/cycles');
  await cycleCard(hr, code, 'Calculate').getByRole('button', { name: 'Calculate' }).click();
  await expect.poll(async () => (await resultsOf(ids.annualCycle)).length).toBe(30);

  await hr.goto('/admin/calibration');
  for (const [first, score, why] of [
    ['Thida', '2.8', 'Improved a lot in the last quarter'],
    ['Sreyleak', '4.9', 'Won the biggest client contract of the year'],
  ] as const) {
    const row = hr.locator('tr', { hasText: fullName(byName(first)) });
    await row.getByRole('button', { name: 'Adjust' }).click();
    await hr.locator('input[type="range"]').fill(score);
    await hr.getByPlaceholder('Why should this score change?').fill(why);
    await hr.getByRole('button', { name: 'Save Adjusted Score' }).click();
    await expect(row).toContainText(Number(score).toFixed(2));
  }
  await shot(hr, '09-calibration');

  for (const m of managers) {
    const page = await as(m);
    await page.goto('/team-reviews');
    await page.getByRole('button', { name: 'Results & Approvals' }).click();
    for (const s of staff.filter((x) => x.dept === m.dept)) {
      const row = page.locator('tr', { hasText: fullName(s) });
      await row.getByRole('button', { name: 'Approve' }).click();
      await expect(row.getByRole('button', { name: 'Approve' })).toHaveCount(0);
    }
  }
  await hr.goto('/admin/calibration');
  for (const m of managers) {
    await hr.locator('tr', { hasText: fullName(m) }).getByRole('button', { name: 'Approve' }).click();
  }
  await expect.poll(async () => (await resultsOf(ids.annualCycle)).every((r) => r.status === 'APPROVED')).toBe(true);
  await hr.goto('/admin/cycles');
  await cycleCard(hr, code, 'Publish').getByRole('button', { name: 'Publish' }).click();
  await expect.poll(async () => (await resultsOf(ids.annualCycle)).every((r) => r.status === 'PUBLISHED')).toBe(true);
});

const GOALS = [
  ['Finish one professional course', 'Lead one team project'],
  ['Reduce report errors by half', 'Mentor a new colleague'],
  ['Win two new customers', 'Present at the monthly meeting'],
];

test('7. discussions and goals, acknowledgements, two appeals, and the cycle closed', async () => {
  if ((await api(hr, 'GET', `/cycles/${ids.annualCycle}/`)).body.status === 'CLOSED') return;
  const results = await resultsOf(ids.annualCycle);
  const resultOf = (p: Person) => results.find((r) => r.evaluatee_id === p.id)!;
  const appealers = { accepted: byName('Makara'), rejected: byName('Sovann') };
  const waiting = new Set(['Kunthea', 'Vuthy']); // have not acknowledged yet

  for (const m of managers) {
    const boss = await as(m);
    for (const [n, s] of staff.filter((x) => x.dept === m.dept).entries()) {
      const goals = GOALS[(n + m.dept) % 3];
      await boss.goto(`/my-results/${resultOf(s).id}`);
      await boss.getByLabel('What was discussed').fill(
        `Went through ${s.first}'s scores together and agreed the plan for 2027.`);
      await boss.getByLabel('Goal 1', { exact: true }).fill(goals[0]);
      await boss.getByLabel('Goal 1 due date').fill('2027-06-30');
      await boss.getByRole('button', { name: 'Add goal' }).click();
      await boss.getByLabel('Goal 2', { exact: true }).fill(goals[1]);
      await boss.getByLabel('Goal 2 due date').fill('2027-12-15');
      await boss.getByRole('button', { name: 'Save discussion' }).click();
      await expect(boss.getByText(goals[1]).first()).toBeVisible();
    }
  }

  for (const [n, s] of staff.entries()) {
    const page = await as(s);
    await page.goto(`/my-results/${resultOf(s).id}`);
    const goal = GOALS[(staff.filter((x) => x.dept === s.dept).indexOf(s) + s.dept) % 3][0];
    await page.getByLabel(`Progress of ${goal}`).selectOption(['25', '50', '75'][n % 3]);
    if (s === appealers.accepted || s === appealers.rejected) {
      await page.getByRole('button', { name: 'Appeal Result' }).click();
      await page.getByPlaceholder('Explain specifically').fill(s === appealers.accepted
        ? 'The ERP launch I ran in September is not mentioned in any review.'
        : 'I think my peers were too strict this year.');
      await page.getByRole('button', { name: 'Submit Official Appeal' }).click();
      await expect(page.getByText('Appeal Under Review')).toBeVisible();
    } else if (!waiting.has(s.first)) {
      await page.getByRole('button', { name: 'Acknowledge Result' }).click();
      await page.getByPlaceholder('Type any comments').fill(['Thank you, I agree.', 'Agreed, thank you.', 'Thanks for the feedback.'][n % 3]);
      await page.getByRole('button', { name: 'Confirm Acknowledgment' }).click();
      await expect(page.getByText(/Acknowledged on/)).toBeVisible();
    }
    if (n === 0) await shot(page, '10-my-result');
  }

  await hr.goto('/admin/calibration');
  const accepted = hr.locator('tr', { hasText: fullName(appealers.accepted) });
  await accepted.getByRole('button', { name: 'Decide Appeal' }).click();
  await hr.locator('input[type="range"]').fill('4');
  await hr.getByPlaceholder('Why should this score change?').fill('Accepted: the ERP launch was a major project');
  await hr.getByRole('button', { name: 'Save Adjusted Score' }).click();
  await expect(accepted).toContainText('4.00');
  const rejected = hr.locator('tr', { hasText: fullName(appealers.rejected) });
  await rejected.getByRole('button', { name: 'Decide Appeal' }).click();
  await hr.getByPlaceholder('Why should this score change?').fill('Not accepted: five peers gave similar scores');
  await hr.getByRole('button', { name: 'Reject Appeal' }).click();
  await expect(rejected).toContainText('Published');
  await shot(hr, '11-appeals-decided');

  for (const s of Object.values(appealers)) {
    const page = await as(s);
    await page.goto(`/my-results/${resultOf(s).id}`);
    await page.getByRole('button', { name: 'Acknowledge Result' }).click();
    await page.getByPlaceholder('Type any comments').fill('Thank you for reviewing my appeal.');
    await page.getByRole('button', { name: 'Confirm Acknowledgment' }).click();
    await expect(page.getByText(/Acknowledged on/)).toBeVisible();
  }

  await hr.goto('/admin/cycles');
  await cycleCard(hr, CYCLES.annual.code, 'Close Cycle').getByRole('button', { name: 'Close Cycle' }).click();
  await expect.poll(async () => (await api(hr, 'GET', `/cycles/${ids.annualCycle}/`)).body.status).toBe('CLOSED');
});

test('8. Mid-year Review 2027 is open: some done, some drafts, late self-reviews, reminders', async () => {
  ids.midCycle = await newCycle(CYCLES.midyear, {
    'Start Date': '2026-12-01', 'End Date': '2027-01-31', 'Self-Review Deadline': '2026-12-20',
    'Evaluator Deadline': '2027-01-15',
  }, { Self: ids.annualForm, Manager: ids.annualForm });
  if ((await api(hr, 'GET', `/cycles/${ids.midCycle}/`)).body.status === 'DRAFT') {
    await hr.goto('/admin/cycles');
    await cycleCard(hr, CYCLES.midyear.code, 'Assign').getByRole('button', { name: 'Assign' }).click();
    await expect(cycleCard(hr, CYCLES.midyear.code, 'Remind')).toContainText(/0 \/ 55/); // 30 self + 25 manager
  }

  // Finance and Marketing are finished, Sales saved drafts, the others have not started
  for (const p of staff) {
    if (p.dept > 2) continue;
    const page = await as(p);
    const self = (await tasksOf(page, ids.midCycle)).find((e) => e.relationship_type === 'SELF');
    if (self.status === 'SUBMITTED' || (p.dept === 2 && self.status === 'IN_PROGRESS')) continue;
    await fill(page, self.evaluation_id, p.level, 'Half way through the year, on track.', p.dept < 2);
  }
  for (const m of managers.slice(0, 2)) {
    const page = await as(m);
    for (const e of (await tasksOf(page, ids.midCycle)).filter((x) => x.relationship_type === 'MANAGER' && x.status !== 'SUBMITTED')) {
      await fill(page, e.evaluation_id, ratingFor(m, e.evaluatee_id, 'MANAGER'), 'Good first half of the year.');
    }
  }
  await hr.goto('/admin/cycles');
  await cycleCard(hr, CYCLES.midyear.code, 'Remind').getByRole('button', { name: 'Remind' }).click();
  const late = (await api(hr, 'GET', `/reports/summary/?cycle_id=${ids.midCycle}`)).body.overdue_assignments;
  expect(late.length).toBeGreaterThanOrEqual(15);
  await shot(hr, '12-midyear-open');
});

test('9. Probation Review 2027 is prepared but not started', async () => {
  ids.probationCycle = await newCycle(CYCLES.probation, {
    'Start Date': '2027-02-01', 'End Date': '2027-04-30', 'Self-Review Deadline': '2027-03-15',
    'Evaluator Deadline': '2027-03-31',
  }, { Self: ids.probationForm, Manager: ids.probationForm });
  const cycle = (await api(hr, 'GET', `/cycles/${ids.probationCycle}/`)).body;
  expect(cycle.status).toBe('DRAFT');
});

test('10. HR reads the reports and the activity log', async () => {
  await hr.goto('/reports');
  await expect(hr.locator('main')).toContainText(FORMS.survey.name); // answers by form
  await hr.getByRole('button', { name: 'Review progress' }).click();
  await expect(hr.locator('main')).toContainText(CYCLES.midyear.name);
  await hr.waitForTimeout(1500);
  await shot(hr, '13-reports');
  await hr.goto('/admin/settings');
  await expect(hr.getByText('Database and scoring are working')).toBeVisible();
  await hr.getByRole('button', { name: 'Activity log' }).click();
  await expect(hr.locator('main')).toContainText(/Bunthoeun|Heng|System Admin/);
  await shot(hr, '14-activity-log');
});
