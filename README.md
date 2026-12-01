# Personal Expense Tracker (FinLedger)

A complete full-stack web application for personal income, expense, category, and monthly budget management with role-based access control (User & Admin).

## Tech Stack

- **Frontend:** React 18 (Vite), JavaScript, CSS3, React Router DOM, Axios, Recharts, Lucide React
- **Backend:** Python, FastAPI, SQLAlchemy ORM, PostgreSQL (Neon) / SQLite fallback, Pydantic, JWT (`python-jose`), `bcrypt`

---

## Project Structure

```text
personal-expense-tracker/
├── backend/
│   ├── main.py                 # FastAPI app, CORS, lifespan seeding
│   ├── database.py             # SQLAlchemy engine (Neon PostgreSQL + SQLite fallback), session
│   ├── database_models.py      # ORM tables: users, categories, transactions, budgets, revoked_tokens
│   ├── schemas.py              # Pydantic request/response validation schemas
│   ├── security.py             # bcrypt password hashing & JWT token helpers
│   ├── dependencies.py         # Auth & role-based access control dependencies
│   ├── services.py             # Seeding, budget alert engine, aggregations
│   ├── routers/
│   │   ├── auth.py             # /auth endpoints
│   │   ├── transactions.py     # /transactions CRUD, filtering, & CSV export
│   │   ├── categories.py       # /categories personal & default listing
│   │   ├── budgets.py          # /budgets monthly budgets & alert calculation
│   │   ├── dashboard.py        # /dashboard/summary metrics & charts
│   │   ├── reports.py          # /reports/overview analytics
│   │   └── admin.py            # /admin user management, default categories, stats
│   ├── tests/
│   │   └── test_api.py         # Automated pytest suite
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/         # ProtectedRoute, UI cards, modals, alerts
│   │   ├── context/            # AuthContext, ToastContext
│   │   ├── layouts/            # Responsive Sidebar + Topbar AppLayout
│   │   ├── pages/              # 13 user, auth, landing, and admin pages
│   │   ├── services/           # Axios client with JWT interceptors
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## Setup & Installation

### 1. Backend Setup

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

Configure `backend/.env` (created from `backend/.env.example`) with your Neon PostgreSQL connection string:

```env
DATABASE_URL=postgresql://USER:PASSWORD@YOUR_NEON_HOST.neon.tech/neondb?sslmode=require
```

> **Security Note:** Replace `DATABASE_URL` with your Neon URL and replace `SECRET_KEY` in `backend/.env` with a strong random secret before deploying.

Start the FastAPI backend server:

```bash
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

- API Base URL: `http://127.0.0.1:8000`
- Interactive Swagger UI: `http://127.0.0.1:8000/docs`

### 2. Frontend Setup

```bash
cd frontend
npm install
```

Optionally copy `frontend/.env.example` to `frontend/.env` if your backend runs on a non-default URL (`http://127.0.0.1:8000` is used by default).

Start the Vite development server:

```bash
npm run dev
```

- Frontend URL: `http://localhost:5173`

### 3. Separate Production Deployment (CORS & API URL)

When deploying frontend and backend on separate domains:

1. **Backend environment variables:** Set `ALLOWED_ORIGINS` to include your deployed frontend origin (no trailing slash), e.g.:
   ```env
   ALLOWED_ORIGINS=https://your-frontend.vercel.app,http://localhost:5173
   ```
   (Optionally set `ALLOWED_ORIGIN_REGEX=https://.*\.vercel\.app` for preview deployments.)
2. **Frontend environment variables:** Set `VITE_API_URL` to your deployed backend base URL (no trailing slash), e.g.:
   ```env
   VITE_API_URL=https://your-backend.onrender.com
   ```
   Rebuild/redeploy the frontend after updating `VITE_API_URL` because Vite embeds `VITE_*` variables at build time.

---

## Default Seeded Data

On first startup, the backend automatically seeds:
- **10 Default Categories:** `Food`, `Travel`, `Rent`, `Shopping`, `Bills`, `Entertainment`, `Healthcare`, `Education`, `Salary`, `Other`
- **Default Admin Account** (configurable via `DEFAULT_ADMIN_*` variables in `backend/.env`):
  - Email: `admin@expensetracker.com`
  - Password: `Admin@123`

---

## Running Tests

Run the automated backend API & security test suite from the project root or `backend/`:

```bash
python -m pytest backend/tests/test_api.py -v
```

Build the production frontend bundle:

```bash
cd frontend
npm run build
```
