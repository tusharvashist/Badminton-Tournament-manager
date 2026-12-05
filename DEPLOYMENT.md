# Production Deployment Guide: Multi-Tournament Badminton Platform

This guide provides end-to-end instructions for deploying the **ShuttlePro Badminton Tournament Platform** to modern production cloud infrastructure:
- **Database**: PostgreSQL on [Supabase](https://supabase.com) or [Neon](https://neon.tech)
- **Backend API**: FastAPI (Python 3.11) on [Render](https://render.com) or [Railway](https://railway.app)
- **Frontend & PWA**: Next.js 14 on [Vercel](https://vercel.com)
- **Self-Hosted / VPS Alternative**: Single-command container deployment via `docker-compose.prod.yml`

---

## Architecture Overview

```
                                      ┌────────────────────────────────┐
                                      │         Vercel (Edge)          │
                                      │   Next.js 14 Frontend & PWA   │
                                      │   https://badminton.domain.com │
                                      └──────────────┬─────────────────┘
                                                     │
                                HTTPS REST Requests  │
                                                     ▼
                                      ┌────────────────────────────────┐
                                      │   Render / Railway / Docker    │
                                      │       FastAPI Backend API      │
                                      │    https://api.domain.com      │
                                      └──────┬──────────────────┬──────┘
                                             │                  │
                         SQLAlchemy (asyncpg)│                  │ Local Disk / S3
                                             ▼                  ▼
                           ┌──────────────────┐    ┌────────────────────┐
                           │ Supabase / Neon  │    │  Payment Proofs    │
                           │  PostgreSQL 16   │    │  /backend/uploads  │
                           └──────────────────┘    └────────────────────┘
```

---

## 1. Database Setup (Supabase or Neon PostgreSQL)

### Option A: Supabase
1. Create a new project in [Supabase Dashboard](https://supabase.com/dashboard).
2. Note your database credentials from **Project Settings** > **Database**:
   - Host: `db.<ref>.supabase.co`
   - Port: `5432` (Direct / Session mode for migrations) or `6543` (Transaction pooler)
   - User: `postgres`
   - Password: `[YOUR_SECURE_PASSWORD]`
3. Construct the async SQLAlchemy connection string:
   ```
   postgresql+asyncpg://postgres:[YOUR_PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres?ssl=require
   ```

### Option B: Neon Serverless PostgreSQL
1. Create a project in [Neon Console](https://console.neon.tech).
2. Copy the connection string from Dashboard (ensure pooled or direct mode).
3. Convert the connection URI to the `asyncpg` dialect:
   ```
   postgresql+asyncpg://[USER]:[PASSWORD]@[ENDPOINT].neon.tech/[DATABASE]?ssl=require
   ```

### Running Database Migrations in Production
Before starting the backend service, apply Alembic migrations and seed initial categories and sample data:

```bash
# In your backend directory or deploy job:
export DATABASE_URL="postgresql+asyncpg://<USER>:<PASSWORD>@<HOST>:5432/<DB>?ssl=require"

# Apply all database schema migrations
alembic upgrade head

# Seed organizer, demo tournament, and all 37 veteran age categories
python seed.py
```

> **Important**: Always use direct connection mode (`port 5432`) rather than transaction pooler mode (`port 6543`) when running `alembic upgrade head`, because DDL statements (such as `CREATE TABLE`, `ALTER TABLE`) require session-level locking.

---

## 2. Backend Deployment (Render or Railway)

### Environment Variables Checklist

Configure the following environment variables in your Render / Railway service settings:

| Variable | Description | Example / Recommended Value |
| :--- | :--- | :--- |
| `DATABASE_URL` | Async PostgreSQL connection string | `postgresql+asyncpg://user:pass@host:5432/db?ssl=require` |
| `SECRET_KEY` | 32+ character key for JWT token hashing | *(Generate via `openssl rand -hex 32`)* |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `https://badminton.yourdomain.com,https://your-vercel-app.vercel.app` |
| `RATE_LIMIT_LOGIN_PER_MINUTE` | Max login attempts per IP per minute | `10` |
| `RATE_LIMIT_REGISTER_PER_MINUTE` | Max registration submissions per IP per min | `20` |
| `MAX_UPLOAD_SIZE_MB` | Maximum allowed payment screenshot upload size | `10` |
| `PORT` | Listening port (set automatically by hosts) | `8000` |

### Deploying on Render

1. Create a **Web Service** connected to your repository.
2. Configure settings:
   - **Root Directory**: `backend`
   - **Runtime**: `Python 3` (or Docker)
   - **Build Command**: `pip install -r requirements.txt && alembic upgrade head && python seed.py`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 4`
   - **Health Check Path**: `/api/v1/health`
3. **Persistent Disk (Required for Screenshot Uploads)**:
   - Navigate to **Disks** in Render dashboard.
   - Click **Add Disk**:
     - Name: `uploads_data`
     - Mount Path: `/app/uploads` (or `uploads` relative to backend)
     - Size: `10 GB` (adjust as needed)

### Deploying on Railway

1. Click **New Project** > **Deploy from GitHub Repo**.
2. Select the `backend` folder as the root directory.
3. Railway automatically detects `backend/Dockerfile`.
4. Under **Volumes**, click **Add Volume**:
   - Mount path: `/app/uploads`
5. Under **Variables**, add all items from the Environment Variables Checklist above.
6. Under **Networking**, generate a public domain (e.g., `https://badminton-backend.up.railway.app`).

### Production Object Storage (Recommended for Scale)
For horizontal auto-scaling across multiple container instances, payment screenshots can be stored in **AWS S3** or **Cloudflare R2** rather than local disk. Set standard AWS credentials in environment variables if migrating from local disk to S3.

---

## 3. Frontend & PWA Deployment (Vercel)

### Deploying on Vercel

1. In [Vercel Dashboard](https://vercel.com/dashboard), click **Add New** > **Project**.
2. Import your Git repository.
3. Configure project settings:
   - **Framework Preset**: `Next.js`
   - **Root Directory**: `frontend`
   - **Build Command**: `next build`
   - **Output Directory**: `.next`
4. Add Environment Variables:
   - `NEXT_PUBLIC_API_URL`: Your deployed FastAPI backend URL, e.g. `https://badminton-api.onrender.com`
   - `INTERNAL_API_URL`: Same as `NEXT_PUBLIC_API_URL`
5. Click **Deploy**.

### Verifying PWA & Offline Support on Vercel
After deployment:
1. Open the deployed Vercel URL in Chrome or Safari on mobile.
2. Open Chrome DevTools > **Application** tab:
   - **Manifest**: Verify `manifest.json` loads name ("ShuttlePro"), short_name ("ShuttlePro"), icons (192x192 and 512x512), and theme colors.
   - **Service Workers**: Verify `sw.js` is registered and active.
3. On iOS / Android, test the "Add to Home Screen" prompt to ensure full-screen app experience.

---

## 4. Self-Hosted / Single-Server VPS Deployment (Docker Compose)

For deployment on a dedicated VPS (Ubuntu 22.04 / Debian 12 on DigitalOcean, Linode, AWS EC2, or Hetzner):

### 1. Prerequisites
Install Docker and Docker Compose plugin:
```bash
sudo apt update && sudo apt install -y docker.io docker-compose-plugin
sudo systemctl enable --now docker
```

### 2. Clone Repository & Setup Environment
```bash
git clone <YOUR_REPO_URL> badminton-platform
cd badminton-platform

# Copy and edit production environment variables
cp .env.production.example .env.production
nano .env.production
```

### 3. Launch the Stack
```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

### 4. Verify Stack Status
```bash
# Check container status
docker compose -f docker-compose.prod.yml ps

# Check backend health
curl http://localhost:8000/api/v1/health

# Tail logs
docker compose -f docker-compose.prod.yml logs -f backend
```

### 5. Nginx Reverse Proxy with Free SSL (Certbot)
Place this configuration in `/etc/nginx/sites-available/badminton`:

```nginx
# Frontend & PWA
server {
    server_name badminton.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}

# Backend API
server {
    server_name api.yourdomain.com;

    client_max_body_size 12M;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Enable and obtain SSL certificates:
```bash
sudo ln -s /etc/nginx/sites-available/badminton /etc/nginx/sites-enabled/
sudo certbot --nginx -d badminton.yourdomain.com -d api.yourdomain.com
```

---

## 5. Security & Maintenance Checklist

- [x] **SSL / HTTPS**: Enforced across all domains (Vercel automatic, Let's Encrypt for VPS).
- [x] **Rate Limiting**: Configured on `/api/v1/auth/login` (10 req/min) and `/api/v1/tournaments/{slug}/register` (20 req/min).
- [x] **File Upload Validation**: Screenshots restricted to `.jpg`, `.jpeg`, `.png`, `.webp`, `.pdf` with magic byte validation and sanitized filenames.
- [x] **Max Upload Size**: 10 MB limit enforced on backend and reverse proxy.
- [x] **CORS Origin Restriction**: Strict allowed origins configured in backend environment variables.
- [x] **Automated Database Backups**: Ensure daily automated backups are enabled in Supabase / Neon / VPS cron.
- [x] **JWT Expiry**: Admin tokens expire after 24 hours (configurable in `app/core/config.py`).
- [x] **Automated Test Suite**: Run `pytest backend/tests` in CI/CD pipeline before every production release.
