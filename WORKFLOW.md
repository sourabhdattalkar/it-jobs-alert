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

2. **Career Prep & Monetization Ecosystem (Planned Next Phases):**
   - **Student Web Portal** with **Google (Gmail) OAuth + Telegram Chat ID linking** (initially offered free to build student trust and daily habit before turning on subscriptions).
   - **Basic Plan (₹100/month):** Full job access + D1-cached **Role Roadmaps** (webpage with anti-copy & user watermark) + **MCQ Practice Exam Portal** + **Study Material / Cheat Sheets** + **1 tailored ATS-Friendly Resume per month**.
   - **Premium Plan (₹500):** Everything in Basic + **15–20 min 1-on-1 Industry Expert Call / Mock Interview** with real-time D1 slot locking and automated **Razorpay** payments (`T+2` consolidated merchant settlement).

---

## 2. System Architecture (End-to-End: Live + Planned Platform)

### 2.1 High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph S1["1. Daily Job Discovery (GitHub Actions · 7 runs/day) [LIVE]"]
        GHA["daily_jobs.yml (9 AM + 3 PM IST)"] --> PY["scripts/search_jobs.py"]
        CSVW["csv_batch_1..5.yml (10 AM - 2 PM IST, hourly)"] -->|"--csv-batch N"| PY
        CSVM["data/companies_csv_master.json (149 verified AHM/GNR companies)"] --> CSVW
        PY --> SRC["Sources: Company Career Pages + LinkedIn (f_E=1,2) + Unstop API"]
        SRC --> GEM1["Gemini Free Tier (gemini-3.5-flash-lite) Strict No-Guess Extractor"]
        GEM1 --> GUARD["Python Guards: City Separation + Non-IT/Exp Filter + Grounded URL/Email"]
        GUARD --> MD["daily_jobs/*.md (Merged per run, 7 Regions, All Gujarat Roll-up)"]
    end

    subgraph S2["2. Serverless Core — Cloudflare Worker (worker.js) [LIVE + EXPANDING]"]
        MD -->|"Raw GitHub + 60s Edge Cache"| CFW["it-jobs-gujarat-bot Worker"]
        TG["Telegram Bot @TrendingITjobsbot [LIVE]"] <-->|"Webhook POST / & /webhook"| CFW
        CFW -->|"protect_content: true + 429 Retry"| TG

        CFW --> AUTH["Auth & Role Router"]
        AUTH -->|"No Sign Up [LIVE]"| ADM["Partner / Owner Portal: /, /stats, /jobs-history"]
        AUTH -->|"Google OAuth + TG Link [PLANNED]"| STU["Student Prep Portal: /portal"]
    end

    subgraph S3["3. Student Learning & Monetization Modules [PLANNED PHASES 1–5]"]
        STU --> M_JOBS["7-City Verified Jobs + Today/Yesterday View"]
        STU --> M_ROAD["Cached Role Roadmaps (Anti-Copy Webpage + Watermark)"]
        STU --> M_ATS["ATS-Friendly Resume Builder (1/Month Cap, Upload -> PDF)"]
        STU --> M_MCQ["MCQ Exam Portal (Topic/Role Tests + Weak-Topic Score)"]
        STU --> M_STUDY["Study Material & Interview Cheat Sheets (Webpage)"]
        STU --> M_PAY["Paid Plans: Basic ₹100/mo | Premium ₹500 (1-on-1 Expert Slot)"]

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
| **Daily Multi-Source Job Pipeline** | ✅ **LIVE** | `.github/workflows/daily_jobs.yml` runs at **9:00 AM & 3:00 PM IST**. Fetches HTTP-200 company career pages (+ trainee/intern subpages), LinkedIn Entry/Intern jobs (`f_E=1,2` + full JD), and Unstop API. `gemini-3.5-flash-lite` extracts explicit 0–2 yr openings in chunks, Python guards re-check city / role / experience / URL / email, and results are **merged** into today's 7 city `.md` files on GitHub `main`. |
| **CSV Master Directory Batches** | ✅ **LIVE** | `csv_batch_1.yml` … `csv_batch_5.yml` run hourly **10 AM – 2 PM IST**, each scanning ~30 of the 149 student-collected Ahmedabad/Gandhinagar companies (`python scripts/search_jobs.py --csv-batch N`). Companies already listed today are skipped. |
| **City Separation & All Gujarat Roll-up** | ✅ **LIVE** | Ahmedabad and Gandhinagar never share a company on the same day. `gujarat_jobs_*.md` = Surat/Vadodara/Rajkot + all Ahmedabad + all Gandhinagar (dedup, cap 30), re-synced at the end of every run. |
| **24/7 Telegram Funnel Bot** | ✅ **LIVE** | Served via Webhook on Cloudflare Workers (`POST /`, `POST /webhook`). Displays 7-city menu, `Prev/Next` cards, official `Apply Now` URLs, `protect_content: true` anti-copy/forward, and multi-step `/feedback` (state in `BOT_KV`, records in D1). *No `/stats` or WhatsApp buttons visible to students.* |
| **Partner & Owner Portal (`/`, `/stats`, `/jobs-history`)** | ✅ **LIVE** | Private login portal on `/` (no public Sign Up) backed by `portal_users` (PBKDF2-SHA256 + HMAC-SHA256 cookie). Owners see full analytics, feedback, and student contacts; Brand Partners (`admin2026`, `disha.2026`) see date/search-filtered `/stats` (masked IDs, no feedback phone numbers) + date-wise `/jobs-history`. |
| **Student Login & Telegram-Gmail Linking (`/portal`)** | 📋 **Phase 1** | Separate from Partner/Admin login: Telegram `/portal` generates a one-time magic link tied to verified `telegram_chat_id`. Student signs in via **Google (Gmail) OAuth 2.0** → D1 `student_accounts` permanently links `1 Gmail + 1 Telegram Chat ID` (prevents multi-account abuse). Launched free during initial trust-building window. |
| **Profile-Matched Cached Roadmaps** | 📋 **Phase 1** | Clicking `🗺️ Roadmap` next to any job normalizes the profile (e.g., `ai_ml_trainee`, `python_dev`). **Cache hit in D1 `roadmaps` = instant `<50ms` response at `₹0` AI cost.** Cache miss = Gemini generates roadmap once from JD and stores it in D1 forever. Rendered as an **anti-copy webpage** (`user-select: none`, disabled shortcuts + student watermark) — **never exported as PDF**. |
| **ATS-Friendly Resume Builder (1/Month Cap)** | 📋 **Phase 2** | Student uploads existing resume (PDF text extracted client-side) + selects target job JD. D1 checks `ats_credits_left >= 1` for current 30-day cycle → Gemini (`gemini-3.5-flash-lite`) tailors real skills to JD keywords without hallucinating experience + runs ATS parseability checks (adapted from `ai-job-search-dev/ai-job-search`) → generates clean downloadable ATS PDF (`~₹0.38–₹0.65` AI cost per resume). |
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
| [scripts/search_jobs.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/search_jobs.py) | Multi-source daily job scraper + Gemini fresher extractor across 7 regions, `--csv-batch 1..5` mode, city/role/URL guards, All Gujarat roll-up |
| [scripts/discover_companies.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/discover_companies.py) | One-time converter: `data/companies_raw.csv` → verified `data/companies_csv_master.json` (AHM/GNR filter, HTTP-200 career page check, 5 batches) |
| [data/companies_csv_master.json](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/data/companies_csv_master.json) | 149 verified company career pages used by CSV batches (`data/companies_raw.csv` is gitignored — contains student/HR personal data) |
| [.github/workflows/daily_jobs.yml](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/.github/workflows/daily_jobs.yml) | Regular scan at 9:00 AM & 3:00 PM IST + manual trigger |
| `.github/workflows/csv_batch_1.yml` … `csv_batch_5.yml` | CSV directory batches at 10 AM, 11 AM, 12 PM, 1 PM, 2 PM IST + manual trigger |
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
   - `daily_jobs.yml` runs at **9:00 AM IST** (`30 3 * * *` UTC) and **3:00 PM IST** (`30 9 * * *` UTC); `csv_batch_1..5.yml` run at **10 AM, 11 AM, 12 PM, 1 PM, 2 PM IST** (`30 4..8 * * *` UTC). Each run merges new jobs into today's `daily_jobs/*.md` and pushes to `main` (`git pull --rebase` before push).
   - Cloudflare Worker automatically serves the newest files within ~60 seconds (no Worker redeploy required).
   - Manual trigger anytime via GitHub UI → Actions → pick workflow → **Run workflow**. When testing manually, run batches **one after another** (not in parallel) to avoid git push conflicts and Gemini `429` limits.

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
