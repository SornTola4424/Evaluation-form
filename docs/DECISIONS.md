# System Architecture, Database Schema, Flows & API Reference (`DECISIONS.md`)

This document is the user guide and the technical documentation for the **Evaluation Management System**. The step-by-step guide for Staff, Managers and HR is in [section 3](#3-system-workflow--how-to-use). The document also covers the technology stack, system architecture, end-to-end workflows, all 50 Oracle database tables with columns and relationships, all REST & BFF API endpoints, and key engineering decisions.

---

## 1. Technology Stack

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Database** | **Oracle Database Free (23ai)** (`oracledb` in Thin mode — no Instant Client required), Schema Owner: `SORNTOLA`, Service: `FREEPDB1`, Port: `1522`. PL/SQL Package `PKG_EVALUATION` for scoring & cycle automation, plus 5 analytical SQL Views. |
| **Backend** | **Django 6.1.3**, **Django REST Framework 3.18.3**, `djangorestframework-simplejwt 5.5.1` (JWT auth), `drf-spectacular 0.30.0` (OpenAPI 3 / Swagger / Redoc), `django-cors-headers 4.9.0`, `django-filter 26.2`, `django-ratelimit`, `pillow >= 11.0.0`, `python-dotenv >= 1.0.1`. |
| **Frontend** | **Next.js 16.4.6** (App Router + Turbopack/Webpack), **React 19.3.0**, **TypeScript 5**, **Tailwind CSS 4.3.3**, **TanStack React Query 5.108.2**, **Recharts 3.11.0**, English + Khmer text and Light/Dark mode through the app's own providers (`src/app/providers`), **Lucide React 1.77.0**, **Sonner 2.0.8** (toast notifications). |
| **Auth & Security** | Backend-for-Frontend (BFF) cookie proxy in Next.js (`httpOnly`, `SameSite=lax` cookies for `access_token` & `refresh_token`), silent 401 token refresh, login rate limiting per username (5/min), account lockout (`SYSTEM_SETTINGS`), RBAC (`ROLES`, `PERMISSIONS`, `USER_ROLES`). |
| **Testing & Tooling** | `pytest >= 8.0.0`, `pytest-django >= 4.8.0`, Django `ExistingDBTestRunner`, **Playwright 1.65.1** (E2E), `openapi-typescript 7.13.0`. |

---

## 2. System Architecture

```mermaid
flowchart LR
    Browser["Browser (Next.js App Router UI)"]
    MW["Next.js Middleware (Route Guard)"]
    BFFAuth["Next.js BFF Auth Routes (/api/auth/*)"]
    BFFProxy["Next.js API Proxy (/api/proxy/[...path])"]
    DRF["Django 6 + DRF (/api/v1/*)"]
    Procs["OracleEvaluationProcs Bridge"]
    Oracle["Oracle Database 23ai (SORNTOLA)"]
    PKG["PL/SQL Package: PKG_EVALUATION"]

    Browser --> MW
    MW --> Browser
    Browser --> BFFAuth
    Browser --> BFFProxy
    BFFAuth -->|"Sets httpOnly JWT Cookies"| Browser
    BFFAuth --> DRF
    BFFProxy -->|"Injects Bearer JWT & Auto-Refreshes 401"| DRF
    DRF --> Procs
    DRF -->|"Django ORM (managed=False)"| Oracle
    Procs -->|"@transaction.atomic"| PKG
    PKG --> Oracle
```

### Key Architectural Layers
1. **Next.js Frontend & BFF (`evaluation_front`)**:
   - Protected routes under `src/app/(app)/*` are guarded by `src/middleware.ts` (unauthenticated users redirect to `/login`).
   - Authentication endpoints (`/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, `/api/auth/session`) store JWT tokens strictly in `httpOnly` cookies — tokens are never stored in `localStorage`.
   - All client API calls go through `/api/proxy/[...path]`, which attaches the `Authorization: Bearer <access_token>` header and automatically refreshes expired tokens via `/api/v1/auth/refresh/` on `401 Unauthorized`.
2. **Django REST API (`Evaluation_backend`)**:
   - Custom user model `AUTH_USER_MODEL = 'accounts.User'` mapped directly to `SORNTOLA.USERS` (`managed = False`).
   - All 50 domain tables use `class Meta: managed = False` so Oracle owns the schema DDL.
   - `OracleEmptyStringCleanMixin` converts empty strings `""` to `None` before saving (because Oracle treats `''` as `NULL`).
   - Global exception handler (`apps.common.exceptions.custom_exception_handler`) normalizes error responses to `{"error": "...", "code": <status>, "success": false, "details": ...}` and translates `ORA-20001..20031` to HTTP `400`, `ORA-20040..20041` to HTTP `413`.
3. **Oracle 23ai Database & PL/SQL Engine (`SORNTOLA`)**:
   - Core workflow computations (`generate_assignments`, `submit_evaluation`, `calculate_results`, `apply_calibration`, `publish_results`, `in_scope`, `get_grade`, `rel_weight`) run inside `SORNTOLA.PKG_EVALUATION`.
   - Analytical dashboards query pre-built Oracle Views (`V_CYCLE_PROGRESS`, `V_GRADE_DISTRIBUTION`, `V_OVERDUE_ASSIGNMENTS`, `V_RESULTS_DETAIL`, `V_UNIT_COMPETENCY_AVG`).

---

## 3. System Workflow & How to Use

Menu and button names are written as on screen, with the Khmer name beside them. To install and start the system, see [README.md](../README.md).

Sections 3.1 to 3.6 are the user guide: what each role can do, and how, step by step. Sections 3.7 to 3.15 explain the review process in more detail.

### 3.1 Who Uses the System

The system has exactly three roles. Each account has one of them.

| Role | Who | What they do |
| :--- | :--- | :--- |
| **HR** (ធនធានមនុស្ស) | Human resources | Runs the system: staff, departments, forms, review cycles, scores, appeals, reports and settings |
| **Manager** (អ្នកគ្រប់គ្រង) | Head of a department | Evaluates their staff, approves their staff's results, holds the review discussion and sets goals |
| **Staff** (បុគ្គលិក) | Every other employee | Evaluates themselves and colleagues, reads their own result, acknowledges or appeals |

A person who answers a shared survey without an account is a **guest**. Guests have no role and see only the survey.

New accounts get the **Staff** role unless HR chooses another. The *Team Reports* menu does not depend on the role: anyone chosen as another employee's manager in *Users* gets it.

**Menus by role**

| Menu (Khmer) | Staff | Manager | HR |
| :--- | :---: | :---: | :---: |
| Dashboard (ទំព័រដើម) | ✓ | ✓ | ✓ |
| My Evaluations (ការវាយតម្លៃរបស់ខ្ញុំ) | ✓ | ✓ | ✓ |
| My Results (លទ្ធផលរបស់ខ្ញុំ) | ✓ | ✓ | ✓ |
| Team Reports (របាយការណ៍ក្រុម) | | ✓ | ✓ named *Staff Reviews* |
| Forms (ទម្រង់វាយតម្លៃ) | ✓ own forms | ✓ own forms | ✓ all forms |
| Review Cycles (វដ្តវាយតម្លៃ) | | | ✓ |
| Scores & Appeals (ពិន្ទុ និងការប្តឹងតវ៉ា) | | | ✓ |
| Reports (របាយការណ៍) | | | ✓ |
| Users (អ្នកប្រើប្រាស់), Departments (នាយកដ្ឋាន), System (ប្រព័ន្ធ) | | | ✓ |
| My Profile (គណនីរបស់ខ្ញុំ) | ✓ | ✓ | ✓ |

Opening an HR page from another account shows **Administrators only**, and the server refuses the request (HTTP 403), so hiding the menu is not the only protection.

**What each role may see**

| Information | Staff | Manager | HR |
| :--- | :--- | :--- | :--- |
| Own result | After it is published | After it is published | Always |
| Another person's result | Never | Their own staff only | Everyone |
| Who wrote a peer or subordinate evaluation | Never | Never | Yes |
| Peer or subordinate scores | Only when at least 3 people answered | Same | Always |

Teachers and students are told apart by the account's *User Type*, not by a role. A teacher sees *Student Reports* instead of *Team Reports*, limited to the students who chose them. Signing up always creates a *Staff* account; HR gives the *Manager* and *HR* roles.

### 3.2 Sample Data and Demo Accounts

The database can be filled with a complete example company by entering everything through the screens:

```bash
cd Evaluation_backend && venv/bin/python khmer_reset_data.py --yes   # deletes everything except admin
cd ../evaluation_front && npx playwright test full-system --headed   # types in all the data in Chrome
```

`khmer_reset_data.py` keeps the `admin` account and the configuration tables (roles, permissions, rating scales and bands, evaluation types, system settings, notification templates), and the competencies and academic periods, because no screen exists for creating them. It deletes everything else. The form builder needs at least one competency: on a new database, `seed_demo_data` adds them.

Every account below uses the password `12345678`, except `admin`, which uses `admin123`.

| Department | Manager | Staff |
| :--- | :--- | :--- |
| Finance (ហិរញ្ញវត្ថុ) | `bunthoeun` | `dara`, `sophea`, `pisey`, `vanna`, `kimly` |
| Marketing (ទីផ្សារ) | `sreymom` | `sokun`, `rachana`, `makara`, `nimol`, `thida` |
| Sales (ផ្នែកលក់) | `rathana` | `piseth`, `sreyleak`, `veasna`, `bopha`, `kosal` |
| IT Support (ជំនួយបច្ចេកទេស) | `vibol` | `chenda`, `ratha`, `sovann`, `leakhena`, `samnang` |
| Operations (ប្រតិបត្តិការ) | `chanthou` | `sothy`, `kunthea`, `rithy`, `dalin`, `vuthy` |

HR is `admin`. All five departments belong to *Head Office* (ការិយាល័យកណ្តាល).

What the sample contains:

| Item | State | Good for trying |
| :--- | :--- | :--- |
| **Annual Review 2026** (`ANNUAL-2026`) | Closed. 180 evaluations, 30 published results | Reading results, goals, appeals and reports |
| **Mid-year Review 2027** (`MIDYEAR-2027`) | Open. Finance and Marketing finished; Sales saved drafts; IT Support and Operations not started, with their self-reviews late | Filling in evaluations, reminders, late reviews |
| **Probation Review 2027** (`PROBATION-2027`) | Draft. Forms chosen, nobody assigned | Changing forms and departments, then pressing **Assign** |
| **Office Satisfaction Survey 2026** | Published by `sokun`. 14 staff answers and 2 guest answers | Survey answers and the survey report |

Useful accounts for each situation:

- `vanna`: had a self-review sent back by the manager, then submitted it again.
- `makara`: appeal accepted, score raised to 4.00.
- `sovann`: appeal rejected.
- `kunthea` and `vuthy`: result published but not yet acknowledged.
- `thida` and `sreyleak`: score adjusted by HR.
- `piseth`: mid-year self-review saved as a draft.
- `sothy`: mid-year self-review not started and past its deadline.

### 3.3 Getting Started (every role)

1. **Sign in.** Open the site and enter your username and password. Five wrong passwords in a row lock the account for 15 minutes; HR can unlock it sooner (see [3.6](#36-hr-guide)). The number of attempts is a setting; the sample data sets it to 6.
2. **Read the Dashboard.** It shows what you still have to do, starting with the most urgent, your latest published result, and the review cycles in progress. Press **Fill in** beside an item to open it.
3. **Change language or colours.** In the top bar, press **English** / **ខ្មែរ** to switch language and **Dark mode** / **Light mode** to switch colours. The choice is kept.
4. **Read notifications.** The bell in the top bar shows new evaluations, reminders, results and appeal decisions. Press a notification to open the page it is about, or press **Mark all as read**.
5. **Complete your profile.** Open **Account menu** → **Profile & password**, or *My Profile* in the menu:
   1. Fill in *First name in Khmer*, *Last name in Khmer*, *Phone*, *Date of birth* and *Gender*.
   2. Press **Save changes**.
   3. To add a photo, press the photo and choose a PNG, JPEG or WebP file smaller than 2 MB.

   HR changes the department, position and manager; staff cannot change these themselves.
6. **Change your password.** On *My Profile*, under *Change password*, enter the current password and the new one twice, then press **Change password**.
7. **Sign out.** Open **Account menu** → **Sign Out**.

### 3.4 Staff Guide

A staff member's year: fill in the evaluations they are given, read their result, agree on goals with the manager, then acknowledge or appeal.

**A. Fill in an evaluation**

1. Open **My Evaluations**. The **To do** tab lists what you must fill in: your self-review, colleagues (*Peer*) and your manager (*Subordinate*). The *Cycle* filter narrows the list.
2. Press **Fill Evaluation**.
3. Answer each question:
   - **Rating:** press a number from 1 to 5.
   - **Single choice:** pick one option.
   - **Multiple choice:** tick every option that applies (*Select all that apply*).
   - **Yes / No:** press *Yes* or *No*.
   - **Text:** type the answer.
   - **N/A:** tick it when the question does not apply. The question then does not count towards the score.
4. At the bottom, fill in *Key Strengths & Notable Achievements*, *Areas for Growth & Improvement* and the summary comment.
5. Answers are saved automatically every 10 seconds; **Save Draft** saves at once. The page shows *Saved*, or *Unsaved* while it is waiting. You can leave and come back later.
6. Press **Submit Evaluation**, then **Confirm & Submit**. Every question marked *Required* must be answered. A submitted evaluation cannot be changed, and moves to the **Submitted** tab, where **View Submitted** opens it.

Peer and subordinate evaluations are anonymous. The person you evaluate never sees your name, and their score from that group appears only after at least 3 people have answered.

**B. When an evaluation is sent back**

If your manager or HR presses **Request Revision**, you receive a notification and the evaluation returns to **To do** with their reason shown at the top. Change the answers and submit again.

**C. Read your result**

1. After HR publishes the cycle, you receive a notification. Open **My Results** and press **View Full Report**.
2. The report shows:
   - the final score and grade (A to E), with the score from each group (*Self Assessment*, *Manager Review*, *Peers*, *Subordinates*);
   - the competency chart and the average for each question;
   - the written comments.
3. **Download PDF / Print** saves or prints the report.

A group hidden for having too few answers shows *Hidden: too few answers*.

**D. Goals, then acknowledge or appeal**

1. Your manager meets you and records the discussion and your goals for next year. Until then the page says that your manager will meet you.
2. On the result page, set each goal's *Progress* (0 %, 25 %, 50 %, 75 % or 100 %) whenever it moves forward.
3. Then choose one:
   - **Acknowledge Result**: add an optional comment and press **Confirm Acknowledgment**. The page then shows *Acknowledged on* and the date.
   - **Appeal Result**: explain why the result is wrong (at least 10 characters) and press **Submit Official Appeal**. The page shows *Appeal Under Review* until HR decides, then *Appeal accepted* with the new score, or *Appeal not accepted* with HR's reason. Acknowledge afterwards.

You can appeal only once for each result, and not after acknowledging or after the cycle is closed.

**E. Make your own survey**

Every account can build a form and share it. See [3.10 Surveys by Link](#310-surveys-by-link). In the sample data, `sokun` (a staff member) made the Office Satisfaction Survey.

### 3.5 Manager Guide

A manager does everything in the [Staff Guide](#34-staff-guide) for their own evaluations and result. They also look after their staff in **Team Reports**.

**A. Evaluate your staff**

In **My Evaluations**, the *Manager* items are your reviews of each of your staff. Fill them in as in the Staff Guide, part A. Your staff also review you as *Subordinates*; you never see who wrote what.

**B. Follow your team's progress** (*Team Reports* → *Evaluations*)

1. The table lists every evaluation about your staff: who evaluates, the relationship, the status and the score. Use *Search by name* and the *Cycle* filter.
2. **Open** shows a submitted self-review or manager review. Peer and subordinate evaluations show *by Anonymous* and cannot be opened.
3. To send an evaluation back, press **Request Revision**. Write what should change (required) and press **Return for Revision**. The writer is notified and can submit again. Peer and subordinate evaluations can be sent back only by HR, because they are anonymous.

**C. Approve results** (*Team Reports* → **Results & Approvals**)

After HR presses **Calculate**, each of your staff has a result here. Check the scores and press **Approve** for each. HR cannot publish the cycle until every result is approved.

You can approve only your own staff. Nobody can approve their own result: HR approves managers' results.

**D. Hold the review discussion and set goals**

After the results are published:

1. In **Results & Approvals**, press **Discussion & Goals** beside the employee.
2. Fill in **What was discussed**.
3. Fill in **Goal 1** and its due date; press **Add goal** for more.
4. Press **Save discussion**.

The employee is notified, can update goal progress, and can now acknowledge. You can open the same page later to update the goals.

**E. When your staff appeal**

HR decides appeals; the manager does not. You can read the employee's appeal and HR's decision on the employee's result page.

### 3.6 HR Guide

HR runs each review from start to finish. The order below follows a real year; sections 3.7 to 3.15 explain each step in more detail.

**A. Set up the organization** (*Departments*)

1. Under *Departments*, fill in *Code* and *Name*. To place a department inside another, choose it in *Part of*. Press **Add department**.
2. Under *Positions*, fill in *Code* and *Title*. Press **Add position**.
3. **Edit** changes a department or position. The *Active* / *Inactive* button switches it off without deleting it.

**B. Add and manage people** (*Users*)

1. Press **Add User** and fill in:
   1. *Username* and *Email* (both required), *First Name*, *Last Name* and *Employee Code*.
   2. *User Type*: *Staff* for employees.
   3. *Password*: at least 6 characters.
   4. *Department* and *Position*.
   5. *Manager*: the person who reviews this employee. **This decides who evaluates whom**, so check it carefully.
2. Tick one role: **HR**, **Manager** or **Staff**.
3. Press **Create User**.

Add the managers first: the *Manager* list shows only people who already exist.

Other actions in *Users*:

- Search by name, username, email or employee code.
- **Edit** changes any of the details above, including the role and the manager.
- **Unlock** reopens an account locked by wrong passwords.
- **Delete User**, then **Confirm Delete**, removes an account.
- *Account Active* switches an account off without deleting it.
- *Staff Access* and *Superuser* both give the account every HR page, whatever its role. Leave both off; give HR the *HR* role instead.

**C. Build the forms** (*Forms*)

1. Press **New form**:
   1. Fill in *Form Code* and *Form Title*, choose the *Evaluation Type* and the *Default Rating Scale*, and add a *Description*.
   2. Press **Create form**. The form starts as a draft.
2. Press **Add Section**. Give it a title in English and in Khmer, and a *Section Weight (%)*.
3. Add questions:
   1. Press **Add Question**; once the section has questions, use the **+** beside the section.
   2. Fill in *Question Text (English)* and *Question Text (Khmer)*.
   3. Choose a *Question Type*: *Rating Scale*, *Open Text*, *Yes / No*, *Single Choice* or *Multiple Choice*.
   4. For a rating, set *Question Weight (%)* and the *Competency*; the competency feeds the competency chart in results.
   5. For a choice question, add options with **Add Option**, or use a *Quick Preset*.
   6. Tick *Required Question* and *Include in Scoring* as needed.
4. **Preview** shows the form as people will see it.
5. Press **Publish**. Only published forms can be used in a cycle. An empty form cannot be published, and a published form cannot be changed until it is unpublished.

A review form needs at least one scored rating question. A form, section or question that already has answers cannot be deleted; unpublish it instead.

The *Competencies* and *Rating scales* tabs list the competencies and scales the questions can use.

**D. Create a review cycle** (*Review Cycles*)

1. Press **New Evaluation Cycle**.
2. Fill in *Cycle Code*, *Cycle Name* and *Evaluation Type*, and optionally the *Academic Period*.
3. Set the dates:
   - *Start Date* and *End Date*;
   - *Self-Review Deadline*;
   - *Evaluator Deadline*;
   - *Calibration Deadline* and *Results Release Date* (optional).
4. Under *Evaluation Forms & Weights*, choose a form for each group used (*Self*, *Manager*, *Peer*, *Subordinate*), and its weight in the final score. Leave a group empty to skip it.
5. Tick the *Departments taking part*. With none ticked, every department takes part.
6. Press **Create Cycle**. The cycle starts as a draft. **Forms & departments** changes the choices, then **Save Forms**.

**E. Run the cycle.** Each cycle card shows the next step.

| Order | Button | What it does |
| :--- | :--- | :--- |
| 1 | **Assign** | Gives every person their evaluations, notifies them and opens the cycle. Forms and departments are then fixed. Press it again later to add people who joined since. |
| 2 | **Remind** | Notifies everyone who has not submitted. Each person gets at most one reminder in 12 hours. |
| 3 | **Calculate** | Works out every score and grade. It can be pressed again after more answers arrive. |
| 4 | Approvals | Managers approve their staff (see [3.5](#35-manager-guide)); HR approves managers and anyone without a manager, in *Scores & Appeals*. |
| 5 | **Publish** | Shows the results to employees and notifies them. Refused while any result is not approved. |
| 6 | **Close Cycle** | Ends the cycle. Refused while any appeal is open. |

The *Evaluations submitted* figure (for example *162 / 180*) shows progress. **Review scores** opens *Scores & Appeals* for the cycle.

**F. Adjust scores and decide appeals** (*Scores & Appeals*)

1. Choose the cycle. The table shows each person's score, grade and status, the *Average score*, and the *Open appeals*.
2. **Adjust**: move the slider to the new score, write why it should change (at least 10 characters), and press **Save Adjusted Score**. The old score, the new score and the reason are kept.
3. **Approve**: approves a result, as a manager would.
4. **Decide Appeal**: read *The employee's appeal*, then choose:
   - to accept it, set the new score, write the reason and press **Save Adjusted Score**. The new score is published at once;
   - to reject it, write the reason and press **Reject Appeal**. The score stays the same.

   Either way, the employee is notified.

**G. Reports** (*Reports*)

1. **Answers by form**: pick a form to see:
   - each question's average and answer counts;
   - the comments;
   - every answer sheet (**View** opens one).

   **Export CSV** downloads the answers; **Print** prints or saves them as PDF.
2. **Review progress**: how far each cycle has got, and the evaluations that are late (*Days late*).
3. **Grades & competencies**: how grades are spread, and competency scores by department.

**H. System** (*System*)

1. The top line shows whether the database and the scoring engine are working.
2. **Settings**: change the value, then press **Save** beside it.
   - *Minimum anonymous answers*: default 3.
   - *Wrong passwords before locking*: default 5; the sample data uses 6.
   - *Lock time (minutes)*: default 15.
3. **Activity log**: who did what and when. It records:
   - creating, changing and deleting users;
   - creating, assigning, calculating, publishing, closing and deleting cycles, and sending reminders;
   - sending evaluations back, approving results and rejecting appeals;
   - changing settings.

   Sign-ins are not recorded.

### 3.7 The Review Process at a Glance

```mermaid
flowchart TD
    A["1. Prepare<br/>HR: staff, form, cycle"] --> B["2. Assign<br/>HR: each person gets their evaluations"]
    B --> C["3. Evaluate<br/>Everyone: fill in and submit"]
    C --> D["4. Calculate<br/>HR: scores and grades"]
    D --> E["5. Approve<br/>Manager, or HR"]
    E --> F["6. Publish<br/>HR: employees can see results"]
    F --> G["7. Discuss<br/>Manager: talk and next goals"]
    G --> H{"8. Employee decides"}
    H -->|"Agrees"| I["Acknowledge"]
    H -->|"Disagrees"| J["Appeal, then HR decides"]
    J --> I
    I --> K["9. Close<br/>HR: cycle finished"]
    C -.->|"Answer needs correcting"| R["Request Revision"]
    R -.-> C
```

*Review Cycles* always shows the next step of each cycle.

### 3.8 Step by Step

#### Step 1: Prepare (HR)
1. **Departments** (នាយកដ្ឋាន): add the departments.
2. **Users** (អ្នកប្រើប្រាស់) → **Add User**: give each employee a department **and a manager**. The manager decides who evaluates whom, so check this first.
   Anyone chosen as a manager gets the *Team Reports* menu automatically.
3. **Forms** (ទម្រង់វាយតម្លៃ) → **New form**: add sections and questions, then press **Publish** (ផ្សាយ). A review form needs at least one scored rating question.
4. **Review Cycles** (វដ្តវាយតម្លៃ): create a cycle with its dates. Choose a form and weight for each group, and the departments taking part. With no department ticked, every department takes part.

| Group | Who evaluates | Suggested weight |
| :--- | :--- | :--- |
| Self | The employee | 30 |
| Manager | The direct manager | 70 |
| Peer (optional) | Up to 5 colleagues with the same manager | 20 |
| Subordinate (optional) | The people this person manages | 20 |

Weights do not need to add up to 100. See [How the Score Is Calculated](#39-how-the-score-is-calculated).

#### Step 2: Assign (HR)
Press **Assign** (ចាត់តាំង). The system creates the evaluations, notifies every evaluator and opens the cycle.

- Forms and departments cannot be changed after this.
- If someone joins later, press **Assign** again. Only the missing evaluations are added.

#### Step 3: Evaluate (everyone)
1. Open **My Evaluations** (ការវាយតម្លៃរបស់ខ្ញុំ) → **Fill Evaluation**.
2. Answer the questions. Answers are saved automatically every 10 seconds.
3. Press **Submit Evaluation** (ដាក់ស្នើ). All required questions must be answered.

After submitting, the evaluator cannot change the answers. A manager or HR can send an evaluation back with **Request Revision** (ស្នើកែសម្រួល) and a reason. Only HR can do this for peer and subordinate evaluations, because those are anonymous.

HR presses **Remind** (រំលឹក) to notify people who have not submitted. Each person receives at most one reminder per cycle in 12 hours.

#### Step 4: Calculate (HR)
Press **Calculate** (គណនា). It is possible to calculate before everyone has answered, and to calculate again later. Results that are already adjusted or approved keep their score, so finish any revisions first.

HR can change a score in **Scores & Appeals** (ពិន្ទុ និងការប្តឹងតវ៉ា) → **Adjust** (កែពិន្ទុ), with a reason. The old score, new score and reason are kept. A result that was already approved must then be approved again.

#### Step 5: Approve (manager)
Open **Team Reports** (របាយការណ៍ក្រុម) and press **Approve** (អនុម័ត). HR can approve in *Scores & Appeals* when an employee has no manager or the manager is away. Nobody can approve their own result.

#### Step 6: Publish (HR)
Press **Publish** (ប្រកាស). This works only when every calculated result is approved. Until then, employees cannot see their scores. Employees and their managers are notified, and the cycle stops accepting answers.

#### Step 7: Discuss (manager)
After meeting the employee, open **Discussion & Goals** (ពិភាក្សា និងគោលដៅ) from *Team Reports*. Record the meeting date, what was discussed and the next goals. The employee or the manager can update goal progress later.

#### Step 8: Acknowledge or appeal (employee)
Open **My Results** (លទ្ធផលរបស់ខ្ញុំ) and choose one:

- **Acknowledge Result** (ទទួលស្គាល់លទ្ធផល): accepts the result. An employee who has a manager can do this only after the discussion is recorded.
- **Appeal Result** (ប្តឹងតវ៉ា): asks HR to look again, with a reason of at least 10 characters. This is possible before the discussion, but only once per result and not after acknowledging.

HR answers in *Scores & Appeals* → **Decide Appeal** (សម្រេចការប្តឹង):

| HR's decision | What happens |
| :--- | :--- |
| Accept, with a new score | The corrected score is published at once |
| Reject, with a reason | The score stays the same |

The employee is notified either way and can then acknowledge.

#### Step 9: Close (HR)
Press **Close Cycle** (បិទវដ្ត). Every appeal must be decided first. Closing does not wait for employees who have not acknowledged, and they can no longer appeal afterwards.

### 3.9 How the Score Is Calculated

1. **Each evaluation:** ratings are averaged by question weight, then by section weight.
2. **Each group:** evaluations from the same group are averaged.
3. **Final score:** groups are combined by their weight. A group without a score is left out and the others share its weight.

Example with Self 30 and Manager 70:

```text
Self 4.00, Manager 4.50
(4.00 × 30 + 4.50 × 70) ÷ (30 + 70) = 4.35  →  grade B
```

| Grade | Score | Meaning |
| :--- | :--- | :--- |
| A | 4.50 and above | Outstanding |
| B | 3.50 to below 4.50 | Exceeds expectations |
| C | 2.50 to below 3.50 | Meets expectations |
| D | 1.50 to below 2.50 | Needs improvement |
| E | Below 1.50 | Unsatisfactory |

**Anonymity:** peer and subordinate scores are hidden, and do not count, until 3 people in that group have answered. HR can change this number in **System** (ប្រព័ន្ធ). Only HR can see who wrote a peer or subordinate evaluation.

### 3.10 Surveys by Link

A survey collects answers outside the review process. It has no approval or appeal.

1. Any signed-in user opens **Forms** → **New form**, adds questions and presses **Publish**.
2. Press **Share link** (ចែករំលែក) and send the link.
3. Anyone with the link can answer, with or without an account.
4. The owner reads the answers in *My Evaluations* and *My Results*. HR and teachers can also use **Reports** (របាយការណ៍), which exports to CSV or PDF.

To stop collecting answers, press **Unpublish** (ឈប់ផ្សាយ). The link then refuses new answers, and answers already received are kept. Publishing again reopens the same link. The owner and HR can still preview an unpublished form.

### 3.11 Status Reference

**Review cycle** (`EVALUATION_CYCLES.STATUS`)

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Create
    DRAFT --> OPEN: Assign
    OPEN --> PUBLISHED: Publish
    PUBLISHED --> CLOSED: Close Cycle
    CLOSED --> [*]
```

**Evaluation** (`EVALUATIONS.STATUS`)

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Assigned
    DRAFT --> SUBMITTED: Submit
    SUBMITTED --> RETURNED: Request Revision
    RETURNED --> SUBMITTED: Submit again
```

**Result** (`EVALUATION_RESULTS.STATUS`)

```mermaid
stateDiagram-v2
    [*] --> CALCULATED: Calculate
    CALCULATED --> CALIBRATED: Adjust
    CALCULATED --> APPROVED: Approve
    CALIBRATED --> APPROVED: Approve
    APPROVED --> CALIBRATED: Adjust again
    APPROVED --> PUBLISHED: Publish
    PUBLISHED --> DISPUTED: Appeal
    DISPUTED --> PUBLISHED: HR decides
```

A result stays `DRAFT` while it has no usable score. Acknowledging does not change the status; it fills in `ACKNOWLEDGED_AT`.

### 3.12 What Each Action Runs

| Action | API (`/api/v1`) | Oracle | Main tables |
| :--- | :--- | :--- | :--- |
| Assign | `POST /cycles/<id>/generate-assignments/` | `generate_assignments` | `EVALUATION_ASSIGNMENTS` |
| Remind | `POST /cycles/<id>/remind/` | | `NOTIFICATIONS` |
| Save draft | `PUT /evaluations/<id>/answers/` | | `EVALUATION_ANSWERS` |
| Submit | `POST /evaluations/<id>/submit/` | `submit_evaluation` | `EVALUATIONS`, `EVALUATION_SECTION_SCORES` |
| Request Revision | `POST /evaluations/<id>/request-revision/` | | `EVALUATIONS`, `EVALUATION_COMMENTS` |
| Calculate | `POST /cycles/<id>/calculate-results/` | `calculate_results` | `EVALUATION_RESULTS`, `COMPETENCY_RESULTS` |
| Adjust, or accept an appeal | `POST /calibration/adjust/` | `apply_calibration` | `CALIBRATION_ADJUSTMENTS`, `APPEALS` |
| Approve | `POST /results/<id>/approve/` | | `RESULT_APPROVALS` |
| Publish | `POST /cycles/<id>/publish-results/` | `publish_results` | `EVALUATION_RESULTS`, `NOTIFICATIONS` |
| Record discussion | `PUT /results/<id>/discussion/` | | `ONE_ON_ONE_MEETINGS`, `GOALS` |
| Acknowledge | `POST /results/<id>/acknowledge/` | | `EVALUATION_RESULTS` |
| Appeal | `POST /results/<id>/appeal/` | | `APPEALS` |
| Reject an appeal | `POST /results/<id>/appeal/reject/` | | `APPEALS` |
| Close Cycle | `POST /cycles/<id>/close/` | | `EVALUATION_CYCLES` |

The Oracle procedures are in the package `SORNTOLA.PKG_EVALUATION`.

### 3.13 When an Action Is Refused

| Message or problem | What to do |
| :--- | :--- |
| "Choose the evaluation forms for this cycle first" | Open **Forms & departments** on the cycle and choose a form |
| "No assignments could be created" | Give employees a department and a manager in *Users* |
| "required question(s) are not answered" | Answer the questions marked *Required*. Earlier answers are still saved |
| "result(s) are not approved yet" | The managers named in the message approve in *Team Reports*, or HR approves in *Scores & Appeals* |
| "Your manager must first record the discussion" | The manager completes step 7 |
| "appeal(s) are still open" | HR decides them in *Scores & Appeals* |
| "Not enough answers yet" beside a result | Wait for more answers, then calculate again |
| A manager has no *Team Reports* menu | Choose them as the manager of at least one employee in *Users*; they then reload the page |
| An employee cannot see their result | It is not published yet. Complete steps 5 and 6 |
| "Administrators only" | The page is for HR. Sign in with an HR account, or ask HR to change the role in *Users* |
| "You cannot answer your own survey" / "You have already answered this survey" | A signed-in person answers a survey once, and never their own |
| "This cycle already has evaluations, so it cannot be deleted" | Close the cycle instead |
| A form, section or question cannot be deleted | It already has answers. Unpublish the form instead |

### 3.14 Test Results

Last run: 23 December 2026, on Linux with Oracle Database Free in Docker and Chrome.

| Test | Command | Result |
| :--- | :--- | :--- |
| API tests | `venv/bin/python -m pytest apps -q` | 53 of 53 passed |
| Whole system with sample data | `npx playwright test full-system --headed` | 10 of 10 steps passed |
| The three roles | `npx playwright test three-roles --headed` | 7 of 7 steps passed |

The two browser tests type everything in on screen, signed in as the person who would do it. If a run stops part-way, running it again skips the steps already done, so a step that was fixed does not have to start again from an empty database. Every step passed in full at least once.

`full-system` (1 HR, 5 managers, 25 staff; the data in [3.2](#32-sample-data-and-demo-accounts)):

| Step | What was checked |
| :--- | :--- |
| 1 | HR adds 6 departments, 3 positions and 30 people with exactly one role each, and changes a setting |
| 2 | All 30 people complete their profile; 10 upload a photo |
| 3 | HR builds two forms with every question type; a staff member builds and publishes a survey |
| 4 | 14 staff and 2 named guests answer the survey from its link |
| 5 | All 180 annual evaluations are filled in on screen; a manager sends one back and it is submitted again |
| 6 | HR calculates and adjusts two scores; each manager approves their staff; HR approves the managers and publishes |
| 7 | 25 discussions with 50 goals; goal progress; 23 acknowledgements; one appeal accepted and one rejected; the cycle closed |
| 8 | An open mid-year cycle with finished, draft, unstarted and late self-reviews, and reminders |
| 9 | A probation cycle left as a draft |
| 10 | HR reads the reports and the activity log; the System page reports a healthy database |

`three-roles` checks what each role can and cannot do:

- the HR, Manager and Staff menus;
- *Administrators only* on HR pages;
- HTTP 403 when a manager or staff member calls an HR API;
- a staff member cannot give themselves the HR role;
- a manager cannot approve, or open the result of, someone outside their team.

Older browser tests (`review-cycle.spec.ts`, `flow.spec.ts`) were not run on 23 December. `flow.spec.ts` signs in as `dara.sok` / `password123`, an account that no longer exists.

Not tested: Windows and macOS. How to run the tests is in [README.md](../README.md#tests).

### 3.15 Sign-in and Session Refresh
```mermaid
sequenceDiagram
    participant U as User Browser
    participant BFF as Next.js BFF (/api/auth & /api/proxy)
    participant API as Django DRF (/api/v1)

    U->>BFF: POST /api/auth/login (username, password)
    BFF->>API: POST /api/v1/auth/login/ (rate-limited 5/m)
    API-->>BFF: 200 OK {access, refresh, user}
    BFF-->>U: Set-Cookie: access_token, refresh_token (httpOnly)
    U->>BFF: GET /api/proxy/v1/evaluations/my/
    BFF->>API: GET /api/v1/evaluations/my/ (Bearer access_token)
    alt Access Token Expired (401)
        API-->>BFF: 401 Unauthorized
        BFF->>API: POST /api/v1/auth/refresh/ {refresh}
        API-->>BFF: 200 OK {access}
        BFF->>API: Retry GET /api/v1/evaluations/my/ (new Bearer token)
        BFF-->>U: 200 OK + Updated access_token Cookie
    end
```

The sign-in lasts 60 minutes and renews itself for up to 7 days. By default, five wrong passwords lock the account for 15 minutes; both numbers are settings in *System*. HR can press **Unlock** in *Users*.

---

## 4. Database Schema (50 Oracle Domain Tables & 5 Views)

> Schema Owner: `SORNTOLA` (Oracle 23ai Free). Django internal tables (`DJANGO_*`, `AUTH_*`) are excluded from the domain count below.

### 4.1 Core Entity Relationships Diagram

```mermaid
erDiagram
    USERS ||--o{ USER_ORG_MEMBERSHIPS : belongs_to
    ORG_UNITS ||--o{ USER_ORG_MEMBERSHIPS : contains
    POSITIONS ||--o{ USER_ORG_MEMBERSHIPS : holds
    USERS ||--o{ USER_ROLES : assigned
    ROLES ||--o{ USER_ROLES : granted_via
    ROLES ||--o{ ROLE_PERMISSIONS : has
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : maps_to
    USERS ||--o| USER_AVATARS : has_avatar

    EVALUATION_TYPES ||--o{ EVALUATION_CYCLES : categorizes
    ACADEMIC_PERIODS ||--o{ EVALUATION_CYCLES : schedules
    EVALUATION_CYCLES ||--o{ CYCLE_SCOPES : targets
    EVALUATION_CYCLES ||--o{ CYCLE_FORMS : uses
    EVALUATION_FORMS ||--o{ CYCLE_FORMS : linked_to
    EVALUATION_FORMS ||--o{ FORM_SECTIONS : contains
    FORM_SECTIONS ||--o{ FORM_QUESTIONS : contains
    COMPETENCIES ||--o{ FORM_QUESTIONS : measures
    RATING_SCALES ||--o{ FORM_QUESTIONS : scores_with
    RATING_SCALES ||--o{ RATING_SCALE_LEVELS : defines
    FORM_QUESTIONS ||--o{ QUESTION_OPTIONS : offers

    EVALUATION_CYCLES ||--o{ EVALUATION_ASSIGNMENTS : generates
    EVALUATION_FORMS ||--o{ EVALUATION_ASSIGNMENTS : uses_form
    USERS ||--o{ EVALUATION_ASSIGNMENTS : evaluates_or_evaluated
    EVALUATION_ASSIGNMENTS ||--o| EVALUATIONS : produces
    EVALUATIONS ||--o{ EVALUATION_ANSWERS : records
    EVALUATIONS ||--o{ EVALUATION_SECTION_SCORES : summarizes
    EVALUATIONS ||--o{ EVALUATION_COMMENTS : discusses

    EVALUATION_CYCLES ||--o{ EVALUATION_RESULTS : aggregates
    USERS ||--o{ EVALUATION_RESULTS : receives
    EVALUATION_RESULTS ||--o{ COMPETENCY_RESULTS : breaks_down
    EVALUATION_RESULTS ||--o{ CALIBRATION_ADJUSTMENTS : adjusted_by
    CALIBRATION_SESSIONS ||--o{ CALIBRATION_ADJUSTMENTS : tracks
    EVALUATION_RESULTS ||--o{ RESULT_APPROVALS : approved_via
    WORKFLOW_STEPS ||--o{ RESULT_APPROVALS : step
    EVALUATION_RESULTS ||--o{ APPEALS : contested_by
```

---

### 4.2 Users, RBAC & Organization Tables (8 Tables)

#### `USERS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `PASSWORD` | `VARCHAR2(1020)` | `NOT NULL` |
| `LAST_LOGIN` | `TIMESTAMP(6)` | |
| `IS_SUPERUSER` | `NUMBER(1)` | `NOT NULL` |
| `USERNAME` | `VARCHAR2(600)` | `NOT NULL` |
| `FIRST_NAME` | `VARCHAR2(600)` | |
| `LAST_NAME` | `VARCHAR2(600)` | |
| `EMAIL` | `VARCHAR2(1020)` | `NOT NULL` |
| `IS_STAFF` | `NUMBER(1)` | `NOT NULL` |
| `IS_ACTIVE` | `NUMBER(1)` | `NOT NULL` |
| `DATE_JOINED` | `TIMESTAMP(6)` | `NOT NULL` |
| `EMPLOYEE_CODE` | `VARCHAR2(200)` | |
| `FIRST_NAME_KM` | `VARCHAR2(600)` | |
| `LAST_NAME_KM` | `VARCHAR2(600)` | |
| `GENDER` | `VARCHAR2(40)` | |
| `DATE_OF_BIRTH` | `DATE` | |
| `PHONE` | `VARCHAR2(120)` | |
| `USER_TYPE` | `VARCHAR2(80)` | `NOT NULL` |
| `HIRE_DATE` | `DATE` | |
| `STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `LANGUAGE` | `VARCHAR2(20)` | `NOT NULL` |
| `TIMEZONE` | `VARCHAR2(200)` | `NOT NULL` |
| `FAILED_LOGIN_COUNT` | `NUMBER(5)` | `NOT NULL` |
| `LOCKED_UNTIL` | `TIMESTAMP(6)` | |
| `EMAIL_VERIFIED_AT` | `TIMESTAMP(6)` | |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |
| `UPDATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |
| `DELETED_AT` | `TIMESTAMP(6)` | |

#### `USER_AVATARS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `USER_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `IMAGE_DATA` | `BLOB` | `NOT NULL` |
| `THUMB_DATA` | `BLOB` | |
| `MIME_TYPE` | `VARCHAR2(120)` | `NOT NULL` |
| `FILE_SIZE` | `NUMBER(10)` | `NOT NULL` |
| `UPDATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `ROLES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CODE` | `VARCHAR2(200)` | `NOT NULL` |
| `NAME` | `VARCHAR2(400)` | `NOT NULL` |
| `DESCRIPTION` | `VARCHAR2(2000)` | |
| `IS_SYSTEM` | `NUMBER(1)` | `NOT NULL` |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

The table holds exactly three rows: `HR`, `MANAGER` and `STAFF`. [`sql/three_roles.sql`](../Evaluation_backend/sql/three_roles.sql) moves an older database to them; a new database starts with them:

| Old roles | Became |
| :--- | :--- |
| `SUPER_ADMIN`, `HR_ADMIN` | `HR` |
| `MANAGER` | `MANAGER` |
| `EVALUATOR`, `EVALUATEE`, `VIEWER` | `STAFF` |

#### `PERMISSIONS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CODE` | `VARCHAR2(400)` | `NOT NULL` |
| `MODULE` | `VARCHAR2(200)` | `NOT NULL` |
| `DESCRIPTION` | `VARCHAR2(2000)` | |

#### `ROLE_PERMISSIONS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `ROLE_ID` | `NUMBER(19)` | `FK -> ROLES.ID, NOT NULL` |
| `PERMISSION_ID` | `NUMBER(19)` | `FK -> PERMISSIONS.ID, NOT NULL` |

#### `USER_ROLES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `USER_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `ROLE_ID` | `NUMBER(19)` | `FK -> ROLES.ID, NOT NULL` |
| `ORG_UNIT_ID` | `NUMBER(19)` | `FK -> ORG_UNITS.ID` |
| `GRANTED_BY` | `NUMBER(19)` | `FK -> USERS.ID` |
| `GRANTED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `ORG_UNITS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `PARENT_ID` | `NUMBER(19)` | `FK -> ORG_UNITS.ID` |
| `CODE` | `VARCHAR2(200)` | `NOT NULL` |
| `NAME` | `VARCHAR2(800)` | `NOT NULL` |
| `NAME_KM` | `VARCHAR2(800)` | |
| `UNIT_TYPE` | `VARCHAR2(120)` | `NOT NULL` |
| `HEAD_USER_ID` | `NUMBER(19)` | `FK -> USERS.ID` |
| `IS_ACTIVE` | `NUMBER(1)` | `NOT NULL` |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |
| `UPDATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `POSITIONS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CODE` | `VARCHAR2(200)` | `NOT NULL` |
| `TITLE` | `VARCHAR2(800)` | `NOT NULL` |
| `TITLE_KM` | `VARCHAR2(800)` | |
| `JOB_LEVEL` | `NUMBER(3)` | |
| `IS_ACTIVE` | `NUMBER(1)` | `NOT NULL` |

#### `USER_ORG_MEMBERSHIPS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `USER_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `ORG_UNIT_ID` | `NUMBER(19)` | `FK -> ORG_UNITS.ID, NOT NULL` |
| `POSITION_ID` | `NUMBER(19)` | `FK -> POSITIONS.ID` |
| `MANAGER_ID` | `NUMBER(19)` | `FK -> USERS.ID` |
| `IS_PRIMARY` | `NUMBER(1)` | `NOT NULL` |
| `START_DATE` | `DATE` | `NOT NULL` |
| `END_DATE` | `DATE` | |

---

### 4.3 Academic & Course Context Tables (4 Tables)

#### `ACADEMIC_PERIODS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CODE` | `VARCHAR2(120)` | `NOT NULL` |
| `NAME` | `VARCHAR2(600)` | `NOT NULL` |
| `PERIOD_TYPE` | `VARCHAR2(80)` | `NOT NULL` |
| `START_DATE` | `DATE` | `NOT NULL` |
| `END_DATE` | `DATE` | `NOT NULL` |
| `IS_CURRENT` | `NUMBER(1)` | `NOT NULL` |

#### `COURSES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CODE` | `VARCHAR2(200)` | `NOT NULL` |
| `NAME` | `VARCHAR2(800)` | `NOT NULL` |
| `ORG_UNIT_ID` | `NUMBER(19)` | `FK -> ORG_UNITS.ID` |
| `CREDITS` | `NUMBER(4,1)` | |

#### `COURSE_OFFERINGS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `COURSE_ID` | `NUMBER(19)` | `FK -> COURSES.ID, NOT NULL` |
| `TEACHER_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `PERIOD_ID` | `NUMBER(19)` | `FK -> ACADEMIC_PERIODS.ID, NOT NULL` |
| `SECTION_NAME` | `VARCHAR2(200)` | |

#### `COURSE_ENROLLMENTS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `OFFERING_ID` | `NUMBER(19)` | `FK -> COURSE_OFFERINGS.ID, NOT NULL` |
| `STUDENT_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |

---

### 4.4 Forms, Competencies & Rating Scales Tables (7 Tables)

#### `COMPETENCIES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CODE` | `VARCHAR2(200)` | `NOT NULL` |
| `NAME` | `VARCHAR2(800)` | `NOT NULL` |
| `NAME_KM` | `VARCHAR2(800)` | |
| `CATEGORY` | `VARCHAR2(400)` | |
| `DESCRIPTION` | `CLOB` | |
| `IS_ACTIVE` | `NUMBER(1)` | `NOT NULL` |

#### `RATING_SCALES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CODE` | `VARCHAR2(200)` | `NOT NULL` |
| `NAME` | `VARCHAR2(600)` | `NOT NULL` |
| `MIN_VALUE` | `NUMBER(6,2)` | `NOT NULL` |
| `MAX_VALUE` | `NUMBER(6,2)` | `NOT NULL` |
| `STEP` | `NUMBER(6,2)` | `NOT NULL` |

#### `RATING_SCALE_LEVELS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `SCALE_ID` | `NUMBER(19)` | `FK -> RATING_SCALES.ID, NOT NULL` |
| `LEVEL_VALUE` | `NUMBER(6,2)` | `NOT NULL` |
| `LABEL` | `VARCHAR2(600)` | `NOT NULL` |
| `LABEL_KM` | `VARCHAR2(600)` | |
| `DESCRIPTION` | `VARCHAR2(2000)` | |
| `SORT_ORDER` | `NUMBER(5)` | `NOT NULL` |

#### `EVALUATION_FORMS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CODE` | `VARCHAR2(200)` | `NOT NULL` |
| `VERSION` | `NUMBER(5)` | `NOT NULL` |
| `NAME` | `VARCHAR2(800)` | `NOT NULL` |
| `DESCRIPTION` | `CLOB` | |
| `EVALUATION_TYPE_ID` | `NUMBER(19)` | `FK -> EVALUATION_TYPES.ID, NOT NULL` |
| `DEFAULT_SCALE_ID` | `NUMBER(19)` | `FK -> RATING_SCALES.ID` |
| `TOTAL_WEIGHT` | `NUMBER(6,2)` | `NOT NULL` |
| `STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `CREATED_BY` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `PUBLISHED_AT` | `TIMESTAMP(6)` | |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |
| `UPDATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `FORM_SECTIONS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `FORM_ID` | `NUMBER(19)` | `FK -> EVALUATION_FORMS.ID, NOT NULL` |
| `TITLE` | `VARCHAR2(800)` | `NOT NULL` |
| `TITLE_KM` | `VARCHAR2(800)` | |
| `DESCRIPTION` | `CLOB` | |
| `WEIGHT` | `NUMBER(6,2)` | `NOT NULL` |
| `SORT_ORDER` | `NUMBER(5)` | `NOT NULL` |

#### `FORM_QUESTIONS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `SECTION_ID` | `NUMBER(19)` | `FK -> FORM_SECTIONS.ID, NOT NULL` |
| `COMPETENCY_ID` | `NUMBER(19)` | `FK -> COMPETENCIES.ID` |
| `QUESTION_TEXT` | `CLOB` | `NOT NULL` |
| `QUESTION_TEXT_KM` | `CLOB` | |
| `HELP_TEXT` | `VARCHAR2(2000)` | |
| `QUESTION_TYPE` | `VARCHAR2(80)` | `NOT NULL` |
| `SCALE_ID` | `NUMBER(19)` | `FK -> RATING_SCALES.ID` |
| `WEIGHT` | `NUMBER(6,2)` | `NOT NULL` |
| `IS_REQUIRED` | `NUMBER(1)` | `NOT NULL` |
| `IS_SCORED` | `NUMBER(1)` | `NOT NULL` |
| `REQUIRES_COMMENT_BELOW` | `NUMBER(5,2)` | |
| `VISIBLE_TO` | `VARCHAR2(80)` | `NOT NULL` |
| `SORT_ORDER` | `NUMBER(5)` | `NOT NULL` |

#### `QUESTION_OPTIONS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `QUESTION_ID` | `NUMBER(19)` | `FK -> FORM_QUESTIONS.ID, NOT NULL` |
| `LABEL` | `VARCHAR2(1200)` | `NOT NULL` |
| `LABEL_KM` | `VARCHAR2(1200)` | |
| `SCORE_VALUE` | `NUMBER(6,2)` | |
| `SORT_ORDER` | `NUMBER(5)` | `NOT NULL` |

---

### 4.5 Evaluation Cycles, Scopes & Assignments Tables (6 Tables)

#### `EVALUATION_TYPES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CODE` | `VARCHAR2(200)` | `NOT NULL` |
| `NAME` | `VARCHAR2(600)` | `NOT NULL` |
| `DESCRIPTION` | `VARCHAR2(2000)` | |
| `IS_ANONYMOUS_DEFAULT` | `NUMBER(1)` | `NOT NULL` |

#### `EVALUATION_CYCLES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CODE` | `VARCHAR2(200)` | `NOT NULL` |
| `NAME` | `VARCHAR2(800)` | `NOT NULL` |
| `DESCRIPTION` | `CLOB` | |
| `EVALUATION_TYPE_ID` | `NUMBER(19)` | `FK -> EVALUATION_TYPES.ID, NOT NULL` |
| `PERIOD_ID` | `NUMBER(19)` | `FK -> ACADEMIC_PERIODS.ID` |
| `START_DATE` | `DATE` | `NOT NULL` |
| `END_DATE` | `DATE` | `NOT NULL` |
| `SELF_REVIEW_DEADLINE` | `DATE` | |
| `EVALUATOR_DEADLINE` | `DATE` | |
| `CALIBRATION_DEADLINE` | `DATE` | |
| `RESULT_RELEASE_DATE` | `DATE` | |
| `STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `IS_ANONYMOUS` | `NUMBER(1)` | `NOT NULL` |
| `CREATED_BY` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |
| `UPDATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `CYCLE_SCOPES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID, NOT NULL` |
| `ORG_UNIT_ID` | `NUMBER(19)` | `FK -> ORG_UNITS.ID` |
| `POSITION_ID` | `NUMBER(19)` | `FK -> POSITIONS.ID` |
| `INCLUDE_SUB_UNITS` | `NUMBER(1)` | `NOT NULL` |

#### `CYCLE_FORMS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID, NOT NULL` |
| `FORM_ID` | `NUMBER(19)` | `FK -> EVALUATION_FORMS.ID, NOT NULL` |
| `RELATIONSHIP_TYPE` | `VARCHAR2(80)` | `NOT NULL` |
| `WEIGHT_IN_FINAL` | `NUMBER(6,2)` | `NOT NULL` |

#### `PEER_NOMINATIONS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID, NOT NULL` |
| `EVALUATEE_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `NOMINEE_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `REVIEWED_BY` | `NUMBER(19)` | `FK -> USERS.ID` |
| `REVIEWED_AT` | `TIMESTAMP(6)` | |

#### `EVALUATION_ASSIGNMENTS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID, NOT NULL` |
| `EVALUATEE_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `EVALUATOR_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `RELATIONSHIP_TYPE` | `VARCHAR2(80)` | `NOT NULL` |
| `FORM_ID` | `NUMBER(19)` | `FK -> EVALUATION_FORMS.ID, NOT NULL` |
| `COURSE_OFFERING_ID` | `NUMBER(19)` | `FK -> COURSE_OFFERINGS.ID` |
| `STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `ASSIGNED_BY` | `NUMBER(19)` | `FK -> USERS.ID` |
| `ASSIGNMENT_SOURCE` | `VARCHAR2(80)` | `NOT NULL` |
| `DUE_DATE` | `DATE` | |
| `DECLINE_REASON` | `VARCHAR2(2000)` | |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |
| `UPDATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

---

### 4.6 Evaluations, Answers, Comments & Section Scores Tables (4 Tables)

#### `EVALUATIONS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `ASSIGNMENT_ID` | `NUMBER(19)` | `FK -> EVALUATION_ASSIGNMENTS.ID, NOT NULL` |
| `STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `OVERALL_SCORE` | `NUMBER(7,3)` | |
| `OVERALL_COMMENT` | `CLOB` | |
| `STRENGTHS` | `CLOB` | |
| `IMPROVEMENTS` | `CLOB` | |
| `STARTED_AT` | `TIMESTAMP(6)` | |
| `SUBMITTED_AT` | `TIMESTAMP(6)` | |
| `LOCKED_AT` | `TIMESTAMP(6)` | |
| `IP_ADDRESS` | `VARCHAR2(180)` | |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |
| `UPDATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `EVALUATION_ANSWERS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `EVALUATION_ID` | `NUMBER(19)` | `FK -> EVALUATIONS.ID, NOT NULL` |
| `QUESTION_ID` | `NUMBER(19)` | `FK -> FORM_QUESTIONS.ID, NOT NULL` |
| `RATING_VALUE` | `NUMBER(6,2)` | |
| `OPTION_ID` | `NUMBER(19)` | `FK -> QUESTION_OPTIONS.ID` |
| `TEXT_VALUE` | `CLOB` | |
| `NUMBER_VALUE` | `NUMBER(15,4)` | |
| `BOOL_VALUE` | `NUMBER(1)` | |
| `DATE_VALUE` | `DATE` | |
| `COMMENT_TEXT` | `CLOB` | |
| `IS_NOT_APPLICABLE` | `NUMBER(1)` | `NOT NULL` |
| `ANSWERED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `EVALUATION_SECTION_SCORES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `EVALUATION_ID` | `NUMBER(19)` | `FK -> EVALUATIONS.ID, NOT NULL` |
| `SECTION_ID` | `NUMBER(19)` | `FK -> FORM_SECTIONS.ID, NOT NULL` |
| `RAW_SCORE` | `NUMBER(7,3)` | `NOT NULL` |
| `WEIGHTED_SCORE` | `NUMBER(7,3)` | `NOT NULL` |

#### `EVALUATION_COMMENTS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `EVALUATION_ID` | `NUMBER(19)` | `FK -> EVALUATIONS.ID, NOT NULL` |
| `AUTHOR_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `PARENT_ID` | `NUMBER(19)` | `FK -> EVALUATION_COMMENTS.ID` |
| `BODY` | `CLOB` | `NOT NULL` |
| `VISIBILITY` | `VARCHAR2(80)` | `NOT NULL` |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

---

### 4.7 Results, Calibration, Approvals & Appeals Tables (8 Tables)

#### `RATING_BANDS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID` |
| `GRADE_CODE` | `VARCHAR2(40)` | `NOT NULL` |
| `LABEL` | `VARCHAR2(400)` | `NOT NULL` |
| `MIN_SCORE` | `NUMBER(6,2)` | `NOT NULL` |
| `MAX_SCORE` | `NUMBER(6,2)` | `NOT NULL` |
| `COLOR_HEX` | `VARCHAR2(28)` | |

#### `EVALUATION_RESULTS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID, NOT NULL` |
| `EVALUATEE_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `SELF_SCORE` | `NUMBER(7,3)` | |
| `MANAGER_SCORE` | `NUMBER(7,3)` | |
| `PEER_SCORE` | `NUMBER(7,3)` | |
| `SUBORDINATE_SCORE` | `NUMBER(7,3)` | |
| `STUDENT_SCORE` | `NUMBER(7,3)` | |
| `CALCULATED_SCORE` | `NUMBER(7,3)` | |
| `CALIBRATED_SCORE` | `NUMBER(7,3)` | |
| `FINAL_SCORE` | `NUMBER(7,3)` | |
| `FINAL_GRADE` | `VARCHAR2(40)` | |
| `RANK_IN_UNIT` | `NUMBER(7)` | |
| `RESPONSE_COUNT` | `NUMBER(7)` | `NOT NULL` |
| `STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `SUMMARY_COMMENT` | `CLOB` | |
| `PUBLISHED_AT` | `TIMESTAMP(6)` | |
| `ACKNOWLEDGED_AT` | `TIMESTAMP(6)` | |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |
| `UPDATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `COMPETENCY_RESULTS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `RESULT_ID` | `NUMBER(19)` | `FK -> EVALUATION_RESULTS.ID, NOT NULL` |
| `COMPETENCY_ID` | `NUMBER(19)` | `FK -> COMPETENCIES.ID, NOT NULL` |
| `RELATIONSHIP_TYPE` | `VARCHAR2(80)` | `NOT NULL` |
| `AVG_SCORE` | `NUMBER(6,3)` | `NOT NULL` |
| `RESPONSE_COUNT` | `NUMBER(7)` | `NOT NULL` |

#### `CALIBRATION_SESSIONS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID, NOT NULL` |
| `ORG_UNIT_ID` | `NUMBER(19)` | `FK -> ORG_UNITS.ID` |
| `NAME` | `VARCHAR2(800)` | `NOT NULL` |
| `FACILITATOR_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `SCHEDULED_AT` | `TIMESTAMP(6)` | |
| `STATUS` | `VARCHAR2(80)` | `NOT NULL` |

#### `CALIBRATION_ADJUSTMENTS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `SESSION_ID` | `NUMBER(19)` | `FK -> CALIBRATION_SESSIONS.ID, NOT NULL` |
| `RESULT_ID` | `NUMBER(19)` | `FK -> EVALUATION_RESULTS.ID, NOT NULL` |
| `OLD_SCORE` | `NUMBER(7,3)` | `NOT NULL` |
| `NEW_SCORE` | `NUMBER(7,3)` | `NOT NULL` |
| `REASON` | `VARCHAR2(4000)` | `NOT NULL` |
| `ADJUSTED_BY` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `ADJUSTED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `WORKFLOW_STEPS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID, NOT NULL` |
| `STEP_ORDER` | `NUMBER(3)` | `NOT NULL` |
| `STEP_NAME` | `VARCHAR2(400)` | `NOT NULL` |
| `APPROVER_TYPE` | `VARCHAR2(80)` | `NOT NULL` |
| `APPROVER_ROLE_ID` | `NUMBER(19)` | `FK -> ROLES.ID` |
| `APPROVER_USER_ID` | `NUMBER(19)` | `FK -> USERS.ID` |

#### `RESULT_APPROVALS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `RESULT_ID` | `NUMBER(19)` | `FK -> EVALUATION_RESULTS.ID, NOT NULL` |
| `STEP_ID` | `NUMBER(19)` | `FK -> WORKFLOW_STEPS.ID, NOT NULL` |
| `APPROVER_ID` | `NUMBER(19)` | `FK -> USERS.ID` |
| `DECISION` | `VARCHAR2(80)` | `NOT NULL` |
| `COMMENT_TEXT` | `VARCHAR2(4000)` | |
| `DECIDED_AT` | `TIMESTAMP(6)` | |

#### `APPEALS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `RESULT_ID` | `NUMBER(19)` | `FK -> EVALUATION_RESULTS.ID, NOT NULL` |
| `FILED_BY` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `REASON` | `CLOB` | `NOT NULL` |
| `STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `RESOLUTION` | `CLOB` | |
| `RESOLVED_BY` | `NUMBER(19)` | `FK -> USERS.ID` |
| `FILED_AT` | `TIMESTAMP(6)` | `NOT NULL` |
| `RESOLVED_AT` | `TIMESTAMP(6)` | |

---

### 4.8 Goals, Development Plans & 1-on-1 Meetings Tables (4 Tables)

#### `GOALS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `USER_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID` |
| `PARENT_GOAL_ID` | `NUMBER(19)` | `FK -> GOALS.ID` |
| `TITLE` | `VARCHAR2(1200)` | `NOT NULL` |
| `DESCRIPTION` | `CLOB` | |
| `GOAL_TYPE` | `VARCHAR2(80)` | `NOT NULL` |
| `TARGET_VALUE` | `NUMBER(15,4)` | |
| `CURRENT_VALUE` | `NUMBER(15,4)` | |
| `UNIT_LABEL` | `VARCHAR2(120)` | |
| `WEIGHT` | `NUMBER(6,2)` | `NOT NULL` |
| `START_DATE` | `DATE` | |
| `DUE_DATE` | `DATE` | |
| `PROGRESS_PCT` | `NUMBER(5,2)` | `NOT NULL` |
| `STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `APPROVED_BY` | `NUMBER(19)` | `FK -> USERS.ID` |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |
| `UPDATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `GOAL_UPDATES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `GOAL_ID` | `NUMBER(19)` | `FK -> GOALS.ID, NOT NULL` |
| `UPDATED_BY` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `PROGRESS_PCT` | `NUMBER(5,2)` | `NOT NULL` |
| `CURRENT_VALUE` | `NUMBER(15,4)` | |
| `NOTE` | `CLOB` | |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `DEVELOPMENT_PLANS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `USER_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `RESULT_ID` | `NUMBER(19)` | `FK -> EVALUATION_RESULTS.ID` |
| `COMPETENCY_ID` | `NUMBER(19)` | `FK -> COMPETENCIES.ID` |
| `ACTION` | `VARCHAR2(2000)` | `NOT NULL` |
| `SUPPORT_NEEDED` | `VARCHAR2(2000)` | |
| `TARGET_DATE` | `DATE` | |
| `STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `ONE_ON_ONE_MEETINGS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID` |
| `MANAGER_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `EMPLOYEE_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `MEETING_AT` | `TIMESTAMP(6)` | `NOT NULL` |
| `AGENDA` | `CLOB` | |
| `NOTES` | `CLOB` | |
| `ACTION_ITEMS` | `CLOB` | |

---

### 4.9 Notifications, Reports, Attachments, Audit & Settings Tables (8 Tables)

#### `NOTIFICATIONS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `USER_ID` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `TEMPLATE_CODE` | `VARCHAR2(320)` | |
| `CHANNEL` | `VARCHAR2(40)` | `NOT NULL` |
| `TITLE` | `VARCHAR2(1200)` | `NOT NULL` |
| `MESSAGE` | `CLOB` | `NOT NULL` |
| `LINK_URL` | `VARCHAR2(2000)` | |
| `ENTITY_TYPE` | `VARCHAR2(120)` | |
| `ENTITY_ID` | `NUMBER(19)` | |
| `STATUS` | `VARCHAR2(40)` | `NOT NULL` |
| `SCHEDULED_AT` | `TIMESTAMP(6)` | |
| `SENT_AT` | `TIMESTAMP(6)` | |
| `READ_AT` | `TIMESTAMP(6)` | |
| `ERROR_MESSAGE` | `VARCHAR2(2000)` | |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `NOTIFICATION_TEMPLATES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CODE` | `VARCHAR2(320)` | `NOT NULL` |
| `CHANNEL` | `VARCHAR2(40)` | `NOT NULL` |
| `SUBJECT` | `VARCHAR2(1200)` | |
| `BODY` | `CLOB` | `NOT NULL` |
| `LANGUAGE` | `VARCHAR2(20)` | `NOT NULL` |
| `IS_ACTIVE` | `NUMBER(1)` | `NOT NULL` |

#### `REMINDER_RULES`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID, NOT NULL` |
| `TEMPLATE_CODE` | `VARCHAR2(320)` | `NOT NULL` |
| `DAYS_BEFORE_DUE` | `NUMBER(4)` | `NOT NULL` |
| `TARGET_STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `IS_ACTIVE` | `NUMBER(1)` | `NOT NULL` |

#### `REPORT_SNAPSHOTS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `CYCLE_ID` | `NUMBER(19)` | `FK -> EVALUATION_CYCLES.ID, NOT NULL` |
| `EVALUATEE_ID` | `NUMBER(19)` | `FK -> USERS.ID` |
| `REPORT_TYPE` | `VARCHAR2(120)` | `NOT NULL` |
| `PAYLOAD` | `CLOB` | `NOT NULL` |
| `GENERATED_BY` | `NUMBER(19)` | `FK -> USERS.ID` |
| `GENERATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `ATTACHMENTS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `ENTITY_TYPE` | `VARCHAR2(120)` | `NOT NULL` |
| `ENTITY_ID` | `NUMBER(19)` | `NOT NULL` |
| `FILE_NAME` | `VARCHAR2(1200)` | `NOT NULL` |
| `FILE_DATA` | `BLOB` | |
| `THUMBNAIL_DATA` | `BLOB` | |
| `FILE_PATH` | `VARCHAR2(2400)` | |
| `MIME_TYPE` | `VARCHAR2(400)` | |
| `FILE_SIZE` | `NUMBER(19)` | |
| `IS_IMAGE` | `NUMBER(1)` | `NOT NULL` |
| `WIDTH` | `NUMBER(6)` | |
| `HEIGHT` | `NUMBER(6)` | |
| `CHECKSUM_SHA256` | `VARCHAR2(256)` | |
| `UPLOADED_BY` | `NUMBER(19)` | `FK -> USERS.ID, NOT NULL` |
| `UPLOADED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `AUDIT_LOGS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `USER_ID` | `NUMBER(19)` | `FK -> USERS.ID` |
| `ACTION` | `VARCHAR2(200)` | `NOT NULL` |
| `ENTITY_TYPE` | `VARCHAR2(200)` | |
| `ENTITY_ID` | `NUMBER(19)` | |
| `OLD_VALUES` | `CLOB` | |
| `NEW_VALUES` | `CLOB` | |
| `IP_ADDRESS` | `VARCHAR2(180)` | |
| `USER_AGENT` | `VARCHAR2(2000)` | |
| `CREATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `STATUS_HISTORY`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `ENTITY_TYPE` | `VARCHAR2(120)` | `NOT NULL` |
| `ENTITY_ID` | `NUMBER(19)` | `NOT NULL` |
| `FROM_STATUS` | `VARCHAR2(80)` | |
| `TO_STATUS` | `VARCHAR2(80)` | `NOT NULL` |
| `CHANGED_BY` | `NUMBER(19)` | `FK -> USERS.ID` |
| `NOTE` | `VARCHAR2(2000)` | |
| `CHANGED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

#### `SYSTEM_SETTINGS`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `ID` | `NUMBER(19)` | `PK, NOT NULL` |
| `SETTING_KEY` | `VARCHAR2(400)` | `NOT NULL` |
| `SETTING_VALUE` | `CLOB` | |
| `VALUE_TYPE` | `VARCHAR2(40)` | `NOT NULL` |
| `DESCRIPTION` | `VARCHAR2(1200)` | |
| `UPDATED_BY` | `NUMBER(19)` | `FK -> USERS.ID` |
| `UPDATED_AT` | `TIMESTAMP(6)` | `NOT NULL` |

### 4.10 Oracle Analytical Views (5 Views)
- `V_CYCLE_PROGRESS` — Cycle assignment counts (total, completed, in-progress, pending) and completion percentage.
- `V_GRADE_DISTRIBUTION` — Headcount breakdown by `RATING_BANDS` grade (`A`, `B`, `C`, `D`, `E`).
- `V_OVERDUE_ASSIGNMENTS` — Overdue evaluation assignments with days overdue.
- `V_RESULTS_DETAIL` — Consolidated evaluatee result details with unit and cycle context.
- `V_UNIT_COMPETENCY_AVG` — Departmental average scores grouped by competency.

---

## 5. Complete API Reference

### 5.1 System, Docs & Next.js BFF Routes

| Layer | Method | Endpoint | Purpose |
| :--- | :--- | :--- | :--- |
| **Django System** | `GET` | `/api/health/` | Oracle DB connectivity, table count, `PKG_EVALUATION` validity check. |
| **Django Docs** | `GET` | `/api/schema/` | OpenAPI 3 JSON/YAML schema (`drf-spectacular`). |
| **Django Docs** | `GET` | `/api/docs/` | Interactive Swagger UI. |
| **Django Docs** | `GET` | `/api/redoc/` | ReDoc API documentation. |
| **Next.js BFF** | `POST` | `/api/auth/login` | Authenticates via Django and stores `access_token` & `refresh_token` in `httpOnly` cookies. |
| **Next.js BFF** | `POST` | `/api/auth/register` | Registers user and sets `httpOnly` JWT cookies. |
| **Next.js BFF** | `POST` | `/api/auth/logout` | Clears JWT `httpOnly` cookies. |
| **Next.js BFF** | `GET` | `/api/auth/session` | Returns current authenticated session user using cookies. |
| **Next.js BFF** | `ALL` | `/api/proxy/[...path]` | Forwards client calls to Django `/api/v1/*` with Bearer JWT & silent 401 refresh. |

---

### 5.2 Django REST API (`/api/v1/`)

#### Accounts & Authentication (`apps.accounts`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login/` | JWT login (rate-limited 5/min per username, enforces lockout policy). |
| `POST` | `/api/v1/auth/register/` | User self-registration. |
| `POST` | `/api/v1/auth/refresh/` | Refresh JWT access token. |
| `POST` | `/api/v1/auth/change-password/` | Authenticated password change. |
| `GET, PATCH` | `/api/v1/users/me/` | Get or update current user profile (`first_name`, `last_name`, Khmer names, `phone`, `language`, `timezone`). |
| `GET` | `/api/v1/teachers/` | List active teachers. |
| `GET` | `/api/v1/admin/users/meta/` | Choices for the user form (admin). |
| `GET, POST` | `/api/v1/admin/users/` | List (with filtering/search) or create users (admin). |
| `PATCH, DELETE` | `/api/v1/admin/users/<int:pk>/` | Update or delete a user (admin). |
| `POST` | `/api/v1/admin/users/<int:pk>/unlock/` | Unlock an account after failed logins (admin). |
| `GET, POST` | `/api/v1/users/<int:pk>/avatar/` | Stream user avatar BLOB (`ETag` + `Cache-Control`) or upload/replace avatar image (<= 2MB JPEG/PNG/WebP). |

#### Evaluations (`apps.evaluations`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/evaluations/my/` | List evaluation assignments assigned to the current user as evaluator. |
| `GET` | `/api/v1/evaluations/team/` | List team/subordinate evaluations (manager/admin). |
| `GET` | `/api/v1/evaluations/<int:pk>/` | Get evaluation runner details, sections, questions, rating scales, and saved answers (resolves `Evaluation.id` or `EvaluationAssignment.id`). |
| `PUT` | `/api/v1/evaluations/<int:pk>/answers/` | Save/autosave draft answers and overall comments. |
| `POST` | `/api/v1/evaluations/<int:pk>/submit/` | Submit evaluation and trigger `PKG_EVALUATION.submit_evaluation`. |
| `POST` | `/api/v1/evaluations/<int:pk>/request-revision/` | Manager/admin requests revision (`RETURNED` status). |

#### Results & Calibration (`apps.results`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/results/my/` | List current user's evaluation results. |
| `GET` | `/api/v1/results/team/` | List subordinates' results for managers/admins. |
| `GET` | `/api/v1/results/<int:pk>/` | Detailed result breakdown, competency scores, and anonymity enforcement. |
| `POST` | `/api/v1/results/<int:pk>/acknowledge/` | Employee acknowledges published result. |
| `POST` | `/api/v1/results/<int:pk>/appeal/` | Employee files an appeal (`APPEALS`). |
| `POST` | `/api/v1/results/<int:pk>/appeal/reject/` | HR rejects an appeal with a reason; the score is unchanged. |
| `POST` | `/api/v1/results/<int:pk>/approve/` | Manager/approver approves a result workflow step (`RESULT_APPROVALS`). |
| `GET` | `/api/v1/calibration/results/` | List cycle results for Calibration Board. |
| `POST` | `/api/v1/calibration/adjust/` | Apply score calibration via `PKG_EVALUATION.apply_calibration`. |

#### Cycles & Scopes (`apps.cycles`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET, POST` | `/api/v1/cycles/` | List or create evaluation cycles. |
| `GET, PUT, DELETE` | `/api/v1/cycles/<int:pk>/` | Retrieve, update, or delete an evaluation cycle. |
| `POST` | `/api/v1/cycles/<int:pk>/generate-assignments/` | Execute `PKG_EVALUATION.generate_assignments(cycle_id)`. |
| `POST` | `/api/v1/cycles/<int:pk>/remind/` | Notify evaluators who have not submitted (at most once in 12 hours each). |
| `POST` | `/api/v1/cycles/<int:pk>/calculate-results/` | Execute `PKG_EVALUATION.calculate_results(cycle_id)`. |
| `POST` | `/api/v1/cycles/<int:pk>/publish-results/` | Execute `PKG_EVALUATION.publish_results(cycle_id)`. |
| `POST` | `/api/v1/cycles/<int:pk>/close/` | Close an evaluation cycle. |
| `GET` | `/api/v1/academic-periods/` | List academic periods (`ACADEMIC_PERIODS`). |
| `GET` | `/api/v1/evaluation-types/` | List evaluation types (`EVALUATION_TYPES`). |

#### Forms Builder & Public Forms (`apps.forms`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET, POST` | `/api/v1/forms/` | List or create evaluation forms. |
| `GET, PUT, PATCH, DELETE` | `/api/v1/forms/<int:pk>/` | Retrieve, update, publish, or delete a form. |
| `POST` | `/api/v1/forms/<int:pk>/sections/` | Add a section to a form (`FORM_SECTIONS`). |
| `DELETE` | `/api/v1/sections/<int:pk>/` | Delete a form section. |
| `POST` | `/api/v1/sections/<int:pk>/questions/` | Add a question to a section (`FORM_QUESTIONS`). |
| `DELETE` | `/api/v1/questions/<int:pk>/` | Delete a question. |
| `GET` | `/api/v1/competencies/` | List competencies (`COMPETENCIES`). |
| `GET` | `/api/v1/rating-scales/` | List rating scales and levels (`RATING_SCALES`, `RATING_SCALE_LEVELS`). |
| `GET` | `/api/v1/public/forms/<int:pk>/` | Public endpoint to load a published form (`/serve/forms/[id]`). Unpublished forms return 403, except to their owner and HR. |
| `POST` | `/api/v1/public/forms/<int:pk>/submit/` | Public endpoint to submit a guest/external form response. Published forms only. |

#### Discussion & Goals (`apps.development`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET, PUT` | `/api/v1/results/<int:pk>/discussion/` | Read or record the manager's discussion and the agreed goals (`ONE_ON_ONE_MEETINGS`, `GOALS`). |
| `PATCH` | `/api/v1/goals/<int:pk>/` | Update goal progress (`GOAL_UPDATES`). |

#### Organization (`apps.organization`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET, POST` | `/api/v1/org-units/` | List or create departments (admin). |
| `GET, PUT, PATCH` | `/api/v1/org-units/<int:pk>/` | Retrieve or update a department (admin). |
| `GET, POST` | `/api/v1/positions/` | List or create positions (admin). |
| `GET, PUT, PATCH` | `/api/v1/positions/<int:pk>/` | Retrieve or update a position (admin). |

#### Reports & Analytics (`apps.reports`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/reports/summary/` | Executive summary querying `V_CYCLE_PROGRESS`, `V_GRADE_DISTRIBUTION`, `V_UNIT_COMPETENCY_AVG`, `V_OVERDUE_ASSIGNMENTS`. |
| `POST` | `/api/v1/reports/snapshot/` | Persist a point-in-time report snapshot (`REPORT_SNAPSHOTS`). |
| `GET` | `/api/v1/reports/forms/` | List analytics summary across forms. |
| `GET` | `/api/v1/reports/forms/<int:pk>/` | Detailed response analytics for a specific form. |
| `GET` | `/api/v1/reports/user-data/` | Current user's full profile, goals, evaluations, and forms summary report. |
| `GET` | `/api/v1/reports/users/<int:pk>/` | Specific user's data report (admin/owner only). |

#### Audit, Settings & Notifications (`apps.audit`, `apps.notifications`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET, PATCH` | `/api/v1/admin/settings/` | View or update `SYSTEM_SETTINGS` key-value configuration. |
| `GET` | `/api/v1/admin/audit-logs/` | Query security and entity mutation trail (`AUDIT_LOGS`). |
| `GET` | `/api/v1/notifications/` | List notifications for the authenticated user (`NOTIFICATIONS`). |
| `POST` | `/api/v1/notifications/mark-all-read/` | Mark all unread notifications as read. |
| `POST` | `/api/v1/notifications/<int:pk>/read/` | Mark a specific notification as read. |

---

## 6. Key Engineering Decisions Log

1. **Oracle-Managed Schema (`managed = False`)**: All 50 domain tables are owned and constrained directly in Oracle (`SORNTOLA`), preventing Django migration drift while preserving native PL/SQL triggers, check constraints, and views.
2. **PL/SQL Scoring Delegation**: Business-critical scoring, assignment generation, calibration, and result publishing execute atomically inside `SORNTOLA.PKG_EVALUATION` via `OracleEvaluationProcs`.
3. **N+1 Query Elimination & BLOB Deferral**: Endpoints use `.select_related()` / `.prefetch_related()` and defer heavy `BLOB` columns (`USER_AVATARS.IMAGE_DATA`, `ATTACHMENTS.FILE_DATA`) from list queries, serving binaries only on dedicated streaming endpoints with MD5 `ETag` headers.
4. **BFF Cookie Security**: JWT tokens remain strictly server-side/cookie-bound (`httpOnly`), invisible to client-side JS (`localStorage`), with transparent 401 refresh in `/api/proxy/[...path]`.
5. **Bilingual & Theme Support**: Full English (`en`) and Khmer (`km`) static UI + database bilingual columns (`*_KM`), paired with unified light/dark theming via Tailwind CSS and the app's theme provider.
6. **Three Roles Only (`HR`, `MANAGER`, `STAFF`)**: Every account has exactly one role.
   - **Why:** the earlier six roles (`SUPER_ADMIN`, `HR_ADMIN`, `MANAGER`, `EVALUATOR`, `EVALUATEE`, `VIEWER`) overlapped, and nobody could say what *Evaluator* allowed that *Employee* did not.
   - **Rules:**
     - only `HR` opens the admin pages, the *System* page and their APIs, through `is_university_admin()` in `apps/common/permissions.py`, with the same check in `isAdminUser()` in `src/lib/labels.ts`;
     - new accounts default to `STAFF`;
     - the superuser `admin` and the *Staff Access* flag (`is_staff`) also pass the HR check;
     - teacher and student are a *User Type*, not a role.
7. **Who Manages Whom Comes from the Department Membership, Not the Role**: `USER_ORG_MEMBERSHIPS.MANAGER_ID` decides who reviews and approves whom.
   - **Why:** a `MANAGER` role alone would not say which staff a manager looks after.
   - **Rules:**
     - the *Team Reports* menu appears for anyone who manages at least one person;
     - a manager may open and approve only their own staff's results;
     - nobody approves their own result, so HR approves managers.
8. **Evaluations Are Created on First Use, Safely**: an assignment's `EVALUATIONS` row is made the first time anyone opens or saves it, by `ensure_evaluation()` in `apps/evaluations/views.py`.
   - **Why:** the dashboard and the list page load at the same moment, and the second insert used to fail with `ORA-00001` on `UQ_EVAL_ASSIGNMENT`.
   - **Fix:** the insert runs in its own savepoint; when the unique key refuses it, the row the other request just made is used instead.
9. **One Row per Chosen Option**: a multiple-choice answer is stored as one `EVALUATION_ANSWERS` row per ticked option (`apps/evaluations/services/answers.py`).
   - **Rules:**
     - text and comment go on the first row only;
     - counts of answers and of people count distinct evaluations, not rows;
     - only `MULTI_CHOICE` questions accept more than one option.
10. **Used Records Are Kept**:
    - A form, section or question with answers cannot be deleted; unpublish the form instead.
    - A cycle with evaluations cannot be deleted; close it instead.
    - **Why:** answers and results use `NO ACTION` foreign keys, and deleting them would silently change published scores.
11. **Sample Data Is Entered Through the Screens**: `tests/e2e/full-system.spec.ts` builds the demo company by typing into the real pages, signed in as the person who would do it. The test is described in [3.14](#314-test-results).
    - **Why:** data written straight into the tables would skip the checks, notifications and audit entries the screens trigger, so it would not show whether the system really works.
