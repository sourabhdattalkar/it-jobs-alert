"""
IT Jobs Ahmedabad & Gujarat – Daily Job Alert Script (Free-Tier + Strict)
==========================================================================
1. Fetches LIVE career / current-openings pages directly from verified
   Ahmedabad & Gujarat IT companies (HTTP 200 checked).
2. Strips <header>, <nav>, <footer>, <script> so ONLY real job listings remain.
3. Processes companies in small chunks (5 at a time) on Gemini Free Tier
   with a strict NO-GUESSING rule: a company is included ONLY if an explicit
   Trainee / Intern / Fresher / 0-2 Years role is present in its live page.
"""

import json
import os
import random
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from html import unescape
from urllib.parse import urljoin

import requests
from google import genai

# ── CONFIG ────────────────────────────────────────────────────────────────────
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
MODEL_CANDIDATES = [
    os.environ.get("GEMINI_MODEL", "gemini-3.8-flash"),
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
]
IST = timezone(timedelta(hours=5, minutes=30))
TODAY = datetime.now(IST).strftime("%Y-%m-%d")
TODAY_DISPLAY = datetime.now(IST).strftime("%d %B %Y")
OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "..", "daily_jobs")
MAX_RETRIES = 3
CHUNK_SIZE = 5
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    )
}

AHMEDABAD_COMPANIES = [
    ("Sanskar Technolab", "Ahmedabad", "https://sanskartechnolab.com/career"),
    ("Bytes Technolab", "Ahmedabad", "https://www.bytestechnolab.com/opportunities/"),
    ("Verve Systems", "Ahmedabad", "https://www.vervesys.com/company/current-openings/technology/"),
    ("Hidden Brains", "Ahmedabad", "https://www.hiddenbrains.com/career.html"),
    ("XcelTec", "Ahmedabad", "https://www.xceltec.com/career/"),
    ("Radixweb", "Ahmedabad", "https://radixweb.com/current-openings"),
    ("TatvaSoft", "Ahmedabad", "https://www.tatvasoft.com/career"),
    ("Bacancy Technology", "Ahmedabad", "https://www.bacancytechnology.com/career"),
    ("Simform", "Ahmedabad", "https://www.simform.com/careers/"),
    ("Agile Infoways", "Ahmedabad", "https://www.agileinfoways.com/careers/"),
    ("CMARIX", "Ahmedabad", "https://www.cmarix.com/career.html"),
    ("OpenXcell", "Ahmedabad", "https://www.openxcell.com/careers/"),
    ("Shaligram Infotech", "Ahmedabad", "https://www.shaligraminfotech.com/careers"),
    ("Brainvire", "Ahmedabad", "https://www.brainvire.com/careers/"),
    ("Rapidops", "Ahmedabad", "https://www.rapidops.com/careers/"),
]

GUJARAT_COMPANIES = [
    ("Webito Infotech", "Surat", "https://webitoinfotech.com/career/"),
    ("Narola Infotech", "Surat", "https://www.narolainfotech.com/careers/"),
    ("Differenz System", "Surat", "https://www.differenzsystem.com/careers"),
    ("Crest Infosystems", "Surat", "https://www.crestinfosystems.com/careers/"),
    ("Codizious Technologies", "Rajkot", "https://www.codizious.com/career"),
    ("Neno Tech", "Gandhinagar (GIFT City)", "https://nenotech.in/careers/"),
    ("eSparkBiz", "Ahmedabad / Gujarat", "https://www.esparkinfo.com/careers.html"),
    ("Hidden Brains", "Ahmedabad / Gujarat", "https://www.hiddenbrains.com/career.html"),
    ("Verve Systems", "Ahmedabad / Gujarat", "https://www.vervesys.com/company/current-openings/technology/"),
    ("Radixweb", "Ahmedabad / Gujarat", "https://radixweb.com/current-openings"),
    ("TatvaSoft", "Ahmedabad / Gandhinagar", "https://www.tatvasoft.com/career"),
    ("Bytes Technolab", "Ahmedabad / Gujarat", "https://www.bytestechnolab.com/opportunities/"),
]

PUNE_COMPANIES = [
    ("Cybage", "Pune", "https://www.cybage.com/careers/open-positions"),
    ("Mindbowser", "Pune", "https://www.mindbowser.com/careers/"),
    ("Talentica Software", "Pune", "https://www.talentica.com/careers/"),
    ("Bitwise", "Pune", "https://www.bitwiseglobal.com/company/careers"),
    ("e-Zest", "Pune", "https://www.e-zest.com/careers"),
]

BANGALORE_COMPANIES = [
    ("Tavant", "Bangalore", "https://tavant.com/careers/"),
    ("Robosoft Technologies", "Bangalore", "https://www.robosoftin.com/careers"),
    ("HashedIn", "Bangalore", "https://hashedin.com/careers/"),
    ("QBurst", "Bangalore", "https://www.qburst.com/en-in/company/career/"),
]

HYDERABAD_COMPANIES = [
    ("Cyient", "Hyderabad", "https://www.cyient.com/careers"),
    ("Keka", "Hyderabad", "https://www.keka.com/careers"),
    ("ValueLabs", "Hyderabad", "https://www.valuelabs.com/careers/"),
    ("Kellton", "Hyderabad", "https://www.kellton.com/life-at-kellton"),
    ("SenecaGlobal", "Hyderabad", "https://www.senecaglobal.com/careers/"),
]

MUMBAI_COMPANIES = [
    ("NeoSOFT", "Mumbai", "https://www.neosofttech.com/careers/"),
    ("BrowserStack", "Mumbai", "https://www.browserstack.com/careers"),
    ("LTIMindtree", "Mumbai", "https://www.ltm.com/careers"),
    ("Tech Mahindra", "Mumbai", "https://careers.techmahindra.com/"),
    ("Aress", "Mumbai / Nashik", "https://www.aress.com/careers/"),
    ("Kiya.ai", "Mumbai", "https://www.kiya.ai/careers/"),
]

GANDHINAGAR_COMPANIES = [
    ("Cygnet.One", "Gandhinagar / GIFT City", "https://www.cygnet.one/careers/"),
    ("Mastek", "Gandhinagar / GIFT City", "https://www.mastek.com/careers/"),
    ("Neno Tech", "Gandhinagar (GIFT City)", "https://nenotech.in/careers/"),
    ("Inexture Solutions", "Gandhinagar / Ahmedabad", "https://www.inexture.com/career/"),
    ("TatvaSoft", "Gandhinagar / Ahmedabad", "https://www.tatvasoft.com/career"),
    ("Simform", "Gandhinagar / Ahmedabad", "https://www.simform.com/careers/"),
]

SCOPES = [
    {
        "key": "ahm",
        "title": "IT JOBS AHMEDABAD",
        "region": "Ahmedabad, Gujarat",
        "companies": AHMEDABAD_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"jobs_{TODAY}.md"),
    },
    {
        "key": "gnr",
        "title": "IT JOBS GANDHINAGAR",
        "region": "Gandhinagar (GIFT City & Infocity), Gujarat",
        "companies": GANDHINAGAR_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"gandhinagar_jobs_{TODAY}.md"),
    },
    {
        "key": "guj",
        "title": "IT JOBS GUJARAT",
        "region": "All Gujarat (Surat, Vadodara, Rajkot, Gandhinagar, Ahmedabad)",
        "companies": GUJARAT_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"gujarat_jobs_{TODAY}.md"),
    },
    {
        "key": "pune",
        "title": "IT JOBS PUNE",
        "region": "Pune, Maharashtra",
        "companies": PUNE_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"pune_jobs_{TODAY}.md"),
    },
    {
        "key": "blr",
        "title": "IT JOBS BANGALORE",
        "region": "Bangalore (Bengaluru), Karnataka",
        "companies": BANGALORE_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"bangalore_jobs_{TODAY}.md"),
    },
    {
        "key": "hyd",
        "title": "IT JOBS HYDERABAD",
        "region": "Hyderabad, Telangana",
        "companies": HYDERABAD_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"hyderabad_jobs_{TODAY}.md"),
    },
    {
        "key": "mum",
        "title": "IT JOBS MUMBAI",
        "region": "Mumbai / Navi Mumbai, Maharashtra",
        "companies": MUMBAI_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"mumbai_jobs_{TODAY}.md"),
    },
]
# ─────────────────────────────────────────────────────────────────────────────


def html_to_summary(html: str, base_url: str, max_chars: int = 8000) -> str:
    """Strip nav/header/footer/scripts and extract real job content + job links."""
    links = []
    for href, label in re.findall(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', html, re.I | re.S):
        clean_lbl = re.sub(r"<[^>]+>", " ", label)
        clean_lbl = re.sub(r"\s+", " ", unescape(clean_lbl)).strip()
        if not clean_lbl or len(clean_lbl) > 90:
            continue
        if any(k in (href + " " + clean_lbl).lower() for k in (
            "trainee", "intern", "fresher", "0-", "junior", "developer",
            "opening", "opportunit", "apply", "ai", "python", "react", "php", "qa", "flutter"
        )):
            full_url = urljoin(base_url, href)
            if full_url.startswith("http") and not full_url.endswith((".jpg", ".png", ".svg", ".pdf")):
                links.append(f"{clean_lbl} -> {full_url}")

    # Remove non-content chrome before extracting text
    cleaned = re.sub(r"<(script|style|noscript|svg|header|nav|footer)[^>]*>.*?</\1>", " ", html, flags=re.I | re.S)
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", unescape(cleaned)).strip()

    emails = sorted(set(re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", cleaned)))
    emails = [e for e in emails if not e.endswith((".png", ".jpg", ".svg"))]

    parts = [cleaned[:max_chars]]
    if links:
        parts.append("RELEVANT LINKS ON PAGE:\n" + "\n".join(dict.fromkeys(links[:15])))
    if emails:
        parts.append("EMAILS ON PAGE: " + ", ".join(emails[:3]))
    return "\n".join(parts)


def fetch_company_page(entry: tuple) -> dict | None:
    name, city, url = entry
    try:
        r = requests.get(url, headers=HEADERS, timeout=12, allow_redirects=True)
        if r.status_code != 200 or len(r.text) < 300:
            print(f"   ⚠️  {r.status_code} skip → {name} ({url})")
            return None
        print(f"   ✅ 200 OK → {name} ({r.url})")
        return {
            "name": name,
            "city": city,
            "url": r.url,
            "content": html_to_summary(r.text, r.url),
        }
    except Exception as e:
        print(f"   ⚠️  Error skip → {name}: {e}")
        return None


def gather_live_pages(companies: list[tuple]) -> list[dict]:
    results = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(fetch_company_page, c) for c in companies]
        for fut in as_completed(futures):
            res = fut.result()
            if res:
                results.append(res)
    return results


def build_chunk_prompt(scope: dict, pages: list[dict]) -> str:
    context_blocks = []
    for i, p in enumerate(pages, 1):
        context_blocks.append(
            f"=== COMPANY {i}: {p['name']} ({p['city']}) ===\n"
            f"VERIFIED LIVE URL: {p['url']}\n"
            f"{p['content']}\n"
        )
    live_context = "\n".join(context_blocks)

    return f"""You are a STRICT IT fresher job extractor for {scope['region']}, India.
Below is live career-page text from {len(pages)} companies.

STRICT RULES (DO NOT VIOLATE):
1. Include a company ONLY if its fetched text EXPLICITLY lists at least one active IT/Software/AI/Web/Mobile/QA/UI-UX opening that is clearly marked:
   Trainee, Intern, Internship, Fresher, Junior (0-1 / 0-2 Years), or Experience starting from 0 (e.g. "0-6 Months", "0-1 Year", "0-2 Years", "0+ Years").
2. NEVER guess, assume, or invent a job title from the company's general description!
   If a company page only has senior (1+ / 2+ / 3+ yrs) roles OR does not show specific fresher/trainee openings in the text below, OMIT that company completely.
3. Use ONLY URLs that appear in "VERIFIED LIVE URL" or "RELEVANT LINKS ON PAGE".
4. Return ONLY a valid JSON array (no markdown fences, no extra prose). If none match, return [].

Each item in the JSON array must have these exact keys:
{{
  "company": "Company Name",
  "tagline": "Short type | City",
  "location": "City, Gujarat",
  "type": "Trainee / Internship / Fresher",
  "duration": "Full Time / 6 Months / Permanent",
  "headline": "Short catchy headline using the REAL role title found on page",
  "positions": ["Exact Role Title (Exact Exp from page)"],
  "benefits": ["Benefit 1", "Benefit 2", "Benefit 3"],
  "apply_url": "EXACT URL from RELEVANT LINKS ON PAGE or VERIFIED LIVE URL",
  "email": "Email from EMAILS ON PAGE or empty string"
}}

LIVE DATA:
{live_context}"""


def call_gemini_free_tier(client: genai.Client, prompt: str) -> list[dict]:
    """Call Gemini Free Tier with model fallback and parse JSON list."""
    last_err = None
    for model_name in dict.fromkeys(MODEL_CANDIDATES):
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                print(f"[Model: {model_name} | Attempt {attempt}/{MAX_RETRIES}] Extracting verified fresher jobs...")
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                )
                raw = (response.text or "").strip()
                raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.S).strip()
                parsed = json.loads(raw)
                if not isinstance(parsed, list):
                    raise ValueError("Model output was not a JSON list")
                print(f"✅ {model_name} extracted {len(parsed)} verified jobs")
                return parsed
            except Exception as e:
                last_err = e
                msg = str(e)
                print(f"⚠️  {model_name} attempt {attempt} failed: {msg[:200]}")
                if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "404" in msg or "NOT_FOUND" in msg:
                    break
                time.sleep((2 ** attempt) + random.uniform(0.5, 1.5))
    raise RuntimeError(f"All Gemini models failed: {last_err}")


def format_jobs_markdown(scope: dict, jobs: list[dict]) -> str:
    blocks = []
    table_rows = []
    for idx, j in enumerate(jobs, 1):
        positions_md = "\n".join(f"* {p}" for p in (j.get("positions") or ["Fresher / Trainee Role"]))
        benefits_md = "\n".join(f"* {b}" for b in (j.get("benefits") or [
            "Work on live industry projects",
            "Learn from experienced mentors",
            "Build a strong career foundation",
        ])[:3])
        email_line = f"\n📧 Direct Email: {j['email']}" if j.get("email") else ""
        block = (
            f"### 🚨 {scope['title']} | INTERNSHIP & FRESHER OPPORTUNITIES\n\n"
            f"🔥 {j.get('headline', j['company'] + ' Is Hiring Freshers – Apply Now!')}\n\n"
            f"🏢 Company: {j['company']} ({j.get('tagline', scope['region'])})\n"
            f"📍 Location: {j.get('location', scope['region'])}\n"
            f"💼 Type: {j.get('type', 'Trainee / Fresher')}\n"
            f"⏳ Duration: {j.get('duration', 'Full Time')}\n\n"
            f"🔹 Open Positions:\n\n"
            f"{positions_md}\n\n"
            f"🌟 Opportunity to:\n\n"
            f"{benefits_md}\n\n"
            f"⚡ Apply Now – Limited Seats!\n\n"
            f"📩 Apply Here: {j['apply_url']}{email_line}"
        )
        blocks.append(block)
        first_role = (j.get("positions") or ["Fresher"])[0]
        table_rows.append(f"| {idx} | {j['company']} | {first_role} | {j.get('type', 'Fresher')} | {j['apply_url']} |")

    header = (
        f"# 🚨 {scope['title']} – Daily Alert | {TODAY_DISPLAY}\n"
        f"> 🤖 Auto-generated by IT Jobs Gujarat GitHub Actions Agent  \n"
        f"> 🌐 Live Career Pages Verified (HTTP 200) | ✅ Strict Fresher & 0–2 Yrs Only\n\n"
        f"---\n\n"
    )
    table = (
        "## 📊 Quick Summary\n\n"
        "| # | Company | Role | Type | Apply Link |\n"
        "|---|---|---|---|---|\n"
        + "\n".join(table_rows)
        + f"\n\n*Generated on {TODAY_DISPLAY} | Verified Links Only*\n"
    )
    return header + "\n\n---\n\n".join(blocks) + "\n\n---\n\n" + table


def run():
    if not GEMINI_API_KEY:
        raise ValueError("GEMINI_API_KEY not set. Add it as a GitHub Secret.")

    print(f"\n{'='*55}")
    print(f"  IT Jobs Ahmedabad & Gujarat Agent – {TODAY_DISPLAY}")
    print(f"{'='*55}\n")

    client = genai.Client(api_key=GEMINI_API_KEY)
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    for scope in SCOPES:
        print(f"\n📍 Fetching live career pages for {scope['title']}...")
        pages = gather_live_pages(scope["companies"])
        if not pages:
            raise RuntimeError(f"Could not fetch any career pages for {scope['title']}")

        random.Random(f"{TODAY}-{scope['key']}").shuffle(pages)

        verified_jobs = []
        seen_companies = set()
        for i in range(0, len(pages), CHUNK_SIZE):
            chunk = pages[i : i + CHUNK_SIZE]
            print(f"\n🔹 Processing chunk {i // CHUNK_SIZE + 1} ({len(chunk)} companies)...")
            chunk_jobs = call_gemini_free_tier(client, build_chunk_prompt(scope, chunk))
            for job in chunk_jobs:
                comp_key = (job.get("company") or "").strip().lower()
                if comp_key and comp_key not in seen_companies and job.get("apply_url"):
                    seen_companies.add(comp_key)
                    verified_jobs.append(job)
            if len(verified_jobs) >= 6:
                break
            if i + CHUNK_SIZE < len(pages):
                time.sleep(5)

        if not verified_jobs:
            print(f"⚠️  No explicit fresher jobs extracted for {scope['title']} today; skipping file overwrite.")
            continue

        full_content = format_jobs_markdown(scope, verified_jobs[:6])
        with open(scope["output_file"], "w", encoding="utf-8") as f:
            f.write(full_content)
        print(f"✅ Saved {len(verified_jobs[:6])} verified jobs → {scope['output_file']}")


if __name__ == "__main__":
    run()
