# 🚀 IT Jobs India Bot & Career Prep Platform — Project Workflow & Architecture

> **Owner / Developer:** Sourabh Dattalkar (AI/ML Trainer | Python Developer)  
> **Live Bot:** `@TrendingITjobsbot` (Telegram)  
> **Live Worker & Portal:** `https://it-jobs-gujarat-bot.sourabhdattalkar.workers.dev/`  
> **Repository:** `sourabhdattalkar/it-jobs-alert` (branch `main`)

---

## 1. Complete Project Objective

Build a **24/7, zero-fixed-server-cost career ecosystem** for IT freshers, trainees, and early-career engineers (0–2 years experience) across major Indian tech hubs, structured around two stages:

1. **Free Growth & Engagement Funnel (Live Now):**
   - Verified daily fresher IT job alerts across **7 regions** (`Ahmedabad`, `Gandhinagar`, `All Gujarat`, `Pune`, `Bangalore`, `Hyderabad`, `Mumbai`) delivered via a 24/7 Telegram bot (`@TrendingITjobsbot`) running serverless on Cloudflare Workers.
   - Anti-copy / anti-forward protection (`protect_content: true`) so students engage directly inside the bot rather than bulk-forwarding lists to external groups.
   - Partner & Owner Web Portal (`/`, `/stats`, `/jobs-history`) backed by Cloudflare D1 for real-time analytics, brand-collaboration access, and date-wise job archives.

2. **Career Prep & Monetization Ecosystem (Planned Next Phases — Build Priority Order):**
   - **Student Homepage (`/`)** with **Google (Gmail) OAuth + Optional 1-Tap Telegram Deep Link** (built locally; waiting for full testing before deploy).
   - **Web Feature 1 (First):** **ATS-Friendly Resume Builder & Score Checker (`%`)** — upload **PDF or Word (`.docx`)** + *optional* JD (auto-analyzes resume even without JD) + ATS score percentage check + downloadable PDF (`1/month` credit).
   - **Web Feature 2 (Second):** **Profile-Matched Cached Role Roadmaps** (webpage with anti-copy & watermark).
   - **Basic Plan (₹100/month):** Full job access + ATS Resume (`1/mo`) + **Role Roadmaps** + **MCQ Practice Exam Portal** + **Study Material / Cheat Sheets**.
   - **Premium Plan (₹500):** Everything in Basic + **15–20 min 1-on-1 Industry Expert Call / Mock Interview** with real-time D1 slot locking and automated **Razorpay** payments (`T+2` consolidated merchant settlement).

---

## 2. System Architecture (End-to-End: Live + Planned Platform)

### 2.1 High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph S1["1. Daily Job Discovery (GitHub Actions · 9:00 AM IST) [LIVE]"]
        GHA["daily_jobs.yml Cron / Manual"] --> PY["scripts/search_jobs.py"]
        PY --> SRC["Sources: Company Career Pages + LinkedIn (f_E=1,2) + Unstop API"]
        SRC --> GEM1["Gemini Free Tier (gemini-3.5-flash-lite) Strict No-Guess Extractor"]
        GEM1 --> MD["daily_jobs/*.md (7 Regions Committed to GitHub main)"]
    end

    subgraph S2["2. Serverless Core — Cloudflare Worker (worker.js) [LIVE + EXPANDING]"]
        MD -->|"Raw GitHub + 60s Edge Cache"| CFW["it-jobs-gujarat-bot Worker"]
        TG["Telegram Bot @TrendingITjobsbot [LIVE]"] <-->|"Webhook POST / & /webhook"| CFW
        CFW -->|"protect_content: true + 429 Retry"| TG

        CFW --> AUTH["Auth & Role Router"]
        AUTH -->|"Secret Admin URL (ADMIN_PORTAL_PATH)"| ADM["Partner / Owner Portal: /stats, /jobs-history"]
        AUTH -->|"Google OAuth + Optional 1-Tap TG Deep Link"| STU["Student Homepage: /, /student, /portal"]
    end

    subgraph S3["3. Student Learning & Monetization Modules [PRIORITY ORDER]"]
        STU --> M_ATS["1. ATS Resume Builder + Score % (PDF/DOCX, Optional JD, 1/Mo)"]
        STU --> M_ROAD["2. Cached Role Roadmaps (Anti-Copy Webpage + Watermark)"]
        STU --> M_MCQ["3. MCQ Exam Portal (Topic/Role Tests + Weak-Topic Score)"]
        STU --> M_STUDY["4. Study Material & Interview Cheat Sheets (Webpage)"]
        STU --> M_JOBS["7-City Verified Jobs + Today/Yesterday View"]
        STU --> M_PAY["5. Paid Plans: Basic ₹100/mo | Premium ₹500 (1-on-1 Expert Slot)"]

        M_ROAD -->|"Cache Miss Only"| GEM2["Gemini AI (1-Time Generation -> Saved in D1)"]
        M_ATS -->|"Uses 1 Monthly Credit (~₹0.38/resume)"| GEM2
        M_PAY <-->|"HMAC-SHA256 Webhook (T+2 Settlement)"| RZP["Razorpay Gateway (Test -> Live)"]
    end

    subgraph S4["4. Storage Layer — Cloudflare D1 + KV"]
        CFW <--> D1[("Cloudflare D1: it-jobs-bot-db")]
        CFW <--> KV[("Cloudflare KV: BOT_KV (Feedback Session State)")]
        D1 --- T_LIVE["LIVE Tables: users, daily_stats, daily_users, daily_actions, feedback, portal_users"]
        D1 --- T_PLAN["PLANNED Tables: student_accounts, roadmaps, mcq_questions, mcq_attempts, study_materials, expert_slots, payments"]
    end
```

---

### 2.2 Module-by-Module Architecture & Data Flows

| Layer / Module | Status | How It Works |
|---|---|---|
| **Daily Multi-Source Job Pipeline** | ✅ **LIVE** | Runs at 9:00 AM IST via `.github/workflows/daily_jobs.yml`. Fetches HTTP-200 company career pages (+ trainee/intern subpages), LinkedIn Entry/Intern jobs (`f_E=1,2` + full JD), and Unstop API. `gemini-3.5-flash-lite` extracts explicit 0–2 yr openings in chunks and commits 7 city `.md` files to GitHub `main`. |
| **24/7 Telegram Funnel Bot** | ✅ **LIVE** | Served via Webhook on Cloudflare Workers (`POST /`, `POST /webhook`). Displays 7-city menu, `Prev/Next` cards, official `Apply Now` URLs, `protect_content: true` anti-copy/forward, and multi-step `/feedback` (state in `BOT_KV`, records in D1). *No `/stats` or WhatsApp buttons visible to students.* |
| **Partner & Owner Portal (`ADMIN_PORTAL_PATH`, `/stats`, `/jobs-history`)** | ✅ **LIVE** *(Hardening Local)* | Login moved to secret hard-to-guess URL (`env.ADMIN_PORTAL_PATH`); unauthenticated `/stats`, `/jobs-history`, `/login` return `404`. Backed by `portal_users` (PBKDF2-SHA256 + HMAC-SHA256 cookie) with strict owner vs partner privacy isolation. |
| **Student Homepage, Gmail Sign-Up & 1-Tap TG Link (`/`)** | 🔧 **Phase 1 (Local UI Ready)** | Naukri-inspired Student Homepage at `/` (`/student`, `/portal`) with **Google (Gmail) OAuth 2.0** (`student_accounts` table in D1). Inside dashboard, optional **1-Tap Telegram Deep Link** (`t.me/TrendingITjobsbot?start=link_<token>`) captures verified `telegram_chat_id` on bot `Start` click (`1 Gmail = 1 Telegram ID`). |
| **ATS-Friendly Resume Builder & Score % (`1/Month Cap`)** | 📋 **Phase 1 (Web Feature #1)** | Student uploads **PDF or Word (`.docx`)** resume + **optional Job Description (JD)**. If JD is given → tailors to JD; if **no JD** → AI auto-analyzes uploaded resume and upgrades it into an ATS-friendly format without hallucinating skills. Includes **ATS Friendly Check + Score (`%`)** view + downloadable PDF (`~₹0.38–₹0.65` AI cost per resume). |
| **Profile-Matched Cached Roadmaps** | 📋 **Phase 2 (Web Feature #2)** | Clicking `🗺️ Roadmap` normalizes the profile (e.g., `ai_ml_trainee`, `python_dev`). **Cache hit in D1 `roadmaps` = instant `<50ms` response at `₹0` AI cost.** Cache miss = Gemini generates roadmap once from JD and stores it in D1 forever. Rendered as an **anti-copy webpage** (`user-select: none`, disabled shortcuts + student watermark) — **never exported as PDF**. |
| **MCQ Practice & Mock Exam Portal** | 📋 **Phase 3** | Topic- & role-wise MCQs (Python, SQL, AI/ML, React, Java, QA, Aptitude) generated/curated **once** and cached in D1 `mcq_questions` (`₹0` recurring AI cost, 5M free D1 reads/day). Student scores & weak topics stored in `mcq_attempts` to recommend next Roadmap/Notes. |
| **Study Material & Cheat Sheets** | 📋 **Phase 4** | Concise trainer-curated + cached topic notes and top interview Q&A stored in D1 `study_materials`, served in the same anti-copy watermarked webpage reader. |
| **Monetization: Basic (₹100/mo) & Premium (₹500)** | 📋 **Phase 5** | **Basic (₹100/mo):** Unlocks Roadmaps + MCQs + Study Material + 1 ATS Resume/month (with Day 28/30 Telegram & Web renewal reminders). **Premium (₹500):** Everything in Basic + **15–20 min 1-on-1 Industry Expert Call** booked via D1 `expert_slots` real-time atomic slot locking (`available → held → booked` to prevent double-booking). **Razorpay** handles UPI/Card checkout (`HMAC-SHA256` webhook activation, no 20/day personal UPI cap, `T+2` batch bank settlement). |

---

## 3. Repository File Map

| Path | Role |
|---|---|
| [cloudflare-worker/worker.js](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/cloudflare-worker/worker.js) | Main 24/7 Telegram webhook bot, auth portal, `/stats`, and `/jobs-history` UI |
| [cloudflare-worker/wrangler.jsonc](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/cloudflare-worker/wrangler.jsonc) | Worker configuration (`BOT_KV`, `DB`, env vars, observability) |
| [cloudflare-worker/schema.sql](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/cloudflare-worker/schema.sql) | Cloudflare D1 schema (`users`, `daily_stats`, `daily_users`, `daily_actions`, `feedback`, `portal_users`) |
| [scripts/search_jobs.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/search_jobs.py) | Multi-source daily job scraper + Gemini fresher extractor across 7 regions |
| [.github/workflows/daily_jobs.yml](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/.github/workflows/daily_jobs.yml) | Daily 9:00 AM IST automated GitHub Actions cron + manual trigger |
| [requirements.txt](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/requirements.txt) | Python dependencies (`google-genai`, `requests`, `python-dateutil`) |
| [scripts/admin_stats.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/admin_stats.py) | Laptop CLI viewer for `/admin/stats` or local JSON stats |
| [scripts/post_jobs.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/post_jobs.py) | WhatsApp `.txt` exporter & legacy Telegram poster |
| [scripts/telegram_bot.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/telegram_bot.py) | Local polling backup bot (superseded by 24/7 Cloudflare Worker) |
| [scripts/activate_24x7_cloud.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/activate_24x7_cloud.py) | One-time secret uploader & Telegram webhook registration helper |
| `daily_jobs/*.md` | Date-wise archived job files per city (`jobs_`, `gandhinagar_jobs_`, `gujarat_jobs_`, `pune_jobs_`, `bangalore_jobs_`, `hyderabad_jobs_`, `mumbai_jobs_`) |
| `open_stats.bat` / `view_stats.bat` / `export_whatsapp.bat` / `publish_to_cloud.bat` | Local Windows admin shortcuts (`open_stats.bat` & `telegram_config.json` are gitignored) |

---

## 4. Operational & Deployment Workflow

1. **Daily Job Updates (Zero Manual Work):**
   - `.github/workflows/daily_jobs.yml` runs automatically once per morning (`cron: "30 3 * * *"` UTC = 9:00 AM IST), executes `python scripts/search_jobs.py`, and pushes updated `daily_jobs/*.md` files to `main`.
   - Cloudflare Worker automatically serves the newest files within ~60 seconds (no Worker redeploy required).
   - Manual trigger anytime via GitHub UI → Actions → **🚨 Daily IT Jobs Ahmedabad Alert** → **Run workflow**.

2. **Updating Bot / Web Portal Code:**
   - Edit `cloudflare-worker/worker.js` locally.
   - Validate bundle & config without deploying: `cd cloudflare-worker && npx wrangler deploy --dry-run`.
   - Deploy live (zero-downtime atomic switch): `npx wrangler deploy`.
   - Commit and push changes to GitHub `main` (always `git pull --rebase origin main` before pushing since GitHub Actions also commits daily job files to `main`).
   - **Current Policy:** Keep Telegram bot behavior frozen until new features are tested and explicitly confirmed by the owner.

3. **Adding New Brand Partner / Admin Logins:**
   - Call `POST /admin/portal-users` with `Authorization: Bearer <ADMIN_KEY>` and JSON `{ "username": "...", "password": "...", "role": "partner", "label": "..." }`.
   - Passwords are stored salted with PBKDF2-SHA256 (100,000 iterations) in D1 `portal_users`.

4. **Future Reference Bookmark (For ATS & Interview Prep Phase):**
   - `https://github.com/ai-job-search-dev/ai-job-search` (MIT) — adapt its `pypdf` ATS parseability check, strict JD-to-CV tailoring prompt rules, and structured interview prep workflow into Python/Worker when building Basic (₹100) and Premium (₹500) prep features.
