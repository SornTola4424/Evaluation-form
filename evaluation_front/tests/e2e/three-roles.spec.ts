/* eslint-disable @typescript-eslint/no-explicit-any -- the API answers are plain JSON, read field by field */
import { test, expect, Browser, Page, Locator } from '@playwright/test';

/**
 * The three roles, tested through the screens with 1 admin (HR), 5 managers and 25 staff.
 *
 *   1. HR types in 5 departments, 2 positions and all 30 people on the Users page
 *   2. HR builds the evaluation form question by question, and publishes it
 *   3. HR creates the review cycle for the 5 departments and assigns it
 *   4. each role sees only its own menu and pages
 *   5. Finance fills in its evaluations on screen; the other departments over the API,
 *      each person signed in as themselves
 *   6. HR calculates; managers approve their team; HR approves the managers and publishes
 *   7. staff read and acknowledge results, one appeals, HR decides it, reports, and the
 *      cycle is closed
 *
 *   npx playwright test three-roles --headed        (watch it in Chrome)
 *
 * Every record it makes stays in the database. Codes start with T31-, so a second
 * run does not collide with the first (RUN changes each time).
 */
const API = '/api/proxy/v1';
const PASSWORD = 'Staff@2026';
const ADMIN = { username: 'admin', password: 'admin123' };
// Set RUN=XXXX to carry on with the people a previous run created
const RUN = (process.env.RUN ?? Date.now().toString(36).slice(-4)).toUpperCase();
const SHOTS = process.env.E2E_SHOTS;

test.describe.configure({ mode: 'serial' });
test.setTimeout(20 * 60 * 1000);
test.use({ launchOptions: { slowMo: Number(process.env.SLOWMO ?? 60) }, actionTimeout: 15000, navigationTimeout: 30000 });

const DEPARTMENTS = [
  { key: 'fin', name: 'Finance', km: 'ហិរញ្ញវត្ថុ' },
  { key: 'mkt', name: 'Marketing', km: 'ទីផ្សារ' },
  { key: 'sal', name: 'Sales', km: 'លក់' },
  { key: 'its', name: 'IT Support', km: 'ជំនួយបច្ចេកទេស' },
  { key: 'ops', name: 'Operations', km: 'ប្រតិបត្តិការ' },
];
const MANAGERS = [
  ['Bunthoeun', 'Heng'], ['Sreymom', 'Phan'], ['Rathana', 'Kim'], ['Vibol', 'Nhem'], ['Chanthou', 'Long'],
];
const STAFF = [
  ['Dara', 'Meas'], ['Sophea', 'Nov'], ['Pisey', 'Ros'], ['Vanna', 'Yim'], ['Kimly', 'Sar'],
  ['Sokun', 'Touch'], ['Rachana', 'Prak'], ['Makara', 'Sok'], ['Nimol', 'Pen'], ['Thida', 'Chhay'],
  ['Piseth', 'Hun'], ['Sreyleak', 'Mao'], ['Veasna', 'Ly'], ['Bopha', 'Keo'], ['Kosal', 'Yin'],
  ['Chenda', 'Som'], ['Ratha', 'Nuon'], ['Sovann', 'Pich'], ['Leakhena', 'Ung'], ['Samnang', 'Chim'],
  ['Sothy', 'Kong'], ['Kunthea', 'Oum'], ['Rithy', 'Sun'], ['Dalin', 'Hor'], ['Vuthy', 'Chan'],
];

type Person = { username: string; first: string; last: string; dept: number; role: 'MANAGER' | 'STAFF'; id?: number };
const run = RUN.toLowerCase();
const deptName = (i: number) => `${DEPARTMENTS[i].name} ${RUN}`;
const managers: Person[] = MANAGERS.map(([first, last], i) => ({
  username: `mgr.${DEPARTMENTS[i].key}.${run}`, first, last, dept: i, role: 'MANAGER',
}));
const staff: Person[] = STAFF.map(([first, last], n) => ({
  username: `${DEPARTMENTS[Math.floor(n / 5)].key}.${first.toLowerCase()}.${run}`,
  first, last, dept: Math.floor(n / 5), role: 'STAFF',
}));
const everyone = [...managers, ...staff];
const formCode = `T31-FORM-${RUN}`;
const cycleCode = `T31-CYC-${RUN}`;

const QUESTIONS = {
  quality: 'Delivers quality work on time',
  team: 'Works well with the team',
  customer: 'Serves customers and colleagues well',
  training: 'Most useful training next year',
  strengths: 'Main strengths',
  goals: 'Met the goals agreed last year',
  achievement: 'Describe the main achievement',
};

let hr: Page;
let formId = 0;
let cycleId = 0;
const sessions = new Map<string, Page>();

// ---------------------------------------------------------------------------------------------
async function signIn(browser: Browser, username: string, password = PASSWORD) {
  const page = await (await browser.newContext({ baseURL: 'http://localhost:3000' })).newPage();
  page.on('dialog', (d) => d.accept());
  await page.goto('/login');
  await page.fill('input[type="text"]', username);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard');
  return page;
}

/** One signed-in window per person, reused, so nobody hits the 5-logins-a-minute limit. */
async function as(browser: Browser, person: Person) {
  let page = sessions.get(person.username);
  if (!page || page.isClosed()) {
    page = await signIn(browser, person.username);
    sessions.set(person.username, page);
  }
  return page;
}

async function done(person: Person) {
  const page = sessions.get(person.username);
  if (page && !page.isClosed()) await page.context().close();
  sessions.delete(person.username);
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

/** The input, select or textarea that follows a label (these forms do not link label to input). */
function field(scope: Page | Locator, label: string) {
  return scope
    .locator(`xpath=.//label[contains(normalize-space(.), "${label}")]/following-sibling::*[self::input or self::select or self::textarea][1]`)
    .last();
}

const cycleCard = (page: Page, button: string) =>
  page.locator('div.rounded-2xl').filter({ hasText: cycleCode }).filter({ has: page.getByRole('button', { name: button }) }).last();

/** The card of one question on the evaluation screen. */
const questionCard = (page: Page, text: string) =>
  page.locator('main div.rounded-2xl').filter({ hasText: text }).filter({ hasNot: page.locator('div.rounded-2xl') });

// ---------------------------------------------------------------------------------------------
test.beforeAll(async ({ browser }) => {
  hr = await signIn(browser, ADMIN.username, ADMIN.password);
});

test.afterAll(async () => {
  for (const page of sessions.values()) if (!page.isClosed()) await page.context().close();
  console.log(JSON.stringify({
    run: RUN, password: PASSWORD, cycleCode, formCode,
    managers: managers.map((m) => m.username), staff: staff.map((s) => s.username),
  }, null, 1));
});

test('1. HR types in 5 departments, 2 positions, 5 managers and 25 staff', async () => {
  const me = (await api(hr, 'GET', '/users/me/')).body;
  expect(me.roles, 'admin is HR').toContain('HR');
  const loadIds = async () => {
    const users = list((await api(hr, 'GET', `/admin/users/?search=${run}`)).body);
    for (const p of everyone) p.id = users.find((x: any) => x.username === p.username)?.id;
    return users;
  };
  if ((await loadIds()).length === 30) return; // already typed in by an earlier run

  await hr.goto('/admin/departments');
  for (const [i, d] of DEPARTMENTS.entries()) {
    await hr.getByLabel('Department code').fill(`T31-${d.key.toUpperCase()}-${RUN}`);
    await hr.getByLabel('Department name').fill(deptName(i));
    await hr.getByRole('button', { name: 'Add department' }).click();
    await expect(hr.locator('tr', { hasText: deptName(i) })).toBeVisible();
  }
  for (const [code, title] of [['MGR', `Department Manager ${RUN}`], ['OFF', `Officer ${RUN}`]]) {
    await hr.getByLabel('Position code').fill(`T31-${code}-${RUN}`);
    await hr.getByLabel('Position title').fill(title);
    await hr.getByRole('button', { name: 'Add position' }).click();
    await expect(hr.getByText(title)).toBeVisible();
  }
  await shot(hr, '01-departments');

  const addUser = async (p: Person, managerName?: string) => {
    await hr.getByRole('button', { name: 'Add User' }).click();
    const modal = hr.locator('form').filter({ has: hr.getByRole('button', { name: 'Create User' }) });
    await field(modal, 'Username').fill(p.username);
    await field(modal, 'Email').fill(`${p.username}@company.test`);
    await field(modal, 'First Name').fill(p.first);
    await field(modal, 'Last Name').fill(p.last);
    await field(modal, 'Employee Code').fill(`T31-${String(everyone.indexOf(p) + 1).padStart(2, '0')}-${RUN}`);
    await field(modal, 'User Type').selectOption('STAFF');
    await field(modal, 'Password').fill(PASSWORD);
    await field(modal, 'Department').selectOption({ label: deptName(p.dept) });
    await field(modal, 'Position').selectOption({ label: p.role === 'MANAGER' ? `Department Manager ${RUN}` : `Officer ${RUN}` });
    if (managerName) await field(modal, 'Manager').selectOption({ label: managerName });
    // Exactly one role: Manager or Staff
    for (const role of ['HR', 'Manager', 'Staff']) {
      const box = modal.getByRole('checkbox', { name: role, exact: true });
      const want = role === (p.role === 'MANAGER' ? 'Manager' : 'Staff');
      if ((await box.isChecked()) !== want) await box.click();
    }
    await modal.getByRole('button', { name: 'Create User' }).click();
    await expect(modal).toHaveCount(0);
  };

  await hr.goto('/admin/users');
  for (const m of managers) await addUser(m);
  await hr.reload(); // the Manager list now includes the new managers
  for (const s of staff) await addUser(s, `${managers[s.dept].first} ${managers[s.dept].last}`);
  await shot(hr, '02-users');

  const users = await loadIds();
  for (const p of everyone) {
    const u = users.find((x: any) => x.username === p.username);
    expect(u, p.username).toBeTruthy();
    expect(u.roles, p.username).toEqual([p.role]);
  }
  expect(users.filter((u: any) => u.roles.includes('MANAGER'))).toHaveLength(5);
  expect(users.filter((u: any) => u.roles.includes('STAFF'))).toHaveLength(25);
});

test('2. HR builds the evaluation form on screen and publishes it', async () => {
  const old = list((await api(hr, 'GET', '/forms/')).body).find((f: any) => f.code === formCode);
  if (old?.status === 'PUBLISHED') { formId = old.id; return; }
  if (old) expect((await api(hr, 'DELETE', `/forms/${old.id}/`)).status).toBeLessThan(300); // half-built
  await hr.goto('/admin/forms');
  await hr.getByRole('button', { name: 'New form' }).click();
  await hr.getByPlaceholder('e.g. FORM-360-MGMT').fill(formCode);
  await hr.getByPlaceholder('e.g. Annual 360 Leadership & Performance Review').fill(`Staff Review 2027 ${RUN}`);
  const createModal = hr.locator('form').filter({ has: hr.getByRole('button', { name: 'Create form' }) });
  await field(createModal, 'Default Rating Scale').selectOption({ index: 1 });
  await createModal.getByRole('button', { name: 'Create form' }).click();
  await expect(createModal).toHaveCount(0);

  const forms = list((await api(hr, 'GET', '/forms/')).body);
  formId = forms.find((f: any) => f.code === formCode).id;
  if (!(await hr.getByRole('button', { name: /Add (First )?Section/ }).first().isVisible())) {
    await hr.getByText(`Staff Review 2027 ${RUN}`).first().click();
  }
  await hr.getByRole('button', { name: /Add (First )?Section/ }).first().click();
  await hr.getByPlaceholder('e.g. Core Competencies & Execution').fill('Performance');
  await hr.getByPlaceholder('e.g. សមត្ថភាពស្នូល និងការអនុវត្តការងារ').fill('ការអនុវត្តការងារ');
  const sectionModal = hr.locator('form').filter({ has: hr.getByPlaceholder('e.g. Core Competencies & Execution') });
  await field(sectionModal, 'Section Weight').fill('100');
  await sectionModal.getByRole('button', { name: 'Add Section' }).click();
  await expect(sectionModal).toHaveCount(0);

  const add = async (text: string, km: string, type: string, extra: { options?: string[]; scored?: boolean } = {}) => {
    // The empty section shows an "Add Question" button; after that it is the + icon
    const empty = hr.getByRole('button', { name: 'Add Question', exact: true });
    await (await empty.count() ? empty.first() : hr.getByTitle('Add Question to Section').first()).click();
    const modal = hr.locator('form').filter({ has: hr.getByPlaceholder('e.g. Demonstrates proactive initiative and teamwork') });
    await modal.getByPlaceholder('e.g. Demonstrates proactive initiative and teamwork').fill(text);
    await modal.getByPlaceholder('e.g. បង្ហាញគំនិតផ្តួចផ្តើម និងការសហការជាក្រុម').fill(km);
    await field(modal, 'Question Type').selectOption(type);
    if (type === 'RATING') {
      await field(modal, 'Question Weight').fill('33.33');
      await field(modal, 'Competency').selectOption({ index: 1 });
    }
    for (const [i, label] of (extra.options ?? []).entries()) {
      const input = modal.getByPlaceholder(`Choice ${i + 1} English label *`);
      if (!(await input.count())) await modal.getByRole('button', { name: 'Add Option' }).click();
      await input.fill(label);
    }
    const scored = modal.getByRole('checkbox', { name: 'Include in Scoring' });
    if ((await scored.count()) && (await scored.isChecked()) !== (type === 'RATING')) await scored.click();
    await modal.getByRole('button', { name: 'Add Question' }).click();
    await expect(modal).toHaveCount(0);
    await expect(hr.getByText(text).first()).toBeVisible();
  };
  await add(QUESTIONS.quality, 'ផ្តល់ការងារមានគុណភាពទាន់ពេល', 'RATING');
  await add(QUESTIONS.team, 'សហការជាមួយក្រុមបានល្អ', 'RATING');
  await add(QUESTIONS.customer, 'បម្រើអតិថិជន និងសហការីបានល្អ', 'RATING');
  await add(QUESTIONS.training, 'វគ្គបណ្តុះបណ្តាលដែលមានប្រយោជន៍បំផុត', 'SINGLE_CHOICE', { options: ['Leadership', 'Technical', 'Communication'] });
  await add(QUESTIONS.strengths, 'ចំណុចខ្លាំងចម្បង', 'MULTI_CHOICE', { options: ['Reliable', 'Creative', 'Fast learner'] });
  await add(QUESTIONS.goals, 'សម្រេចគោលដៅឆ្នាំមុន', 'BOOLEAN');
  await add(QUESTIONS.achievement, 'សមិទ្ធផលចម្បង', 'TEXT');
  await shot(hr, '03-form-builder');

  const detail = (await api(hr, 'GET', `/forms/${formId}/`)).body;
  const qs = detail.sections[0].questions;
  expect(qs.map((q: any) => q.question_type)).toEqual(
    ['RATING', 'RATING', 'RATING', 'SINGLE_CHOICE', 'MULTI_CHOICE', 'YES_NO', 'TEXT']);
  expect(qs[3].options).toHaveLength(3);

  // Publish it from its card
  await hr.goto('/admin/forms');
  const card = hr.locator('div').filter({ hasText: `Staff Review 2027 ${RUN}` }).filter({ has: hr.getByRole('button', { name: 'Publish', exact: true }) }).last();
  await card.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect.poll(async () => (await api(hr, 'GET', `/forms/${formId}/`)).body.status).toBe('PUBLISHED');
});

test('3. HR creates the review cycle for the 5 departments and assigns it', async () => {
  const old = list((await api(hr, 'GET', '/cycles/')).body).find((c: any) => c.code === cycleCode);
  if (old) { cycleId = old.id; return; }
  await hr.goto('/admin/cycles');
  await hr.getByRole('button', { name: 'New Evaluation Cycle' }).click();
  await hr.getByPlaceholder('e.g. PERF-2027').fill(cycleCode);
  await hr.getByPlaceholder('e.g. Annual Staff Evaluation').fill(`Annual Review 2027 ${RUN}`);
  await hr.locator('select[required]').first().selectOption({ index: 1 });
  for (const group of ['Self', 'Manager', 'Peer', 'Subordinate']) {
    await hr.getByLabel(`${group} form`).selectOption(String(formId));
  }
  for (const i of DEPARTMENTS.keys()) await hr.getByRole('checkbox', { name: deptName(i) }).check();
  await shot(hr, '04-new-cycle');
  await hr.locator('form button[type="submit"]').click();
  await expect(cycleCard(hr, 'Assign')).toContainText('Self');
  cycleId = list((await api(hr, 'GET', '/cycles/')).body).find((c: any) => c.code === cycleCode).id;

  await cycleCard(hr, 'Assign').getByRole('button', { name: 'Assign' }).click();
  await expect(cycleCard(hr, 'Remind')).toContainText(/0 \/ \d+/);
  const summary = (await api(hr, 'GET', `/reports/summary/?cycle_id=${cycleId}`)).body;
  console.log('assignments by group:', JSON.stringify(summary.by_relationship ?? summary.assignments ?? summary));
  await shot(hr, '05-cycle-assigned');
});

test('4. each role sees only its own menu and pages', async ({ browser }) => {
  // The menu is drawn for a guest first, then again once the profile arrives
  const menu = async (page: Page, waitFor: string) => {
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('nav a, aside a').filter({ hasText: waitFor }).first()).toBeVisible();
    return (await page.locator('nav a, aside a').allInnerTexts()).map((t) => t.trim()).filter(Boolean);
  };
  const blocked = async (page: Page, path: string) => {
    await page.goto(path);
    await expect(page.getByText('Administrators only')).toBeVisible();
  };

  const hrMenu = await menu(hr, 'Review Cycles');
  for (const item of ['Review Cycles', 'Scores & Appeals', 'Users', 'Departments', 'System', 'Reports', 'Forms']) {
    expect(hrMenu, `HR menu has ${item}`).toContain(item);
  }

  const manager = await as(browser, managers[0]);
  const managerMenu = await menu(manager, 'Team Reports');
  expect(managerMenu).toContain('Team Reports');
  for (const item of ['Review Cycles', 'Users', 'Departments', 'System']) expect(managerMenu).not.toContain(item);
  await shot(manager, '06-manager-menu');
  for (const path of ['/admin/users', '/admin/cycles', '/admin/calibration', '/admin/settings']) await blocked(manager, path);
  expect((await api(manager, 'GET', '/admin/users/')).status).toBe(403);

  const worker = await as(browser, staff[0]);
  const staffMenu = await menu(worker, 'My Results');
  for (const item of ['Dashboard', 'My Evaluations', 'My Results', 'Forms']) expect(staffMenu).toContain(item);
  for (const item of ['Team Reports', 'Review Cycles', 'Users', 'System']) expect(staffMenu).not.toContain(item);
  await shot(worker, '07-staff-menu');
  for (const path of ['/admin/users', '/admin/departments', '/admin/calibration']) await blocked(worker, path);
  for (const [method, path] of [['GET', '/admin/users/'], ['GET', '/admin/audit-logs/'], ['POST', `/cycles/${cycleId}/calculate-results/`]] as const) {
    expect((await api(worker, method, path)).status, path).toBe(403);
  }
  // A staff member cannot give themself the HR role
  expect((await api(worker, 'PATCH', `/admin/users/${staff[0].id}/`, { role_codes: ['HR'] })).status).toBe(403);
});

// ---------------------------------------------------------------------------------------------
async function myTasks(page: Page) {
  return list((await api(page, 'GET', `/evaluations/my/?cycle_id=${cycleId}`)).body)
    .filter((e: any) => e.cycle_id === undefined || e.cycle_id === cycleId);
}

/** Fill one evaluation on screen and submit it. */
async function fillOnScreen(page: Page, evaluationId: number, ratings: number[], remark: string) {
  await page.goto(`/my-evaluations/${evaluationId}`);
  await expect(page.getByText(QUESTIONS.quality)).toBeVisible();
  for (const [i, text] of [QUESTIONS.quality, QUESTIONS.team, QUESTIONS.customer].entries()) {
    await questionCard(page, text).getByRole('button', { name: new RegExp(`^${ratings[i]}\\b`) }).click();
  }
  await questionCard(page, QUESTIONS.training).getByLabel(/Technical/).check();
  await questionCard(page, QUESTIONS.strengths).getByLabel(/Reliable/).check();
  await questionCard(page, QUESTIONS.strengths).getByLabel(/Fast learner/).check();
  await questionCard(page, QUESTIONS.goals).getByRole('button', { name: /^Yes/ }).click();
  await questionCard(page, QUESTIONS.achievement).getByPlaceholder('Type your response here').fill(remark);
  await page.getByPlaceholder('Final summary commentary').fill(remark);
  await page.getByRole('button', { name: 'Submit Evaluation' }).first().click();
  await page.getByRole('button', { name: 'Confirm & Submit' }).click();
  await page.waitForURL(/\/my-evaluations$/);
}

/** Answer every question over the API, signed in as the evaluator. */
async function submitByApi(page: Page, evaluationId: number, rating: number, remark: string) {
  const questions = (await api(page, 'GET', `/evaluations/${evaluationId}/`)).body.form.sections[0].questions;
  const answers = questions.map((q: any) => ({
    question_id: q.id,
    ...({
      RATING: { rating_value: rating },
      SINGLE_CHOICE: { option_id: q.options[rating % q.options.length]?.id },
      MULTI_CHOICE: { option_ids: q.options.slice(0, 2).map((o: any) => o.id) },
      YES_NO: { bool_value: rating >= 3 },
      TEXT: { text_value: remark },
    } as Record<string, object>)[q.question_type],
  }));
  const res = await api(page, 'POST', `/evaluations/${evaluationId}/submit/`, { overall_comment: remark, answers });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

// Ratings: everyone has a slightly different level so the results spread out
const ratingFor = (p: Person, rel: string) => {
  const base = 3 + ((everyone.indexOf(p) + rel.length) % 3); // 3, 4 or 5
  return rel === 'SELF' ? Math.min(5, base + 0) : base;
};
// Two Sales staff and one Operations staff never answer, so the report shows people still to do
const skips = new Set([staff[10].username, staff[11].username, staff[24].username]);

const cycleStatus = async () => (await api(hr, 'GET', `/cycles/${cycleId}/`)).body.status as string;

test('5. Finance answers on screen; the other departments are filled in by each person', async ({ browser }) => {
  if ((await cycleStatus()) !== 'OPEN') return; // done by an earlier run
  // Finance (department 0): self-reviews and the manager's reviews on screen
  for (const s of staff.slice(0, 5)) {
    const page = await as(browser, s);
    const self = (await myTasks(page)).find((e) => e.relationship_type === 'SELF');
    if (self.status !== 'SUBMITTED') {
      await fillOnScreen(page, self.evaluation_id, [4, 5, 4], `${s.first}: closed the month-end books on time`);
    }
    if (s === staff[0]) await shot(page, '08-self-review-submitted');
    for (const e of (await myTasks(page)).filter((x) => x.status !== 'SUBMITTED')) {
      await submitByApi(page, e.evaluation_id, ratingFor(s, e.relationship_type), `${s.first} on a colleague`);
    }
    await done(s);
  }
  const finMgr = await as(browser, managers[0]);
  for (const e of (await myTasks(finMgr)).filter((x) => x.relationship_type === 'MANAGER' && x.status !== 'SUBMITTED')) {
    await fillOnScreen(finMgr, e.evaluation_id, [4, 4, 5], 'Reliable work all year');
  }
  for (const e of (await myTasks(finMgr)).filter((x) => x.status !== 'SUBMITTED')) {
    await submitByApi(finMgr, e.evaluation_id, 4, 'My own view of the year');
  }

  // The other four departments
  for (const p of everyone.filter((x) => x.dept !== 0)) {
    if (skips.has(p.username)) continue;
    const page = await as(browser, p);
    for (const e of (await myTasks(page)).filter((x) => x.status !== 'SUBMITTED')) {
      await submitByApi(page, e.evaluation_id, ratingFor(p, e.relationship_type), `${p.first} (${e.relationship_type.toLowerCase()})`);
    }
    if (p.role === 'STAFF') await done(p);
  }

  // The manager's Team Reports page lists the team; peers stay anonymous
  await finMgr.goto('/team-reviews');
  await expect(finMgr.getByText(`${staff[0].first} ${staff[0].last}`).first()).toBeVisible();
  await expect(finMgr.locator('tr').filter({ hasText: 'Peer' }).getByRole('link', { name: 'Open' })).toHaveCount(0);
  await shot(finMgr, '09-team-reports');

  // HR reminds the three who have not finished
  await hr.goto('/admin/cycles');
  await cycleCard(hr, 'Remind').getByRole('button', { name: 'Remind' }).click();
  const late = await as(browser, staff[10]);
  await expect.poll(async () =>
    JSON.stringify((await api(late, 'GET', '/notifications/')).body).toLowerCase().includes('remind')).toBe(true);
  await done(staff[10]);
});

// ---------------------------------------------------------------------------------------------
const results = async () =>
  list((await api(hr, 'GET', `/calibration/results/?cycle_id=${cycleId}`)).body) as any[];

test('6. HR calculates; managers approve their teams; HR approves the managers and publishes', async ({ browser }) => {
  if (['PUBLISHED', 'CLOSED'].includes(await cycleStatus())) return; // done by an earlier run
  await hr.goto('/admin/cycles');
  await cycleCard(hr, 'Calculate').getByRole('button', { name: 'Calculate' }).click();
  await expect.poll(async () => (await results()).length).toBe(30);

  // HR raises one score for an extra project
  await hr.goto('/admin/calibration');
  const row = hr.locator('tr', { hasText: `${staff[1].first} ${staff[1].last}` });
  await row.getByRole('button', { name: 'Adjust' }).click();
  await hr.locator('input[type="range"]').fill('4.8');
  await hr.getByPlaceholder('Why should this score change?').fill('Led the new budgeting system');
  await hr.getByRole('button', { name: 'Save Adjusted Score' }).click();
  await expect(row).toContainText('4.80');
  await shot(hr, '10-calibration');

  // A manager cannot approve someone outside their team
  const finMgr = await as(browser, managers[0]);
  const outsider = (await results()).find((r) => r.evaluatee_id === staff[5].id);
  expect((await api(finMgr, 'POST', `/results/${outsider.id}/approve/`, {})).status).toBe(403);

  for (const m of managers) {
    const page = await as(browser, m);
    await page.goto('/team-reviews');
    await page.getByRole('button', { name: 'Results & Approvals' }).click();
    for (const s of staff.filter((x) => x.dept === m.dept)) {
      const r = page.locator('tr', { hasText: `${s.first} ${s.last}` });
      await r.getByRole('button', { name: 'Approve' }).click();
      await expect(r.getByRole('button', { name: 'Approve' })).toHaveCount(0);
    }
    if (m === managers[0]) await shot(page, '11-manager-approved');
  }

  // Nobody manages the managers, so HR approves their results
  await hr.goto('/admin/calibration');
  for (const m of managers) {
    await hr.locator('tr', { hasText: `${m.first} ${m.last}` }).getByRole('button', { name: 'Approve' }).click();
  }
  await expect.poll(async () => (await results()).every((r) => r.status === 'APPROVED')).toBe(true);

  await hr.goto('/admin/cycles');
  await cycleCard(hr, 'Publish').getByRole('button', { name: 'Publish' }).click();
  await expect.poll(async () => (await results()).every((r) => r.status === 'PUBLISHED')).toBe(true);
});

test('7. staff read and acknowledge results, one appeal is decided, reports, cycle closed', async ({ browser }) => {
  const resultOf = async (p: Person) => (await results()).find((r) => r.evaluatee_id === p.id);

  // Every person sees exactly their own result
  for (const p of everyone) {
    const page = await as(browser, p);
    const mine = list((await api(page, 'GET', '/results/my/')).body).filter((r: any) => r.cycle_id === cycleId);
    expect(mine, p.username).toHaveLength(1);
    // Someone outside their team (a manager may open their own staff's results)
    const other = staff.find((x) => x !== p && x.dept !== p.dept)!;
    const someoneElse = await resultOf(other);
    expect((await api(page, 'GET', `/results/${someoneElse.id}/`)).status, `${p.username} opens ${other.username}`).toBe(403);
    if (p.role === 'MANAGER') {
      const mine = await resultOf(staff.find((x) => x.dept === p.dept)!);
      expect((await api(page, 'GET', `/results/${mine.id}/`)).status, `${p.username} opens their own staff`).toBe(200);
    }
    if (p.role === 'STAFF' && p.dept > 0) await done(p);
  }

  // The manager records the review discussion, then the employee acknowledges
  const finMgr = await as(browser, managers[0]);
  const dara = staff[0];
  const daraResult = await resultOf(dara);
  await finMgr.goto(`/my-results/${daraResult.id}`);
  await finMgr.getByLabel('What was discussed').fill('Talked through the scores and agreed on next year.');
  await finMgr.getByLabel('Goal 1', { exact: true }).fill('Automate the monthly report');
  await finMgr.getByLabel('Goal 1 due date').fill('2027-06-30');
  await finMgr.getByRole('button', { name: 'Save discussion' }).click();
  await expect(finMgr.getByText('Automate the monthly report')).toBeVisible();

  const daraPage = await as(browser, dara);
  await daraPage.goto(`/my-results/${daraResult.id}`);
  await daraPage.getByRole('button', { name: 'Acknowledge Result' }).click();
  await daraPage.getByPlaceholder('Type any comments').fill('Thank you, I agree');
  await daraPage.getByRole('button', { name: 'Confirm Acknowledgment' }).click();
  await expect(daraPage.getByText(/Acknowledged on/)).toBeVisible();
  await shot(daraPage, '12-staff-acknowledged');

  // Another Finance staff member appeals; HR raises the score
  const sophea = staff[1 + 1];
  const appealResult = await resultOf(sophea);
  await finMgr.goto(`/my-results/${appealResult.id}`);
  await finMgr.getByLabel('What was discussed').fill('Discussed the result.');
  await finMgr.getByLabel('Goal 1', { exact: true }).fill('Lead one cross-team project');
  await finMgr.getByRole('button', { name: 'Save discussion' }).click();
  await expect(finMgr.getByText('Lead one cross-team project')).toBeVisible();
  const appealPage = await as(browser, sophea);
  await appealPage.goto(`/my-results/${appealResult.id}`);
  await appealPage.getByRole('button', { name: 'Appeal Result' }).click();
  await appealPage.getByPlaceholder('Explain specifically').fill('My audit work in November was not counted');
  await appealPage.getByRole('button', { name: 'Submit Official Appeal' }).click();
  await expect(appealPage.getByText('Appeal Under Review')).toBeVisible();

  await hr.goto('/admin/calibration');
  const row = hr.locator('tr', { hasText: `${sophea.first} ${sophea.last}` });
  await row.getByRole('button', { name: 'Decide Appeal' }).click();
  await expect(hr.getByText('My audit work in November was not counted')).toBeVisible();
  await hr.locator('input[type="range"]').fill('4.5');
  await hr.getByPlaceholder('Why should this score change?').fill('Accepted: the audit was a major piece of work');
  await hr.getByRole('button', { name: 'Save Adjusted Score' }).click();
  await expect(row).toContainText('4.50');
  await appealPage.reload();
  await expect(appealPage.getByText('Appeal accepted', { exact: true })).toBeVisible();
  await shot(appealPage, '13-appeal-accepted');

  // Reports for HR
  await hr.goto('/reports');
  await expect(hr.locator('main')).toContainText(/Report/i);
  const summary = (await api(hr, 'GET', `/reports/summary/?cycle_id=${cycleId}`)).body;
  expect(summary).toBeTruthy();
  await shot(hr, '14-reports');

  await hr.goto('/admin/cycles');
  await cycleCard(hr, 'Close Cycle').getByRole('button', { name: 'Close Cycle' }).click();
  await expect.poll(async () => (await api(hr, 'GET', `/cycles/${cycleId}/`)).body.status).toBe('CLOSED');
  await shot(hr, '15-cycle-closed');

  await hr.goto('/admin/settings');
  await expect(hr.getByText('Database and scoring are working')).toBeVisible();
});
