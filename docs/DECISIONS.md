# System Architecture, Database Schema, Flows & API Reference (`DECISIONS.md`)

This document provides the complete technical documentation for the **Evaluation Management System**, covering the technology stack, system architecture, end-to-end workflows, all 50 Oracle database tables with columns and relationships, all REST & BFF API endpoints, and key engineering decisions.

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

### 3.1 Who Uses the System

| Person | What they do | Where |
| :--- | :--- | :--- |
| **HR / administrator** | Prepares staff, forms and cycles; calculates, publishes, decides appeals, closes | *Performance review*, *Forms & surveys* and *Administration* menus |
| **Manager** | Evaluates their staff, approves results, holds the discussion, sets goals | *My Evaluations*, *Team Reports* |
| **Employee** | Evaluates themselves and colleagues, reads the result, acknowledges or appeals | *My Evaluations*, *My Results* |
| **Survey guest** | Answers a shared form without an account | The link they receive |

Teachers see *Student Reports* in place of *Team Reports*, limited to their own students. For HR the same page is called *Staff Reviews*.

### 3.2 The Review Process at a Glance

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

### 3.3 Step by Step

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

Weights do not need to add up to 100. See [How the Score Is Calculated](#34-how-the-score-is-calculated).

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

### 3.4 How the Score Is Calculated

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

**Anonymity:** peer and subordinate scores are hidden, and do not count, until 3 people in that group have answered. A system administrator can change this number in **System** (ប្រព័ន្ធ). Only HR can see who wrote a peer or subordinate evaluation.

### 3.5 Surveys by Link

A survey collects answers outside the review process. It has no approval or appeal.

1. Any signed-in user opens **Forms** → **New form**, adds questions and presses **Publish**.
2. Press **Share link** (ចែករំលែក) and send the link.
3. Anyone with the link can answer, with or without an account.
4. The owner reads the answers in *My Evaluations* and *My Results*. HR and teachers can also use **Reports** (របាយការណ៍), which exports to CSV or PDF.

To stop collecting answers, press **Unpublish** (ឈប់ផ្សាយ). The link then refuses new answers, and answers already received are kept. Publishing again reopens the same link. The owner and HR can still preview an unpublished form.

### 3.6 Status Reference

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

### 3.7 What Each Action Runs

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

### 3.8 When an Action Is Refused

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

### 3.9 Test Results

Last full run: 20 December 2026, on Linux with Oracle Database Free in Docker.

| Test | Result |
| :--- | :--- |
| API tests (`manage.py test apps`) | 51 of 51 passed |
| Browser tests (`npm run test:e2e`) | 13 of 13 passed |

The browser tests run the whole process with one HR user, one manager, one employee and three peers:

| Steps | What was checked |
| :--- | :--- |
| 1–2 | HR creates a department, staff, a form with every question type and a cycle, then assigns all four groups |
| 3 | Self, manager, peer and subordinate evaluations are filled in and submitted |
| 4–6 | HR adjusts a score, the manager approves and HR publishes |
| 7 | The manager records the discussion and the next goals |
| 8–9 | One appeal is rejected and one accepted, results are acknowledged and the cycle is closed |
| Survey | A guest answer does not change the review score; unpublishing closes the link and publishing reopens it |
| Manager menu | A manager without the *Manager* role still gets *Team Reports* |

Not tested: Windows and macOS. How to run the tests is in [README.md](../README.md#tests).

### 3.10 Sign-in and Session Refresh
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

The sign-in lasts 60 minutes and renews itself for up to 7 days. Five wrong passwords lock the account for 15 minutes; HR can press **Unlock** in *Users*.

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
