import { test, expect, Browser, Page } from '@playwright/test';

/**
 * One complete review, in the order HR runs it:
 *   1. set up the department, staff, form and cycle
 *   2. self, manager, peer and subordinate evaluations (the last two anonymous)
 *   3. calibrate, approve, publish
 *   4. the manager's discussion with the employee, and the next goals
 *   5. appeal (one rejected, one accepted), acknowledge, close the cycle
 *
 * It writes real records (codes start with E2E-) to whichever database the
 * site uses, and leaves them there so they can be inspected afterwards.
 */
const API = '/api/proxy/v1';
const PASSWORD = 'Review@2026';
const SHOTS = process.env.E2E_SHOTS;

test.describe.configure({ mode: 'serial' });

const id = Date.now().toString(36).slice(-5);
const managerLogin = `manager.${id}`;
const employeeLogin = `employee.${id}`;
const peerLogins = [1, 2, 3].map((n) => `peer${n}.${id}`);
const department = `E2E Department ${id}`;
const cycleCode = `E2E-CYC-${id}`.toUpperCase();
const cycleName = `Performance Review ${id}`;
const formCode = `E2E-FORM-${id}`.toUpperCase();

let admin: Page, manager: Page, employee: Page;
let peers: Page[] = [];
let formId: number, resultId: number, managerResultId: number, cycleId: number;
let employeeUserId: number, managerUserId: number;

async function signIn(browser: Browser, username: string, password: string) {
  const page = await (await browser.newContext({ baseURL: 'http://localhost:3000' })).newPage();
  await page.goto('/login');
  await page.fill('input[type="text"]', username);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard');
  return page;
}

// Runs in the page, so it carries the signed-in user's cookies like the site itself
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

async function create(page: Page, path: string, data: unknown) {
  const res = await api(page, 'POST', path, data);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body;
}

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

const cycleCard = (page: Page) =>
  page.locator('div.rounded-2xl').filter({ hasText: cycleCode }).filter({ has: page.getByRole('button', { name: 'Assign' }) }).last();

async function openEvaluation(page: Page, relationship: string, evaluateeId: number) {
  const list = (await api(page, 'GET', `/evaluations/my/?cycle_id=${cycleId}`)).body;
  const item = list.find(
    (e: { relationship_type: string; evaluatee_id: number }) =>
      e.relationship_type === relationship && e.evaluatee_id === evaluateeId
  );
  await page.goto('/my-evaluations');
  await page.locator(`a[href="/my-evaluations/${item.evaluation_id}"]`).first().click();
  await page.waitForURL('**/my-evaluations/*');
  return item.evaluation_id as number;
}

// Inside <main>: the notification bell is also a button whose name is a number
const ratingButton = (page: Page, rating: number) =>
  page.locator('main').getByRole('button', { name: new RegExp(`^${rating}\\b`) });

async function fill(page: Page, ratings: [number, number], remark: string) {
  for (const [i, rating] of ratings.entries()) {
    await ratingButton(page, rating).nth(i).click();
  }
  await page.getByRole('button', { name: 'Yes /' }).click();
  await page.getByLabel('Leadership').check();
  await page.locator('input[type="number"]').fill('12');
  await page.locator('input[type="date"]').fill('2026-12-01');
  await page.getByPlaceholder('Type your response here').fill(remark);
  await page.getByPlaceholder('Final summary commentary').fill(remark);
}

async function submit(page: Page) {
  await page.getByRole('button', { name: 'Submit Evaluation' }).first().click();
  await page.getByRole('button', { name: 'Confirm & Submit' }).click();
  await page.waitForURL(/\/my-evaluations$/);
}

test.beforeAll(async ({ browser }) => {
  admin = await signIn(browser, 'admin', 'admin123');
  admin.on('dialog', (dialog) => dialog.accept()); // publishing and closing ask first
});

/** Answer every question over the API, for the evaluators whose screens are not under test. */
async function submitByApi(page: Page, relationship: string, evaluateeId: number, rating: number, remark: string) {
  const list = (await api(page, 'GET', `/evaluations/my/?cycle_id=${cycleId}`)).body;
  const item = list.find(
    (e: { relationship_type: string; evaluatee_id: number }) =>
      e.relationship_type === relationship && e.evaluatee_id === evaluateeId
  );
  const questions = (await api(page, 'GET', `/evaluations/${item.evaluation_id}/`)).body.form.sections[0].questions;
  const values: Record<string, object> = {
    RATING: { rating_value: rating }, YES_NO: { bool_value: true }, NUMBER: { number_value: 12 },
    DATE: { date_value: '2026-12-01' }, TEXT: { text_value: remark },
  };
  const res = await api(page, 'POST', `/evaluations/${item.evaluation_id}/submit/`, {
    overall_comment: remark,
    answers: questions.map((q: { id: number; question_type: string; options: { id: number }[] }) => ({
      question_id: q.id,
      ...(q.question_type === 'SINGLE_CHOICE' ? { option_id: q.options[0].id } : values[q.question_type]),
    })),
  });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

const resultsOf = async () =>
  (await api(admin, 'GET', `/calibration/results/?cycle_id=${cycleId}`)).body.results as {
    id: number; evaluatee_id: number; final_score: string; status: string;
  }[];
const resultFor = async (userId: number) => (await resultsOf()).find((r) => r.evaluatee_id === userId)!;
const calibrationRow = (name: string) => admin.locator('tr', { hasText: `${name} ${id.toUpperCase()}` });

test('1. HR sets up the department, staff and a form with every question type', async ({ browser }) => {
  await admin.goto('/admin/departments');
  await admin.getByLabel('Department code').fill(`E2E-DEP-${id}`.toUpperCase());
  await admin.getByLabel('Department name').fill(department);
  await admin.getByRole('button', { name: 'Add department' }).click();
  await expect(admin.locator('tr', { hasText: department })).toBeVisible();
  await admin.getByLabel('Position code').fill(`E2E-POS-${id}`.toUpperCase());
  await admin.getByLabel('Position title').fill(`E2E Analyst ${id}`);
  await admin.getByRole('button', { name: 'Add position' }).click();
  await expect(admin.getByText(`E2E Analyst ${id}`)).toBeVisible();
  await shot(admin, '01-departments');

  const meta = (await api(admin, 'GET', '/admin/users/meta/')).body;
  const unit = meta.org_units.find((u: { name: string }) => u.name === department);
  const position = meta.positions.find((x: { title: string }) => x.title === `E2E Analyst ${id}`);
  const staff = (login: string, first: string, role: string, managerId?: number) =>
    create(admin, '/admin/users/', {
      username: login, email: `${login}@example.com`, password: PASSWORD,
      first_name: first, last_name: id.toUpperCase(), user_type: 'STAFF',
      org_unit_id: unit.id, position_id: position.id, manager_id: managerId ?? null,
      role_codes: [role],
    });
  // No MANAGER role: having staff is enough to get the Team Reports menu
  managerUserId = (await staff(managerLogin, 'Manager', 'STAFF')).id;
  employeeUserId = (await staff(employeeLogin, 'Employee', 'STAFF', managerUserId)).id;
  for (const [n, login] of peerLogins.entries()) await staff(login, `Peer${n + 1}`, 'STAFF', managerUserId);

  const type = (await api(admin, 'GET', '/evaluation-types/')).body[0];
  const scale = (await api(admin, 'GET', '/rating-scales/')).body.find((s: { code: string }) => s.code === 'LIKERT_5');
  const competencies = (await api(admin, 'GET', '/competencies/')).body;
  const form = await create(admin, '/forms/', {
    code: formCode, name: `Staff Performance Form ${id}`, evaluation_type_id: type.id,
    default_scale_id: scale.id, status: 'DRAFT',
  });
  formId = form.id;
  const section = await create(admin, `/forms/${formId}/sections/`, { title: 'Performance', weight: 100, sort_order: 1 });
  const question = (text: string, questionType: string, order: number, extra = {}) =>
    create(admin, `/sections/${section.id}/questions/`, {
      question_text: text, question_type: questionType, is_required: true, sort_order: order,
      weight: 0, is_scored: false, ...extra,
    });
  const rating = { weight: 50, is_scored: true, scale_id: scale.id };
  await question('Delivers quality work on time', 'RATING', 1, { ...rating, competency_id: competencies[0].id });
  await question('Works well with the team', 'RATING', 2, { ...rating, competency_id: competencies[1].id });
  await question('Met the goals set last year', 'YES_NO', 3);
  await question('Most useful training next', 'SINGLE_CHOICE', 4, {
    options: [{ label: 'Leadership', sort_order: 1 }, { label: 'Technical', sort_order: 2 }],
  });
  await question('Number of projects completed', 'NUMBER', 5);
  await question('Date of last one-to-one', 'DATE', 6);
  await question('Describe the main achievement', 'TEXT', 7);
  expect((await api(admin, 'PATCH', `/forms/${formId}/`, { status: 'PUBLISHED' })).status).toBe(200);

  manager = await signIn(browser, managerLogin, PASSWORD);
  employee = await signIn(browser, employeeLogin, PASSWORD);
  peers = [];
  for (const login of peerLogins) peers.push(await signIn(browser, login, PASSWORD));
});

test('1. HR creates the cycle for that department and assigns all four groups', async () => {
  await admin.goto('/admin/cycles');
  await admin.getByRole('button', { name: 'New Evaluation Cycle' }).click();
  await admin.getByPlaceholder('e.g. PERF-2027').fill(cycleCode);
  await admin.getByPlaceholder('e.g. Annual Staff Evaluation').fill(cycleName);
  await admin.locator('select[required]').first().selectOption({ index: 1 });
  await admin.getByLabel('Self form').selectOption(String(formId));
  await admin.getByLabel('Manager form').selectOption(String(formId));
  await admin.getByLabel('Peer form').selectOption(String(formId));
  await admin.getByLabel('Subordinate form').selectOption(String(formId));
  await admin.getByRole('checkbox', { name: department }).check();
  await shot(admin, '02-create-cycle');
  await admin.locator('form button[type="submit"]').click();
  await expect(cycleCard(admin)).toContainText('Self');
  const cycles = (await api(admin, 'GET', '/cycles/')).body;
  cycleId = (cycles.results ?? cycles).find((c: { code: string }) => c.code === cycleCode).id;

  // Choices can still be changed before anyone is assigned
  await cycleCard(admin).getByRole('button', { name: 'Forms & departments' }).click();
  await expect(admin.getByLabel('Manager form')).toHaveValue(String(formId));
  await expect(admin.getByRole('checkbox', { name: department })).toBeChecked();
  await admin.getByRole('button', { name: 'Save Forms' }).click();
  await expect(admin.getByText('Evaluation forms saved')).toBeVisible();

  await cycleCard(admin).getByRole('button', { name: 'Assign' }).click();
  await expect(cycleCard(admin).getByRole('button', { name: 'Forms & departments' })).toHaveCount(0);
  // Only this department: 5 self + 4 manager + 4 x 3 peer + 4 subordinate
  await expect(cycleCard(admin)).toContainText('0 / 25');
  await expect(cycleCard(admin)).toContainText(department);
  await shot(admin, '03-cycle-assigned');
});

test('2. self, manager, peer and subordinate evaluations', async () => {
  await openEvaluation(employee, 'SELF', employeeUserId);
  await fill(employee, [5, 5], 'Delivered the reporting project');
  await employee.getByRole('button', { name: 'Save Draft' }).first().click();
  await expect(employee.getByText(/saved/i).first()).toBeVisible();
  await employee.reload();
  await expect(employee.locator('input[type="number"]')).toHaveValue('12');
  await expect(employee.getByLabel('Leadership')).toBeChecked();
  await expect(employee.locator('input[type="date"]')).toHaveValue('2026-12-01');
  await expect(employee.getByRole('button', { name: 'Yes /' })).toHaveClass(/border-blue-600/);
  await shot(employee, '04-self-evaluation');
  await submit(employee);

  const review = await openEvaluation(manager, 'MANAGER', employeeUserId);
  await fill(manager, [4, 4], 'Good work this year');
  await submit(manager);
  const returned = await api(admin, 'POST', `/evaluations/${review}/request-revision/`, { reason: 'Please reconsider teamwork' });
  expect(returned.status, JSON.stringify(returned.body)).toBe(200);
  await manager.goto(`/my-evaluations/${review}`);
  await expect(manager.getByText('Please reconsider teamwork')).toBeVisible();
  await ratingButton(manager, 3).nth(1).click();
  await submit(manager);

  await submitByApi(manager, 'SELF', managerUserId, 4, 'My own view');
  for (const peer of peers) await submitByApi(peer, 'PEER', employeeUserId, 4, 'Peer remark');
  for (const peer of peers.slice(0, 2)) await submitByApi(peer, 'SUBORDINATE', managerUserId, 2, 'Subordinate secret');

  // The manager sees that peers answered, not who
  await manager.goto('/team-reviews');
  const peerRows = manager.locator('tr').filter({ has: manager.getByText('Peer', { exact: true }) });
  await expect(peerRows).toHaveCount(12);
  await expect(peerRows.filter({ hasText: 'by Anonymous' })).toHaveCount(12);
  await expect(peerRows.getByRole('link', { name: 'Open' })).toHaveCount(0);
  await shot(manager, '05-anonymous-peers');

  // Everyone who has not finished gets one reminder
  await admin.goto('/admin/cycles');
  await cycleCard(admin).getByRole('button', { name: 'Remind' }).click();
  await expect.poll(async () =>
    JSON.stringify((await api(peers[0], 'GET', '/notifications/')).body).toLowerCase().includes('remind')
  ).toBe(true);

  await employee.goto('/my-results');
  await employee.waitForTimeout(2000);
  await expect(employee.locator('a[href*="/my-results/"]')).toHaveCount(0);
});

test('3. HR calibrates, the manager approves, HR publishes', async () => {
  await admin.goto('/admin/cycles');
  await cycleCard(admin).getByRole('button', { name: 'Calculate' }).click();
  await expect.poll(async () => (await resultsOf()).length).toBe(2);
  const score = Number((await resultFor(employeeUserId)).final_score);
  expect(score).toBe(3.958); // (5.0 x 30 + 3.5 x 70 + 4.0 x 20) / 120
  resultId = (await resultFor(employeeUserId)).id;
  managerResultId = (await resultFor(managerUserId)).id;
  // Two subordinates are too few to stay anonymous, so their 2.0 is left out of the score
  expect(Number((await resultFor(managerUserId)).final_score)).toBe(4);

  // Nothing leaks, and nothing can be changed, before publication
  for (const [method, path, body] of [
    ['GET', `/results/${resultId}/`],
    ['GET', '/calibration/results/'],
    ['GET', '/org-units/'],
    ['POST', '/calibration/adjust/', { result_id: resultId, new_score: 5, reason: 'Not allowed' }],
    ['POST', `/results/${resultId}/approve/`, {}],
  ] as const) {
    expect((await api(employee, method, path, body)).status, path).toBe(403);
  }
  await employee.goto('/admin/calibration');
  await expect(employee.getByText('Administrators only')).toBeVisible();
  await shot(employee, '06-employee-blocked');

  await admin.goto('/admin/calibration');
  const row = calibrationRow('Employee');
  await row.getByRole('button', { name: 'Adjust' }).click();
  await admin.locator('input[type="range"]').fill('4.3');
  await admin.getByPlaceholder('Why should this score change?').fill('Led an extra project in Q4');
  await admin.getByRole('button', { name: 'Save Adjusted Score' }).click();
  await expect(row).toContainText('4.30');
  await shot(admin, '07-calibrated');

  // Publishing waits for every approval
  await admin.goto('/admin/cycles');
  await cycleCard(admin).getByRole('button', { name: 'Publish' }).click();
  await expect(admin.getByText(/2 result\(s\) are not approved yet/)).toBeVisible();
  await shot(admin, '08-publish-needs-approval');

  await manager.goto('/dashboard');
  await manager.getByRole('link', { name: 'Team Reports' }).click();
  await manager.getByRole('button', { name: 'Results & Approvals' }).click();
  await manager.locator('tr', { hasText: `Employee ${id.toUpperCase()}` }).getByRole('button', { name: 'Approve' }).click();
  await expect.poll(async () => (await resultFor(employeeUserId)).status).toBe('APPROVED');
  await shot(manager, '09-manager-approved');

  // Nobody manages the manager, so HR approves that result
  await admin.goto('/admin/calibration');
  await calibrationRow('Manager').getByRole('button', { name: 'Approve' }).click();
  await expect.poll(async () => (await resultFor(managerUserId)).status).toBe('APPROVED');

  await admin.goto('/admin/cycles');
  await cycleCard(admin).getByRole('button', { name: 'Publish' }).click();
  await expect.poll(async () => (await resultFor(employeeUserId)).status).toBe('PUBLISHED');
});

test('4. the manager discusses the result and agrees the next goals', async () => {
  const inbox = (await api(employee, 'GET', '/notifications/')).body;
  const notice = (inbox.results ?? inbox.notifications ?? inbox).find((n: { link_url: string }) =>
    n.link_url?.includes('/my-results/')
  );
  expect(notice.link_url).toBe(`/my-results/${resultId}`);
  await employee.goto(notice.link_url);
  await expect(employee.getByText('4.30').first()).toBeVisible();
  await employee.reload();
  await expect(employee.getByText('4.30').first()).toBeVisible();
  await expect(employee.getByText('12.00')).toHaveCount(0); // a plain number is not a score
  // Three peers answered: their score is shown, their names are not
  await expect(employee.getByText('Peer remark').first()).toBeVisible();
  await expect(employee.getByText('Peer1')).toHaveCount(0);
  await expect(employee.getByText('Your manager will meet you')).toBeVisible();
  await expect(employee.getByRole('button', { name: 'Acknowledge Result' })).toHaveCount(0);
  await expect(employee.getByRole('button', { name: 'Save discussion' })).toHaveCount(0);
  await shot(employee, '10-employee-waits-for-discussion');

  await manager.goto('/team-reviews');
  await manager.getByRole('button', { name: 'Results & Approvals' }).click();
  await manager.getByRole('link', { name: 'Discussion & Goals' }).click();
  await manager.getByLabel('What was discussed').fill('Went through the scores and agreed where to grow next.');
  await manager.getByLabel('Goal 1', { exact: true }).fill('Lead the 2027 reporting project');
  await manager.getByLabel('Goal 1 due date').fill('2027-06-30');
  await manager.getByRole('button', { name: 'Add goal' }).click();
  await manager.getByLabel('Goal 2', { exact: true }).fill('Finish leadership training');
  await shot(manager, '11-discussion-form');
  await manager.getByRole('button', { name: 'Save discussion' }).click();
  await expect(manager.getByText('Finish leadership training')).toBeVisible();

  await employee.reload();
  await employee.getByLabel('Progress of Lead the 2027 reporting project').selectOption('25');
  await expect
    .poll(async () => (await api(employee, 'GET', `/results/${resultId}/discussion/`)).body.goals[0].status)
    .toBe('ON_TRACK');
  await expect(employee.getByRole('button', { name: 'Acknowledge Result' })).toBeVisible();
  await shot(employee, '12-employee-goals');
});

test('5. appeals are rejected or accepted, results acknowledged, the cycle closed', async () => {
  const appeal = async (page: Page, reason: string) => {
    await page.getByRole('button', { name: 'Appeal Result' }).click();
    await page.getByPlaceholder('Explain specifically').fill(reason);
    await page.getByRole('button', { name: 'Submit Official Appeal' }).click();
    await expect(page.getByText('Appeal Under Review')).toBeVisible();
  };
  const acknowledge = async (page: Page) => {
    await page.getByRole('button', { name: 'Acknowledge Result' }).click();
    await page.getByPlaceholder('Type any comments').fill('Thank you, I agree');
    await page.getByRole('button', { name: 'Confirm Acknowledgment' }).click();
    await expect(page.getByText(/Acknowledged on/)).toBeVisible();
  };

  // Only two subordinates answered, so the manager must not see that score or text
  await manager.goto(`/my-results/${managerResultId}`);
  await expect(manager.getByText('Anonymity Protection Active')).toBeVisible();
  await expect(manager.getByText('Subordinate secret')).toHaveCount(0);
  await shot(manager, '13-subordinate-score-hidden');

  await appeal(employee, 'My December project was not included');
  await appeal(manager, 'Two people is too few to judge me');

  await admin.goto('/admin/cycles');
  const card = admin.locator('div.rounded-2xl').filter({ hasText: cycleCode }).filter({ has: admin.getByRole('button', { name: 'Close Cycle' }) }).last();
  await card.getByRole('button', { name: 'Close Cycle' }).click();
  await expect(admin.getByText(/2 appeal\(s\) are still open/)).toBeVisible();

  await admin.goto('/admin/calibration');
  await calibrationRow('Employee').getByRole('button', { name: 'Decide Appeal' }).click();
  await expect(admin.getByText('My December project was not included')).toBeVisible();
  await admin.getByPlaceholder('Why should this score change?').fill('That project was already counted in calibration');
  await shot(admin, '14-decide-appeal');
  await admin.getByRole('button', { name: 'Reject Appeal' }).click();
  await expect(calibrationRow('Employee')).toContainText('Published');
  await expect(calibrationRow('Employee').getByRole('button', { name: 'Adjust' })).toBeDisabled();

  await calibrationRow('Manager').getByRole('button', { name: 'Decide Appeal' }).click();
  await admin.locator('input[type="range"]').fill('3.5');
  await admin.getByPlaceholder('Why should this score change?').fill('Accepted: too few subordinate answers');
  await admin.getByRole('button', { name: 'Save Adjusted Score' }).click();
  await expect(calibrationRow('Manager')).toContainText('Published');

  await employee.reload();
  await expect(employee.getByText('Appeal not accepted')).toBeVisible();
  await expect(employee.getByText('That project was already counted in calibration')).toBeVisible();
  await expect(employee.getByText('4.30').first()).toBeVisible();
  await acknowledge(employee);
  await employee.waitForTimeout(1500); // let the chart finish drawing
  await shot(employee, '15-employee-acknowledged');

  await manager.reload();
  await expect(manager.getByText('Appeal accepted', { exact: true })).toBeVisible();
  await expect(manager.getByText('3.50').first()).toBeVisible();
  await acknowledge(manager);

  await admin.goto('/admin/cycles');
  await card.getByRole('button', { name: 'Close Cycle' }).click();
  await expect
    .poll(async () => (await api(admin, 'GET', `/cycles/${cycleId}/`)).body.status)
    .toBe('CLOSED');
  await shot(admin, '16-cycle-closed');
});

test('a guest survey response does not touch the review, and System Admin shows real health', async ({ browser }) => {
  const questions = (await api(admin, 'GET', `/forms/${formId}/`)).body.sections[0].questions;
  const values: Record<string, object> = {
    RATING: { rating_value: 1 }, YES_NO: { bool_value: true }, NUMBER: { number_value: 1 },
    DATE: { date_value: '2026-12-01' }, TEXT: { text_value: 'Guest reply' },
  };
  const guest = await (await browser.newContext({ baseURL: 'http://localhost:3000' })).newPage();
  await guest.goto(`/serve/forms/${formId}`);
  await create(guest, `/public/forms/${formId}/submit/`, {
    guest_name: `Guest ${id}`,
    answers: questions.map((q: { id: number; question_type: string; options: { id: number }[] }) => ({
      question_id: q.id,
      ...(q.question_type === 'SINGLE_CHOICE' ? { option_id: q.options[0].id } : values[q.question_type]),
    })),
  });
  const after = (await api(employee, 'GET', `/results/${resultId}/`)).body;
  expect(Number(after.final_score)).toBe(4.3);

  // Unpublishing closes the link; publishing again opens it
  await api(admin, 'PATCH', `/forms/${formId}/`, { status: 'DRAFT' });
  await guest.goto(`/serve/forms/${formId}`);
  await expect(guest.getByText('This form is not published')).toBeVisible();
  await shot(guest, '18-unpublished-form');
  await api(admin, 'PATCH', `/forms/${formId}/`, { status: 'PUBLISHED' });
  await guest.reload();
  await expect(guest.getByText('Delivers quality work on time')).toBeVisible();

  await admin.goto('/admin/settings');
  await expect(admin.getByText('Database and scoring are working')).toBeVisible();
  await shot(admin, '17-system-health');
  console.log(JSON.stringify({ managerLogin, employeeLogin, peerLogins, PASSWORD, cycleCode, cycleId, formCode, formId, employeeUserId, resultId }));
});
