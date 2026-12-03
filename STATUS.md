# 📊 IT Jobs India Bot & Career Prep Platform — Project Status

**Last Updated:** 2026-12-03 (6:50 PM IST)  
**Live Worker URL:** `https://it-jobs-gujarat-bot.sourabhdattalkar.workers.dev/`  
**Active Deployment:** Cloudflare Worker Version `dae53efc-d203-4504-908c-060a325b0d6c` | GitHub `main` (`a35d1c6` + web portal live)  
**Bot Freeze Rule:** 🛑 **Active** — Do not modify live Telegram bot behavior until user tests and confirms new changes.

---

## 1. ✅ Completed & Live Features

### A. 24/7 Serverless Telegram Bot (`@TrendingITjobsbot`)
- [x] Deployed 24/7 on Cloudflare Workers (`it-jobs-gujarat-bot`) — works when laptop is OFF.
- [x] Telegram Webhook active (`POST /` and `POST /webhook`) with `WEBHOOK_SECRET` verification.
- [x] **7-Region Coverage** on Main Menu & commands:
  - `/jobs` (`Ahmedabad`), `/gnrjobs` (`Gandhinagar`), `/gujobs` (`All Gujarat`), `/punejobs` (`Pune`), `/blrjobs` (`Bangalore`), `/hydjobs` (`Hyderabad`), `/mumjobs` (`Mumbai`).
- [x] Interactive job cards with `Prev` / `Next` pagination and official `Apply Now` links.
- [x] **Removed** `/all` and `/today` bulk-summary options to keep users engaged inside interactive cards.
- [x] **Anti-copy / anti-forward protection** (`protect_content: true` on all student-facing messages; `protect_content: false` on admin feedback alerts).
- [x] `429 Too Many Requests` auto-retry (`retry_after` up to 3 attempts) in `tgApi()`.
- [x] Signature footer on every bot message (`Developed by Sourabh Dattalkar | AI/ML Trainer | Python Developer`).
- [x] Multi-step `/feedback` flow (Name → 10-digit Mobile → Message) saved to D1 + instant Telegram alert to admin; `/stats` and WhatsApp export remain hidden from students.

### B. Automated Multi-Source Job Search Pipeline
- [x] Upgraded [scripts/search_jobs.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/search_jobs.py) to current `google-genai` SDK (`gemini-3.5-flash-lite` primary with `gemini-3.5-flash` & `gemini-3.8-flash` fallback, free-tier compatible).
- [x] **3 Live HTTP-200 Sources:**
  1. Curated Official Company Career Pages (+ automatic trainee/intern subpage follow, nav/footer stripped)
  2. LinkedIn Public Jobs API (`f_E=1,2` Entry Level & Internship, `f_TPR=r604800` Past 7 Days + full Job Description verification + `429` retry delay)
  3. Unstop Public API (Freshers / Internships with `min_experience <= 0`)
- [x] Strict NO-GUESSING JSON extraction prompt (excludes 1+/2+ yr roles and generic company descriptions without real fresher openings).
- [x] **7 Scheduled GitHub Actions Workflows per day** (all `workflow_dispatch` enabled for manual runs):

  | Time (IST) | Workflow | What it scans |
  |---|---|---|
  | 9:00 AM | `daily_jobs.yml` | Regular multi-source scan, all 7 regions |
  | 10:00 AM | `csv_batch_1.yml` | CSV Master Directory Batch 1/5 (AHM + GNR) |
  | 11:00 AM | `csv_batch_2.yml` | Batch 2/5 |
  | 12:00 PM | `csv_batch_3.yml` | Batch 3/5 |
  | 1:00 PM | `csv_batch_4.yml` | Batch 4/5 |
  | 2:00 PM | `csv_batch_5.yml` | Batch 5/5 |
  | 3:00 PM | `daily_jobs.yml` | Regular multi-source scan (2nd run) |

- [x] **CSV Master Company Directory:** [scripts/discover_companies.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/discover_companies.py) converted the student-collected company list into [data/companies_csv_master.json](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/data/companies_csv_master.json): **149 HTTP-200 verified career pages** (135 Ahmedabad, 14 Gandhinagar) split into 5 balanced batches. Raw file `data/companies_raw.csv` (student names / HR phones) is **gitignored**.
- [x] **Merge instead of overwrite:** Every run merges new jobs into today's file (`merge_and_save_jobs()`), so hourly batches keep adding without losing earlier jobs.
- [x] **Ahmedabad vs Gandhinagar Separation:** `is_location_allowed_for_scope()` blocks Gandhinagar-only jobs from Ahmedabad file and vice versa (highway names like `Sarkhej - Gandhinagar Hwy` handled); same company never appears in both twin-city files on the same day.
- [x] **All Gujarat Roll-up:** `sync_all_gujarat_rollup()` makes `gujarat_jobs_*.md` = Surat / Vadodara / Rajkot / rest-of-Gujarat **+ all Ahmedabad + all Gandhinagar** jobs (deduplicated, cap 30). Dedicated Surat / Vadodara / Rajkot company list + LinkedIn & Unstop city searches.
- [x] **Anti-Fake Guards (added after 2026-12-03 live audit of all 32 URLs):**
  - `is_role_and_exp_valid()` rejects non-IT roles (Sales, SDR, BDR, BDE, Client Service, Recruiter, Industrial Engineer) and `1+ years` minimum-experience roles in code, not just in the prompt.
  - Apply URL must exist in the live fetched records; any email not found verbatim on the live page is blanked automatically.
  - Audit removed 6 wrong entries (HorizonCore `1–4 yrs` PHP, Technostacks / Arihant / Shaligram sales, AIS client service, Analog Devices industrial) and 3 unverified emails.

### C. Database & Web Analytics Portal
- [x] Migrated stats & feedback from KV (`1k writes/day` limit) to **Cloudflare D1** (`it-jobs-bot-db`, `100k writes/day` & `5M reads/day` free); historical KV stats migrated seamlessly.
- [x] **Partner & Admin Login Portal** on root `/` (`GET /`, `POST /login`, `GET /logout`):
  - No public Sign Up (`role`-based cookie session via HMAC-SHA256; PBKDF2-SHA256 passwords in D1 `portal_users`).
  - Owner endpoint `POST /admin/portal-users` for provisioning separate partner logins.
  - Brand collaboration partner accounts active: `admin2026`, `disha.2026`.
- [x] **Optimized `/stats` Dashboard:**
  - Date filter (`All Dates` or specific date + clickable dates), Search (`name`/`username`), Activity filter (`All`, `2+`, `5+`), Sort (`Recent` / `Most Active`), Pagination (`Top 25`, `50`, `All`), Feature & City Traction chips, and optional 10s Auto-Refresh.
  - Privacy isolation: `partner` sees masked Chat IDs and no Feedback/Mobile numbers; `owner` sees full details.
- [x] **Date-wise Jobs History (`/jobs-history` & `/job-history`):**
  - Filterable by Date & all 7 Regions, showing Company, Location, Roles, Type, Clickable Apply Links, and `🆕 New` vs `🔁 Repeated` company tags.
- [x] **Fluid Responsive CSS** (`COMMON_DASHBOARD_CSS`) verified across mobile (320px+) and desktop screen sizes.

---

## 2. ⏸️ On Hold / Deferred (Waiting for Owner Confirmation)

- [ ] **Today Jobs vs Yesterday Jobs Toggle (All 7 Cities)**
  - Planned bot enhancement: add Main Menu switch (`Today's Jobs` / `Yesterday's Jobs`) and 1-tap toggle inside job cards reading the previous date's file from GitHub `daily_jobs/`.
  - *Status:* Discussed & designed; **held back intentionally** until user tests current system and confirms bot changes.
- [ ] **Paid-quality filter decision (owner to confirm):** Whether to also exclude Digital Marketing / SEO / Social Media internships, unpaid internships (e.g. Hir Infotech "Skills-Building (Unpaid)"), and IT-training-academy listings before launching paid plans.

---

## 3. 📋 Remaining Roadmap (Future Development Phases)

### Phase 1 — Student Homepage, Gmail + 1-Tap Telegram Deep Link & ATS-Friendly Resume + Score % (First Web Feature)
- [x] **Live Deployed (`dae53efc`):** Naukri-inspired Student Homepage on `/` (`/student`, `/portal`) with **Continue with Google (Gmail)** OAuth (`GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` set in Cloudflare Secrets), `student_accounts` table in remote D1, and Partner/Admin login moved to secret Cloudflare Worker var `ADMIN_PORTAL_PATH` (unauthenticated `/stats`, `/jobs-history`, `/login` return `404`).
- [ ] Test real Gmail sign-in end-to-end on the live URL (`/`).
- [ ] Add **1-Tap Telegram Deep Link** inside Student Dashboard (`https://t.me/TrendingITjobsbot?start=link_<token>`) → clicking opens Telegram & pressing **Start** passes verified `telegram_chat_id` back to D1 (`1 Gmail = 1 Telegram ID`; kept optional for non-Telegram students). *(Also supports `/portal` from Telegram → Web).*
- [ ] **FIRST Core Student Feature — ATS-Friendly Resume Builder & ATS Score Checker (1/Month Cap):**
  - Track monthly `ats_credits` and cycle reset dates per student in D1.
  - Student uploads **PDF or Word (`.docx`)** resume + **optional Job Description (JD)** (`JD NOT compulsory`).
  - If JD is given → tailor resume to JD keywords; if **NO JD** is given → AI analyzes the uploaded resume automatically (role/skills/formatting) and upgrades it into an ATS-friendly resume without hallucinating experience.
  - Provide **ATS Friendly Check + ATS Percentage Score (`%`)** breakdown + clean downloadable ATS PDF (parseability validation adapted from `https://github.com/ai-job-search-dev/ai-job-search`, `~₹0.38–₹0.65` AI cost per tailored resume on `gemini-3.5-flash-lite`).

### Phase 2 — Profile-Matched Role Roadmaps (Second Web Feature)
- [ ] Add `roadmaps` table in D1:
  - Profile-matched lookup: reuse cached roadmap instantly (`₹0` AI cost) when profile matches; generate once via Gemini from JD & cache in D1 when a new profile appears.
  - Render as interactive **anti-copy webpage** (`user-select: none`, disabled context menu/shortcuts, student username/email watermark) — **no PDF export for roadmaps**.

### Phase 3 — MCQ Practice & Mock Exam Portal
- [ ] Add `mcq_questions` and `mcq_attempts` tables in D1.
- [ ] Generate/curate role- & topic-wise MCQs once (Python, SQL, AI/ML, React, Java, QA, Aptitude) and cache in D1 (`₹0` recurring AI cost).
- [ ] Interactive mobile-friendly quiz UI with instant scoring, answer explanations, and weak-topic feedback linked back to Roadmaps.

### Phase 4 — Study Material & Interview Cheat Sheets
- [ ] Add `study_materials` table in D1 for concise trainer-curated + cached topic notes and top interview Q&A displayed in anti-copy webpage format.

### Phase 5 — Monetization (Basic ₹100/mo & Premium ₹500) + Razorpay
- [ ] Switch Razorpay from **Test Mode (`rzp_test_...`)** to **Live Mode (`rzp_live_...`)** after KYC approval (supporting `T+2` consolidated bank settlements without personal 20/day UPI limits).
- [ ] Add automated trial/subscription expiry tracking + Day 28/30 Telegram & Web renewal reminders (`₹100/month Basic Plan`).
- [ ] Add **Premium Plan (₹500):** Basic + **15–20 min 1-on-1 Industry Expert Call / Mock Interview** with D1 availability schedule & real-time slot locking (preventing double-booking).
- [ ] Add `🎯 Get Expert Help to Qualify` button below every job card (after owner approval to unfreeze bot edits).
