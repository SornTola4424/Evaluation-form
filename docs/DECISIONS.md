# Technical & Architectural Decisions (DECISIONS.md)

This log documents architectural, infrastructural, and design decisions made for the **Evaluation Management System**.

---

## 1. Tech Stack & Environment
- **Database:** Oracle Database Free (23ai), connection via `oracledb` in Thin mode (no Oracle Instant Client required). Service: `FREE`, Host: `localhost`, Port: `1521`, Schema Owner: `SORNTOLA`.
- **Backend:** Django 6.x + Django REST Framework (DRF), `djangorestframework-simplejwt`, `drf-spectacular` (OpenAPI schema generation), `django-cors-headers`, `django-filter`.
- **Frontend:** Next.js 16 (App Router) + TypeScript, Tailwind CSS, shadcn/ui components, TanStack Query, React Hook Form + Zod, Recharts, `next-intl` (Khmer + English), Lucide React.
- **Authentication:** JWT with access & refresh tokens stored in `httpOnly` secure cookies via Next.js Backend-For-Frontend (BFF) route handlers.

---

## 2. Django + Oracle Schema Mapping
- **Schema Management:** All 50 existing domain tables are managed directly by Oracle (`class Meta: managed = False`).
- **Table Names:** In Oracle, the schema owner is `SORNTOLA` and table identifiers are uppercase (`USERS`, `ROLES`, `EVALUATIONS`, etc.). Django connects directly as `SORNTOLA`, allowing unquoted queries or uppercase `db_table = 'USERS'`.
- **Custom User Model:** `AUTH_USER_MODEL = 'accounts.User'`, mapped to `USERS` (`managed = False`), extending `AbstractBaseUser` without Django's `PermissionsMixin` to avoid creating default Django permission tables. Custom RBAC checks use `ROLES`, `USER_ROLES`, and `PERMISSIONS`.
- **String & Null Handling:** Oracle treats empty strings (`''`) as `NULL`. Models allow `null=True, blank=True` for optional text fields, and empty string sanitizers ensure clean data persistence.
- **Primary Keys:** Identity column `NUMBER(19)` is mapped to `models.BigAutoField(primary_key=True)`.
- **Boolean Fields:** `NUMBER(1)` flags (`is_active`, `is_staff`, `is_superuser`, `is_anonymous`, etc.) are mapped to `models.BooleanField()`.

---

## 3. PL/SQL Scoring Engine (`PKG_EVALUATION`)
- **Scoring & Workflow Execution:** Scoring and calculation logic is **strictly delegated** to `SORNTOLA.PKG_EVALUATION` in Oracle.
- **Service Layer Bridge:** `apps.evaluations.services.oracle_procs` encapsulates calls to `PKG_EVALUATION.generate_assignments`, `submit_evaluation`, `calculate_results`, `apply_calibration`, `publish_results`, and `get_grade`.
- **Error Handling:** Standardized translation catches `oracledb.DatabaseError` and parses application codes:
  - `ORA-20001` through `ORA-20031` → Translated to DRF `ValidationError` (HTTP 400).
  - `ORA-20040` / `ORA-20041` → Translated to HTTP 413 Payload Too Large.

---

## 4. Anonymity & Security
- When `EVALUATION_CYCLES.is_anonymous = 1`, evaluator identities (`evaluator_id`, evaluator names, avatars) are stripped from API outputs for non-admin callers.
- Relationship aggregate scores (subordinate, peer, student) are suppressed unless response count meets or exceeds `evaluation.min_responses_for_anonymity` in `SYSTEM_SETTINGS`.
- Account lockout policy is enforced at the backend based on `security.max_failed_logins` and `security.lock_minutes`.
