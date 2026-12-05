# 📊 IT Jobs India Bot & Career Prep Platform — Project Status

**Last Updated:** 2026-12-05 (12:55 PM IST)  
**Live Worker URL:** `https://it-jobs-gujarat-bot.sourabhdattalkar.workers.dev/`  
**Active Deployment:** Cloudflare Worker Version `305db519-ceff-4ce4-974e-27652b738e68` | GitHub `main` (Always-Light White/Navy UI, Pre-Apply Skill Gate & 20-Q Quiz API on `/jobs`, `/learn` 8 Techs × 3 Levels with Pyodide Python 3 + 3-Unit Stepper, Interactive `/playground` HTML/SQL/Python Sandbox, Learn-to-Earn Bonus ATS Credit `POST /api/xp/redeem-credit`, 1,200 Tech MCQs + 372 Deep Study Pages across 4 Roadmaps)  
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
- [x] **Live Deployed (`fdeb2548`):** Naukri-inspired Student Homepage on `/` (`/student`, `/portal`) with **Continue with Google (Gmail)** OAuth (`GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` set in Cloudflare Secrets), `student_accounts` + `ats_history` tables in remote D1, and Partner/Admin login moved to secret Cloudflare Worker var `ADMIN_PORTAL_PATH` (unauthenticated `/stats`, `/jobs-history`, `/login` return `404`).
- [x] **Live Deployed (`fdeb2548`):** Owner-only **🎓 Student Accounts** section inside `/stats` showing Gmail, Telegram verification status (`chat_id` + `@username`), preferred city, ATS credits, joined/last-login timestamps.
- [x] **Live Deployed (`fdeb2548`):** **1-Tap Telegram Deep Link** inside Student Dashboard (`GET /student/telegram-link` -> `t.me/TrendingITjobsbot?start=link_<code>` -> `/start link_` handler in `handleMessage()`) with strict `1 Telegram Chat ID = 1 Gmail` anti-duplicate protection.
- [x] **Live Deployed (`fdeb2548`):** **ATS-Friendly Resume Builder & Score Checker (`1/Month Cap`):**
  - Client-side browser extraction for **PDF (`.pdf`) & Word (`.docx`)** (zero server resume storage) + **optional Job Description (JD)**.
  - **Free ATS Score % Checker** (`/student/ats-check`) with 5-metric breakdown & missing keywords (`0` credits spent).
  - **AI ATS Optimizer & 4-Template Selectable PDF Export** (`/student/ats-resume` + `Classic Campus`, `Modern Tech`, `Project-First`, `Compact One-Pager` + `jsPDF` selectable vector PDF).
- [x] `GEMINI_API_KEY` added to Cloudflare Worker secrets and full Gmail + Telegram + ATS Resume flow verified end-to-end by owner!
- [x] **Owner `+1` Credit Action (`POST /admin/student-credit`):** One-click credit top-up button next to each student inside Owner `/stats`.
- [x] **Privacy-First PDF Download Notice (`cdfedc9`):** Warning banner above `Download Selectable ATS PDF` reminding students to save their PDF locally because zero resume text/files are stored on servers.
- [x] **Topbar Account Dropdown Menu & `/account` Hub (`d1c20966`):** Replaced bare `Sign out` pill across `/`, `/roadmaps`, `/roadmaps?role=...`, and `/account` with an accessible Account Dropdown Menu (`👤 My Profile`, `💳 Credits & Usage` with live credit badge & `ats_history` log, `⚙️ Settings & Privacy` with full account erase across `student_accounts` + `ats_history` + `roadmap_progress`, and `🚪 Sign out`).
- [x] **Workspace UI, Full-Width White/Navy Design & New Student Tools (`f8264327`):**
  - Switched palette to crisp **Pure White (`#ffffff`) + Soft Ice Light (`#f8fafc`) + Deep Navy Blue (`#0f2952`)** with **100% edge-to-edge full-viewport workspace** (`268px` sticky sidebar + fluid main grid) across `/`, `/jobs`, `/roadmaps`, `/interview-prep`, and `/account`.
  - **`GET /jobs` Live Fresher Jobs + Per-Job Resume Fit % Engine:** Pulls live curated openings across all 7 regions, scores every job card locally against student's resume (`XX% Fit`, matched/missing skills), and provides **1-click `Tailor Resume`** pre-filling `?jd=&company=` into ATS Studio + `Try Sample Resume`.
  - **`GET /interview-prep` Active Recall Flashcards:** Serves curated HR/STAR & technical Q&A cards synced with D1 `topic_lessons`, revealable model answers, and local mastery tracking.
  - **Pre-Login 3-Tab Showcase:** Interactive tabs (`Per-Job ATS Tailor`, `Live City Jobs & Fit %`, `17 Roadmaps & Interview Prep`) with live ATS score boost demo.

- [x] **Workspace UI Polish (`3488cbf3`):** Sleek dashed Navy/Ice Upload Dropzone (`#resume-dropzone`) with `PDF`/`DOCX` pills & drag-and-drop support, crisp hairline section headers, solid `#0a2463` icon badges, accessible `nav[aria-label="Breadcrumb"]` trails, unified `.app-shell` on `/roadmaps?role=` and `/roadmaps/learn`, and `>=44px` 375px mobile touch targets (0 horizontal overflow).

### Phase 2 — Profile-Matched Role Roadmaps (Second Web Feature — ✅ LIVE)
- [x] **Live Deployed (`99bab2c8`):** `roadmaps` + `roadmap_progress` tables created & seeded on remote D1 with **17 complete 2026-updated Career Roadmaps** (SQL added to all backend/data/QA tracks; AI Engineer now covers LangChain, LangGraph, MCP, n8n/Make automation, RAG & PyTorch; new Java Spring Boot, .NET and DevOps tracks) (10 rich profiles parsed from private `data_science_career_roadmap.docx` + 4 IT fresher profiles: *Full Stack React/Node, Flutter Mobile, QA Automation, UI/UX*) — raw `.docx`/`.md` content files gitignored so proprietary IP stays off public GitHub.
- [x] **Modern Bento-Card Roadmap Hub (`/roadmaps`) & Interactive Reader (`/roadmaps?role=<slug>`):**
  - Category filter pills (`All`, `Beginner`, `Data & AI`, `Web & Mobile`, `Cloud & Data Eng`), custom IT role AI generator with D1 cache-first lookup (`₹0` repeat AI cost), animated `<details>` phase cards, and per-student D1-synced topic checkboxes (`X% Mastered` progress bar).
- [x] **5-Layer Anti-Copy & Personal Watermark Shield:** CSS `user-select: none`, clipboard/right-click/drag blockers, keyboard shortcut lock (`Ctrl+C/A/S/P/U`, `F12`, `Ctrl+Shift+I/J/C`), `@media print` lock screen, and diagonal repeating SVG watermark (`student Gmail + Telegram ID`).

### Phase 3 — W3Schools-Inspired XP, Pre-Apply Quiz Gate, Tech Learning Hub & Leaderboard (✅ LIVE)
- [x] **1,200-Question Original MCQ Bank (`mcq_bank` + `tech_progress` D1 Tables, [build_tech_mcqs.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/build_tech_mcqs.py)):** **8 Core Technologies** (`python`, `sql`, `javascript`, `react`, `java`, `html-css`, `excel-powerbi`, `qa-testing`) × **3 Levels** (`50 Beginner + 50 Intermediate + 50 Advanced` = **150 MCQs/tech**).
- [x] **Pre-Apply Skill Test Flow on `/jobs` (`33ba0e3c`):** Every job card extracts required tech skills (`extractJobTechSlugs`), shows qualification badges, and opens native `<dialog id="pre-apply-dialog">` (*"Do you want to test your skills before applying?"*) with **20 random MCQs drawn from the 50-question level pool** (`POST /api/tech-quiz/start` & server-graded `POST /api/tech-quiz/submit`) plus optional `"Skip & Apply Directly"`.
- [x] **Technology-Wise 3-Level Interactive Learning Hub (`GET /learn`, [tech_learn.js](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/cloudflare-worker/tech_learn.js)):** **24 interactive modules (8 techs × 3 levels)** featuring W3Schools-style accessible **3-Unit Tabbed Stepper** (`focusgroup="tablist nomemory"`, `hidden="until-found"`, `beforematch`, CSS anchor underline) for **Unit 1: Concepts → Unit 2: Micro Check → Unit 3: Code Lab → Quiz**, with real browser execution across `<iframe sandbox="allow-scripts">` (HTML/CSS/JS), `sql.js` WebAssembly (SQLite), and **Pyodide `v0.27.2` WebAssembly (Python 3)** at ₹0 server cost.
- [x] **Standalone Multi-Language Live Code Playground (`GET /playground`, `305db519`):** Accessible via `🧪 Playground` in the student workspace sidebar with 3 W3Schools-inspired editor tabs (**HTML / CSS / JS** in sandboxed iframe, **SQLite `sql.js`** pre-loaded with IT jobs/student sample tables, and **Python 3 `Pyodide v0.27.2`**), dark syntax surface (`color-scheme: only dark; background:#0b1220`) over Always-Light `#ffffff` + Navy `#0a2463` chrome.
- [x] **Learn-to-Earn Bonus ATS Credit (`POST /api/xp/redeem-credit`, `305db519`):** Students with **`>= 250 Total XP`** and **`>= 1 Passed Quiz`** can claim **+1 Bonus ATS Credit** (max 1 bonus credit per calendar month IST, atomic D1 `xp_events` claim guard) surfaced on `/`, `/leaderboard`, and `/account?tab=credits` **without deducting Total XP or hurting Weekly/All-Time Leaderboard rank**.
- [x] **`student_xp`, `xp_events` & `mcq_attempts` D1 Tables + Anti-Farm Idempotency (`3488cbf3`):** Deterministic `event_key` guards block refresh-farming while awarding XP for lesson reading (`+10 XP`), roadmap completion (`+15 XP`), tech/topic quizzes (`+25 XP` pass / `+10 XP` 100% bonus), Weekly Challenges (`+30 XP`), job resume tailoring (`+20 XP`, max 3/day IST), and IST streaks.
- [x] **Privacy-First Leaderboard (`GET /leaderboard`):** Weekly (IST Monday reset) & All-Time cohorts with City filter and `FirstName L.` vs `Learner #<id>` opt-in masking (strictly zero email/phone leakage).

### Phase 4 — Study Material & Interview Cheat Sheets
- [x] **4 Career Roadmaps Complete (`124` Topics = `372` Paginated Study Pages in Remote D1 `topic_lessons`):**
  - **Python Developer (`85530adc`):** **40 topics (`p0_t0`–`p7_t47` across Phases 1–8) = 120 study pages**.
  - **Data Analyst:** **31 topics (`p0_t0`–`p6_t34` across Phases 1–7) = 93 study pages** (`97` runtime-executed code labs + `28` AST-verified external-lib labs, [build_roadmap_lessons.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/build_roadmap_lessons.py)).
  - **AI & ML Engineer (`305db519`):** **32 topics (Phases 1–7) = 96 study pages** covering ML math, PyTorch, Transformers, RAG, Agents, MCP & MLOps (`94` live-executed + `66` AST-verified labs, [build_ai_ml_lessons.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/build_ai_ml_lessons.py)).
  - **Full Stack Developer — React + Node (`305db519`):** **21 topics (Phases 1–6) = 63 study pages** covering HTML/CSS, JS/TS, React, Next.js, Node/Express & PostgreSQL/Prisma (`71` Node-executed + `5` TypeScript + `8` SQLite-executed labs, [build_fullstack_lessons.py](file:///d:/ai%20test%20jg%20new%20local/auto%20task%20jobs%20req/scripts/build_fullstack_lessons.py)).
- [ ] Expand deep 3-page study material to remaining 13 career tracks (`django-developer`, `data-scientist`, `genai-llm-developer`, `deep-learning-engineer`, `nlp-engineer`, `mlops-engineer`, `data-engineer`, `flutter-mobile-developer`, `qa-software-testing`, `ui-ux-product-designer`, `java-spring-boot-developer`, `dotnet-backend-developer`, `devops-cloud-engineer`).

### Phase 5 — Monetization (Basic ₹100/mo & Premium ₹500) + Razorpay
- [ ] Switch Razorpay from **Test Mode (`rzp_test_...`)** to **Live Mode (`rzp_live_...`)** after KYC approval (supporting `T+2` consolidated bank settlements without personal 20/day UPI limits).
- [ ] Add automated trial/subscription expiry tracking + Day 28/30 Telegram & Web renewal reminders (`₹100/month Basic Plan`).
- [ ] Add **Premium Plan (₹500):** Basic + **15–20 min 1-on-1 Industry Expert Call / Mock Interview** with D1 availability schedule & real-time slot locking (preventing double-booking).
- [ ] Add `🎯 Get Expert Help to Qualify` button below every job card (after owner approval to unfreeze bot edits).

