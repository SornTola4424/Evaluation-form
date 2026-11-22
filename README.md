# Enterprise Evaluation Management System
### Performance Review, 360-Degree Feedback & Course Evaluation
**Django 6 + Oracle Database Free 23ai (`PKG_EVALUATION`) + Next.js 16 (App Router)**

---

## 1. System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                 Next.js 16 Frontend (App Router)            │
│  - Tailwind CSS v4 & shadcn/ui                              │
│  - Recharts Multi-Axial Competency Radar                    │
│  - Bilingual English / Khmer (next-intl + Noto Sans Khmer)  │
│  - 10-Second Automatic Background Draft Autosave            │
└──────────────────────────────┬──────────────────────────────┘
                               │
            BFF httpOnly Cookies (No localStorage)
            API Proxy with Silent Token Refresh
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                    Django 6 + DRF Backend                   │
│  - JWT Authentication + IP Rate-Limiting (5 attempts/min)   │
│  - OpenAPI / Swagger 3.0 via drf-spectacular                │
│  - Global Exception Handler: ORA-20001..20040 translations  │
│  - Zero N+1 Queries: select_related & prefetch_related      │
│  - BLOB Deferral & Binary Streaming with ETag/Caching       │
└──────────────────────────────┬──────────────────────────────┘
                               │
                       python-oracledb
                     (Thin Mode, Port 1521)
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                 Oracle Database Free 23ai                   │
│  - Schema: SORNTOLA                                         │
│  - 50 Domain Tables (managed = False in Django)             │
│  - PKG_EVALUATION: Core Scoring & Calculation Engine        │
│    * generate_assignments                                   │
│    * submit_evaluation                                      │
│    * calculate_results                                      │
│    * apply_calibration                                      │
│    * publish_results                                        │
│    * get_grade & rel_weight                                 │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Key Features

- **Evaluation Runner (`/my-evaluations/[id]`):**
  - Sticky header showing completion progress (e.g., Section 1 of 2, 85% completed).
  - 10-second automatic background draft autosave with visual save state indicator.
  - Interactive button-array rating cards with bilingual Khmer and English anchor labels (1: Unsatisfactory / មិនពេញចិត្ត through 5: Outstanding / ល្អប្រសើរខ្លាំង).
  - N/A toggle support and required question validation.
  - Submission triggers Oracle PL/SQL `SORNTOLA.PKG_EVALUATION.submit_evaluation`.

- **Results & Competency Radar (`/my-results/[id]`):**
  - Prominent final score display linked directly to `RATING_BANDS` grade color hex codes (A = Green, B = Blue, C = Yellow, D = Orange, E = Red).
  - Multi-axial Recharts Radar Chart visualizing scores across competencies (COMM, TEAM, LEAD, TECH, PROB).
  - Anonymity protection: masks relationship breakdown when responses are below threshold.
  - Formal employee acknowledgment workflow and appeal submission with reason tracking.

- **Calibration Board (`/admin/calibration`):**
  - Bell curve distribution summary with target vs actual quota percentages.
  - Interactive score calibration modal with slider and mandatory justification reason calling `SORNTOLA.PKG_EVALUATION.apply_calibration`.

- **Security & Hardening:**
  - **Zero tokens in `localStorage`**: JWT access and refresh tokens are stored strictly in `httpOnly`, `SameSite=lax`, `Secure` cookies managed by Next.js BFF handlers.
  - **Silent Token Refresh**: API proxy automatically detects 401 Unauthorized responses and performs background token refresh against `/api/v1/auth/refresh/`.
  - **Rate Limiting**: Login endpoint is rate-limited to 5 attempts per minute per IP using `django-ratelimit`.
  - **CORS & CSRF**: Locked down strictly to `http://localhost:3000` and `http://127.0.0.1:3000`.
  - **Global Oracle Error Handler**: Catches `oracledb.DatabaseError` and translates Oracle application exceptions (`ORA-20001` through `ORA-20031` to HTTP 400 Bad Request, `ORA-20040` to HTTP 413 Payload Too Large).

---

## 3. Prerequisites

- **Oracle Database Free 23ai** running locally on port `1521`, service `FREE`, schema `SORNTOLA`.
- **Python 3.12 or 3.13**
- **Node.js 20+** and `npm`

---

## 4. Setup Instructions

### 4.1 Backend Setup

```bash
cd Evaluation_backend

# 1. Create and activate virtual environment
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Verify .env file (pre-configured)
# DB_HOST=localhost
# DB_PORT=1521
# DB_SERVICE_NAME=FREE
# ORACLE_USER=SORNTOLA
# ORACLE_PASSWORD=123

# 4. Apply Django administrative migrations
python manage.py migrate

# 5. Seed demo evaluation data
python manage.py seed_demo_data
```

### 4.2 Frontend Setup

```bash
cd evaluation_front

# 1. Install dependencies
npm install

# 2. Generate TypeScript API schema from backend OpenAPI endpoint (optional)
# npx openapi-typescript http://localhost:8000/api/schema/ -o src/lib/api/schema.d.ts
```

---

## 5. Running the Application

### Option A: Using npm root commands

```bash
# Terminal 1: Start Django Backend (http://localhost:8000)
npm run dev:backend

# Terminal 2: Start Next.js Frontend (http://localhost:3000)
npm run dev:frontend
```

### Option B: Using Make

```bash
# Start backend
make dev-backend

# Start frontend
make dev-frontend
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 6. Default Demo Credentials

| Role | Username | Password | Purpose |
|------|----------|----------|---------|
| **Super Admin / HR** | `admin` | `admin123` | Cycle management, Calibration Board, System Health |
| **Evaluator (Lead)** | `dara.sok` | `password123` | Evaluation runner, grading assignments |
| **Employee (Evaluatee)** | `bopha.chan` | `password123` | Results viewing, Radar chart, Acknowledgment |

---

## 7. Automated Testing

### Backend Test Suite (Django & Pytest)

The test suite runs against the existing Oracle Database schema without attempting to create SYSDBA tablespaces:

```bash
# Using Django Test Runner:
cd Evaluation_backend
python manage.py test

# Using Pytest:
pytest -v
```

**Key Tests Covered (15/15 Passing):**
- JWT login success and bad credential rejection (HTTP 400).
- Health check endpoint verifying Oracle connection & `PKG_EVALUATION` status.
- Oracle error translation: `ORA-20001` -> 400, `ORA-20040` -> 413.
- Bounded query counts (No N+1 queries) for Evaluation Runner, Calibration Board, and List endpoints.
- PL/SQL wrappers for `get_grade` and `rel_weight`.

### Frontend Playwright E2E Tests

```bash
cd evaluation_front
npm run test:e2e
```

**Critical Path Scenarios:**
1. Security verification: Zero JWT tokens in `localStorage`.
2. Admin Dashboard & Oracle PL/SQL package health verification.
3. Evaluation Runner: Rating cards, comments, 10s draft autosave, and submission.
4. Calibration Board: Score distribution & PL/SQL score adjustment.
5. Results Dashboard & Recharts Radar Chart rendering.
6. Authentication BFF: Logout and cookie clearance.

---

## 8. Definition of Done Checklist

- [x] Oracle 23ai Database schema owner `SORNTOLA` verified with valid `PKG_EVALUATION`.
- [x] Domain models mapped with `managed = False` and uppercase Oracle identifiers.
- [x] Custom User model mapped to `SORNTOLA.USERS` with zero conflict migrations.
- [x] PL/SQL wrapper service calling Oracle procs inside atomic transactions.
- [x] BFF Auth pattern with `httpOnly`, `SameSite=lax`, `Secure` cookies; zero `localStorage` tokens.
- [x] Transparent silent token refresh on 401 Unauthorized via Next.js proxy route handler.
- [x] Global exception handler translating Oracle errors into standardized JSON envelopes.
- [x] Login brute-force rate-limiting (5 attempts/min/IP).
- [x] CORS and CSRF locked down strictly to frontend origin.
- [x] Zero N+1 queries verified with bounded query assertions.
- [x] BLOB fields deferred on list endpoints; binary streaming with ETags and caching.
- [x] Modern responsive UI with Tailwind CSS v4, dark mode support, and Khmer font support.
- [x] All unit, integration, and E2E tests passing.
