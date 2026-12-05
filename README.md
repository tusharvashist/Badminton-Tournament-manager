# ShuttlePro: Multi-Tournament Badminton Management Platform

Full-stack production-grade badminton tournament management system with automated age cutoff math, multi-category registration checkout, instant UPI verification, and seeded knockout bracket generation.

---

## 🏗️ Architecture

```
badminton-platform/
├── backend/                       # Python FastAPI + SQLAlchemy 2.0 (asyncpg) Backend
│   ├── app/
│   │   ├── main.py                # FastAPI entry point, CORS & /api/health probe
│   │   ├── core/                  # Database async engine, Pydantic settings & JWT security
│   │   ├── models/                # PostgreSQL models (Organizers, Tournaments, Categories, Payments, Entries, Draws)
│   │   ├── schemas/               # Pydantic v2 schemas
│   │   ├── services/              # Age cutoff validation & 1-4 seeding algorithm
│   │   └── api/v1/                # Clean REST endpoints (auth, tournaments, categories, entries, draws)
│   ├── alembic/                   # Async database migrations
│   ├── docker-compose.yml         # PostgreSQL 16 container definition
│   ├── Dockerfile                 # Backend container build
│   ├── requirements.txt           # Python dependencies (SQLAlchemy 2.0, asyncpg, fastapi)
│   └── .env                       # Backend configuration
│
├── frontend/                      # Next.js 14 (App Router) Mobile-First Client
│   ├── app/
│   │   ├── page.tsx               # Tournaments explorer & system health status widget
│   │   ├── health/page.tsx        # Live API & PostgreSQL diagnostics dashboard
│   │   └── tournaments/
│   │       ├── [slug]/page.tsx    # Tournament details & live age-validated registration
│   │       └── [slug]/draws/page.tsx # Interactive knockout bracket viewer
│   ├── components/                # Navbar with live PostgreSQL heartbeat indicator
│   ├── lib/api.ts                 # Typed API client
│   ├── next.config.js             # Proxies /api/* requests to FastAPI backend (8000)
│   └── tailwind.config.js         # Mobile-first responsive styling
│
└── schema.sql                     # PostgreSQL 16 DDL Script with pgcrypto & indexes
```

---

## 🚀 Key Features

1. **Age Cutoff & Combined Doubles Validator (`services/age_validator.py`)**:
   - Accounts for leap years and exact month/day boundaries against the tournament cutoff date.
   - Enforces individual minimum age threshold ($Age_i \ge 35$).
   - Evaluates minimum combined age sum for veteran doubles pairs ($Age_1 + Age_2 \ge \text{Target}$, e.g. 80+, 90+, 100+).

2. **1-4 Seeded Bracket Generator (`services/draw_engine.py`)**:
   - Powers-of-2 ($2^{\lceil \log_2(N) \rceil}$) bracket sizing with automatic BYE distribution.
   - Fixed anchor positioning for top seeds:
     - Seed 1: Position 0 (Top half head)
     - Seed 2: Position $N-1$ (Bottom half tail)
     - Seed 3: Position $N/2$ (Top of bottom half)
     - Seed 4: Position $(N/2) - 1$ (Bottom of top half)
   - Club / Academy separation keeping same-club teammates in opposite halves.

3. **Multi-Category Checkout (1 Payment → N Entries)**:
   - Players can enter Singles + multiple Doubles events in a single checkout.
   - Prevents duplicate 12-digit bank UTR submissions per tournament.
   - Dynamic UPI deep-links (`upi://pay?pa=...`) and on-the-fly QR codes.

4. **Live System Diagnostics (`/api/health`)**:
   - Health probe pinging PostgreSQL 16 using `asyncpg` via SQLAlchemy 2.0.
   - Measures real-time round-trip latency (ms) and reports server status.

---

## 🛠️ Quick Start

### 1. Start PostgreSQL 16 (Docker)
Inside `/backend`:
```bash
cd backend
docker compose up -d db
```
*(Or specify an existing PostgreSQL URL in `backend/.env`)*:
```env
DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5432/badminton_db"
```

### 2. Start Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --port 8000 --reload
```
- API Docs (Swagger): [http://localhost:8000/docs](http://localhost:8000/docs)
- Health Probe: [http://localhost:8000/api/health](http://localhost:8000/api/health)

### 3. Start Frontend (Next.js)
In another terminal:
```bash
cd frontend
npm install
npm run dev
```
- Web Application: [http://localhost:3000](http://localhost:3000)
- Health Diagnostics: [http://localhost:3000/health](http://localhost:3000/health)
