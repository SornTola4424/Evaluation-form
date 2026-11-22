# Technical & Architectural Decisions (DECISIONS.md)

This log documents architectural, infrastructural, and design decisions made for the **Evaluation Management System**.

---

## 1. Tech Stack & Environment
- **Database:** Oracle Database Free (23ai), connection via `oracledb` in Thin mode (no Oracle Instant Client required). Service: `FREE`, Host: `localhost`, Port: `1521`, Schema Owner: `SORNTOLA`.
- **Backend:** Django 6.x + Django REST Framework (DRF), `djangorestframework-simplejwt`, `drf-spectacular` (OpenAPI schema generation), `django-cors-headers`, `django-filter`.
- **Frontend:** Next.js 16 (App Router) + TypeScript, Tailwind CSS, shadcn/ui components, TanStack Query, React Hook Form + Zod, Recharts, `next-intl` (Khmer + English), Lucide React.
- **Authentication:** JWT with access & refresh tokens stored in `httpOnly` secure cookies via Next.js Backend-For-Frontend (BFF) route handlers.

---

## 2. Django + Oracle Schema Mapping & Foundation (Phase 3)
- **Schema Management:** All 50 existing domain tables are managed directly by Oracle (`class Meta: managed = False`).
- **Table Names:** In Oracle, the schema owner is `SORNTOLA` and table identifiers are uppercase (`USERS`, `ROLES`, `EVALUATIONS`, etc.). Django's Oracle backend uppercase-quotes table names (`"USERS"`), matching `db_table = 'users'` seamlessly.
- **Custom User Model:** `AUTH_USER_MODEL = 'accounts.User'`, mapped to `SORNTOLA.USERS` (`managed = False`), extending `AbstractBaseUser` without Django's `PermissionsMixin` to avoid creating default Django permission tables. Custom RBAC checks use `ROLES`, `USER_ROLES`, and `PERMISSIONS`.
- **String & Null Handling:** Oracle treats empty strings (`''`) as `NULL`. Models inherit `OracleEmptyStringCleanMixin` to sanitize empty strings to `None` prior to validation and database saving.
- **Primary Keys:** Identity column `NUMBER(19)` is mapped to `models.BigAutoField(primary_key=True)`.
- **Boolean Fields:** `NUMBER(1)` flags (`is_active`, `is_staff`, `is_superuser`, `is_anonymous`, etc.) are mapped to `models.BooleanField()`.
- **Django Migrations:** Ran `python manage.py migrate` after setting `AUTH_USER_MODEL = 'accounts.User'`. Created 7 core Django administrative tables (`django_migrations`, `django_content_type`, `django_session`, `auth_permission`, `admin_log`) inside the schema with zero conflicts.

---

## 3. PL/SQL Scoring Engine (`PKG_EVALUATION`)
- **Scoring & Workflow Execution:** Scoring and calculation logic is **strictly delegated** to `SORNTOLA.PKG_EVALUATION` in Oracle.
- **Service Layer Bridge:** `apps.evaluations.services.oracle_procs.OracleEvaluationProcs` encapsulates calls to `PKG_EVALUATION.generate_assignments`, `submit_evaluation`, `calculate_results`, `apply_calibration`, `publish_results`, `in_scope`, `get_grade`, and `rel_weight`.
- **Atomic Transactions:** All state-mutating PL/SQL procedure calls execute inside `@transaction.atomic`.
- **Error Handling:** Standardized error translation via `@handle_oracle_db_error` catches `oracledb.DatabaseError` and translates:
  - `ORA-20001` through `ORA-20031` → Translated to DRF `ValidationError` (HTTP 400).
  - `ORA-20040` / `ORA-20041` → Translated to HTTP 413 Payload Too Large.

---

## 4. Anonymity & Security
- When `EVALUATION_CYCLES.is_anonymous = 1`, evaluator identities (`evaluator_id`, evaluator names, avatars) are stripped from API outputs for non-admin callers.
- Relationship aggregate scores (subordinate, peer, student) are suppressed unless response count meets or exceeds `evaluation.min_responses_for_anonymity` in `SYSTEM_SETTINGS`.
- Account lockout policy is enforced at the backend during login using `security.max_failed_logins` (locks account after N failed attempts) and `security.lock_minutes`.
- Binary BLOB user avatars and file attachments are served via dedicated streaming endpoints (`/api/v1/users/{id}/avatar` and `/api/v1/attachments/{id}/download`) with `ETag` and `Cache-Control: private, max-age=3600` headers.

---

## 5. Test Runner & Verification
- Configured `test_runner.ExistingDBTestRunner` so unit and integration tests run directly against the Oracle schema without requiring SYSDBA/CREATE TABLESPACE privileges.
- Verified test suite: JWT authentication, health check endpoint, PL/SQL scoring engine wrappers, and profile retrieval all pass with 100% success.

---

## 6. Frontend Foundation & BFF Architecture (Phase 6)
- **TypeScript OpenAPI Schema:** Generated strongly typed schema definition in `src/lib/api/schema.d.ts` from backend OpenAPI spec (`openapi-typescript`).
- **BFF Security (Backend-for-Frontend):**
  - Next.js route handlers (`/api/auth/login`, `/api/auth/logout`, `/api/auth/session`) proxy authentication requests to Django.
  - JWT tokens (`access_token`, `refresh_token`) are strictly stored in `httpOnly`, `SameSite=lax`, `Secure` cookies. No access or refresh token is ever exposed to client-side JavaScript or localStorage.
- **API Proxy with Silent Refresh:**
  - Route handler `src/app/api/proxy/[...path]/route.ts` intercepts all client requests, automatically injecting the Bearer access token.
  - If a `401 Unauthorized` is encountered, the proxy automatically initiates token refresh against `/api/v1/auth/refresh/` using the httpOnly refresh cookie, updates client cookies, and re-executes the original query transparently.
- **Middleware Route Protection:**
  - `src/middleware.ts` gates all `/(app)` pages, redirecting unauthenticated users to `/login?from=...`, and redirecting authenticated users from `/login` directly to `/dashboard`.
- **i18n & Theme:**
  - Integrated `next-intl` with English (`en`) and Khmer (`km`) language catalogs in `src/messages/`.
  - Light/Dark mode toggling driven by CSS variables and HTML class state.
- **App Shell & Avatar:**
  - Built responsive `(app)/layout.tsx` featuring `Sidebar` with role-based navigation and `Topbar` with notification alerts and language switchers.
  - `<UserAvatar>` component built with binary BLOB loading from `/api/v1/users/{id}/avatar` and fallback to user initials.

---

## 7. Core Evaluation Features & UI Polish (Phase 7)
- **Domain Schema Alignment:**
  - Inspected exact Oracle Database table definitions using direct connection and aligned models across `apps/forms`, `apps/cycles`, `apps/evaluations`, and `apps/results`.
  - Resolved exact column names (`overall_score`, `overall_comment`, `strengths`, `improvements` on `EVALUATIONS`; `rating_value`, `option_id`, `is_not_applicable` on `EVALUATION_ANSWERS`; `head_user_id` on `ORG_UNITS`; `assignment_source` matching Oracle CHECK constraint `('AUTO','MANUAL','NOMINATED')`).
- **Evaluation Runner (`/my-evaluations/[id]`):**
  - Built responsive runner UI with sticky progress header tracking answered required questions and overall completion percentage.
  - Implemented 10-second automatic background draft autosave hook saving to `PUT /api/v1/evaluations/{id}/answers/` with visual "Saved" / "Saving..." / "Unsaved" state indicator.
  - Designed interactive button-array rating cards with bilingual Khmer and English anchor labels (1: Unsatisfactory / មិនពេញចិត្ត through 5: Outstanding / ល្អប្រសើរខ្លាំង).
  - Integrated N/A checkbox for questions, disabling rating options and flagging `is_not_applicable = 1`.
  - Submit workflow calls `SORNTOLA.PKG_EVALUATION.submit_evaluation(p_evaluation_id)` inside atomic transaction, validating all required questions and calculating raw/weighted section scores.
- **Results Dashboard & Competency Radar (`/my-results/[id]`):**
  - Prominent final score display linked directly to `RATING_BANDS` color codes (`A = #16a34a`, `B = #2563eb`, `C = #eab308`, `D = #f97316`, `E = #ef4444`).
  - Implemented multi-axial Recharts Radar Chart displaying competency ratings (COMM, TEAM, LEAD, TECH, PROB) with custom bilingual tooltip.
  - Anonymity threshold enforcement: if cycle is anonymous and responses are below threshold (default 3), relationship score breakdowns are masked and an alert banner is presented.
  - Interactive Acknowledge dialog and Appeal dialog with mandatory reason validation.
  - Print/PDF export support via `window.print()` with dedicated print CSS media styles.
- **Calibration Board (`/admin/calibration`):**
  - Filterable data table of cycle evaluatees with calculated vs calibrated scores and grade badges.
  - Interactive score adjuster with live score slider and mandatory reason validation (minimum 5 characters) calling `SORNTOLA.PKG_EVALUATION.apply_calibration(session_id, result_id, new_score, reason, user_id)`.
- **UI/UX Polish:**
  - Integrated `Inter` and `Noto_Sans_Khmer` fonts for typography.
  - Integrated `sonner` toast alerts with richColors and top-right positioning.
  - Dark mode fully supported via `next-themes` and CSS variables.

---

## 8. Hardening, Security, Performance & Final Polish (Phase 8)
- **CORS & CSRF Whitelist Lockdown:**
  - Locked down `CORS_ALLOW_ALL_ORIGINS = False`.
  - Configured `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` strictly to `http://localhost:3000` and `http://127.0.0.1:3000`.
  - Preserved `CORS_ALLOW_CREDENTIALS = True` for authenticated cookie forwarding.
- **Login Rate-Limiting:**
  - Integrated `django-ratelimit` on `CustomLoginView` (`@method_decorator(ratelimit(key='ip', rate='5/m', method='POST', block=True), name='post')`).
  - Brute-force attacks are halted after 5 attempts/minute/IP, returning clean HTTP 429 Too Many Requests response with informative message.
- **Global Oracle Exception Envelope:**
  - Hardened `apps.common.exceptions.custom_exception_handler` to consistently return standard error payload:
    `{"error": "...", "code": status_code, "success": false, "details": ...}`.
  - Automatically parses Oracle errors:
    - `ORA-20001` through `ORA-20031` → Translated to HTTP 400 Bad Request.
    - `ORA-20040` / `ORA-20041` → Translated to HTTP 413 Payload Too Large.
    - Rate limit blocks → Translated to HTTP 429 Too Many Requests.
- **N+1 Query Elimination & Constant Bounded Queries:**
  - Deployed `.select_related()` and `.prefetch_related()` across heavy endpoints:
    - `CalibrationResultsListView`: Prefetches `cycle`, `evaluatee`, `adjustments__adjusted_by`, `evaluatee__memberships__org_unit`, `evaluatee__memberships__position`.
    - `EvaluationDetailView`: Prefetches `assignment__cycle`, `assignment__form`, `assignment__evaluatee__memberships__org_unit`, `assignment__form__sections__questions__options`, `assignment__form__sections__questions__scale__levels`, `assignment__form__sections__questions__competency`, `answers`.
    - `MyEvaluationsListView`: Prefetches `cycle`, `form`, `evaluatee`, `evaluator`, `evaluation`, and `evaluatee__memberships__org_unit`.
  - In-memory sorting and cached evaluation to preserve prefetched sets without re-querying (`form.sections.all()`, `section.questions.all()`, `result.adjustments.all()`).
  - Module-level dictionary cache for `RatingBand` colors to eliminate repeated database queries per table row.
  - Result: Evaluation runner queries dropped from 34 to 9 queries total; calibration board queries dropped to 5 queries total.
- **BLOB Deferral & Binary Serving:**
  - List endpoints defer heavy BLOB fields (`file_data` on `Attachment`, `image_data` and `thumbnail_data` on `UserAvatar`).
  - Raw binary BLOBs are served exclusively through streaming endpoints with MD5 ETags and 1-hour cache control.
- **Testing Suites:**
  - Django test suite (`python manage.py test`) and Pytest suite (`pytest -v`) with 15 passing automated tests including query count assertions using `CaptureQueriesContext`.
  - Frontend Playwright E2E test suite in `evaluation_front/tests/e2e/flow.spec.ts` covering critical path:
    1. Security check: Zero tokens in `localStorage`.
    2. Admin dashboard status & PKG_EVALUATION verification.
    3. Evaluation runner, rating scales, draft autosave, and submission.
    4. Calibration board score distribution & PL/SQL score adjustment.
    5. Results dashboard, Recharts radar chart rendering, and employee acknowledgment.
    6. Authentication BFF logout and cookie clearance.

---

## 9. Full Feature Suite Implementation (Frontend & Backend Aligned with Oracle DB)
- **Cycles & Scope Management (`/admin/cycles` & `apps/cycles`):**
  - Mapped `ACADEMIC_PERIODS`, `EVALUATION_TYPES`, `EVALUATION_CYCLES`, `CYCLE_SCOPES`, `CYCLE_FORMS`.
  - Implemented interactive cycle lifecycle management (Draft, Active, Calculating, Calibration, Published, Closed).
  - Wired direct triggers to Oracle PL/SQL procedures:
    - `POST /api/v1/cycles/{id}/generate-assignments/` &rarr; `PKG_EVALUATION.generate_assignments(p_cycle_id)`.
    - `POST /api/v1/cycles/{id}/calculate-results/` &rarr; `PKG_EVALUATION.calculate_results(p_cycle_id)`.
    - `POST /api/v1/cycles/{id}/publish-results/` &rarr; `PKG_EVALUATION.publish_results(p_cycle_id)`.
- **Forms Builder & Question Bank (`/admin/forms` & `apps/forms`):**
  - Mapped `EVALUATION_FORMS`, `FORM_SECTIONS`, `FORM_QUESTIONS`, `QUESTION_OPTIONS`, `COMPETENCIES`, `RATING_SCALES`, `RATING_SCALE_LEVELS`.
  - Built multi-tab Form Template Builder, Section & Question Inspector, bilingual Competency Matrix (COMM, TEAM, LEAD, TECH, PROB), and 1-5 Likert scale visualizer.
- **Team Reviews & Manager Approvals (`/team-reviews` & `apps/evaluations`, `apps/results`):**
  - Mapped `RESULT_APPROVALS` and `WORKFLOW_STEPS`.
  - Provided manager views for subordinate review tracking, evaluation assignment dispatch, and one-click formal result approval.
- **Goals, OKRs & Professional Growth (`/goals` & `apps/goals`):**
  - Mapped `GOALS`, `GOAL_UPDATES`, `DEVELOPMENT_PLANS`, `ONE_ON_ONE_MEETINGS`.
  - Created interactive OKR tracking with milestone percentage sliders, category categorization, post-evaluation development action plans, and 1-on-1 check-in scheduling.
- **Executive Analytics & Reporting (`/reports` & `apps/reports`):**
  - Integrated direct queries to Oracle materialized/standard views:
    - `V_CYCLE_PROGRESS`: Total assignments, completed, in-progress, pending, completion %.
    - `V_GRADE_DISTRIBUTION`: Headcount distribution across grades (A, B, C, D, E).
    - `V_UNIT_COMPETENCY_AVG`: Departmental average performance across competencies.
    - `V_OVERDUE_ASSIGNMENTS`: Escalation tracker for delayed evaluations with overdue days calculation.
  - Sourced snapshot persistence to `REPORT_SNAPSHOTS`.
- **System Administration & Settings (`/admin/settings` & `apps/audit`, `apps/notifications`):**
  - Real-time Oracle 23ai Free engine monitoring & `PKG_EVALUATION` compilation check.
  - Editable `SYSTEM_SETTINGS` configuration table (lockout thresholds, anonymity parameters).
  - Real-time `AUDIT_LOGS` timeline tracking security events, actors, actions, and IP addresses.
  - In-app notification center from `NOTIFICATIONS` and `NOTIFICATION_TEMPLATES`.

