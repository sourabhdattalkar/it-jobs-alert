"""
IT Jobs Ahmedabad & Gujarat – Daily Job Alert Script (Free-Tier Safe)
======================================================================
1. Fetches LIVE career / current-openings pages & sitemaps directly from
   verified Ahmedabad & Gujarat IT companies (HTTP 200 checked).
2. Uses Gemini Free Tier (NO paid Google Search grounding tool needed!)
   to extract active Trainee / Intern / Fresher (0-2 yrs) roles and
   format daily_jobs/jobs_YYYY-MM-DD.md & gujarat_jobs_YYYY-MM-DD.md.
"""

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

SCOPES = [
    {
        "key": "ahm",
        "title": "IT JOBS AHMEDABAD",
        "region": "Ahmedabad, Gujarat",
        "companies": AHMEDABAD_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"jobs_{TODAY}.md"),
    },
    {
        "key": "guj",
        "title": "IT JOBS GUJARAT",
        "region": "All Gujarat (Surat, Vadodara, Rajkot, Gandhinagar, Ahmedabad)",
        "companies": GUJARAT_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"gujarat_jobs_{TODAY}.md"),
    },
]
# ─────────────────────────────────────────────────────────────────────────────


def html_to_summary(html: str, base_url: str, max_chars: int = 3500) -> str:
    """Strip scripts/styles and extract readable text + relevant job links."""
    links = []
    for href, label in re.findall(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', html, re.I | re.S):
        clean_lbl = re.sub(r"<[^>]+>", " ", label)
        clean_lbl = re.sub(r"\s+", " ", unescape(clean_lbl)).strip()
        if not clean_lbl or len(clean_lbl) > 90:
            continue
        if any(k in (href + " " + clean_lbl).lower() for k in ("trainee", "intern", "fresher", "0-", "junior", "developer", "career", "opening", "opportunit", "apply", "ai", "python", "react", "php", "qa", "flutter")):
            full_url = urljoin(base_url, href)
            if full_url.startswith("http"):
                links.append(f"{clean_lbl} -> {full_url}")

    cleaned = re.sub(r"<(script|style|noscript|svg)[^>]*>.*?</\1>", " ", html, flags=re.I | re.S)
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", unescape(cleaned)).strip()

    emails = sorted(set(re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", cleaned)))
    emails = [e for e in emails if not e.endswith((".png", ".jpg", ".svg"))]

    parts = [cleaned[:max_chars]]
    if links:
        parts.append("RELEVANT LINKS ON PAGE:\n" + "\n".join(dict.fromkeys(links[:12])))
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


def build_prompt(scope: dict, pages: list[dict]) -> str:
    context_blocks = []
    for i, p in enumerate(pages, 1):
        context_blocks.append(
            f"=== COMPANY {i}: {p['name']} ({p['city']}) ===\n"
            f"VERIFIED LIVE URL: {p['url']}\n"
            f"{p['content']}\n"
        )
    live_context = "\n".join(context_blocks)

    return f"""Today is {TODAY_DISPLAY}. You are an IT job alert formatter for {scope['region']}, India.

Below is LIVE text fetched today from real IT company career pages (all HTTP 200 verified).
Pick the best 5 companies that have Trainee, Intern, Fresher, or 0-2 Years (starting from 0) IT/Software/AI/Web/Mobile/QA openings shown on their page.

Format EACH of the 5 jobs EXACTLY like this (keep all emojis, no extra text between jobs):

### 🚨 {scope['title']} | INTERNSHIP & FRESHER OPPORTUNITIES

🔥 [Company] Is Hiring [Role Type] – Apply Now!

🏢 Company: [Company] ([Short Description | City])
📍 Location: [City, Gujarat]
💼 Type: [Trainee / Internship / Fresher]
⏳ Duration: [Full Time / 6 Months / Permanent]

🔹 Open Positions:

* [Role from page] ([Experience shown on page, e.g. 0-6 Months / 0-1 Year / 0-2 Years / Fresher])

🌟 Opportunity to:

* [Benefit 1]
* [Benefit 2]
* [Benefit 3]

⚡ Apply Now – Limited Seats!

📩 Apply Here: [EXACT verified URL from RELEVANT LINKS ON PAGE or VERIFIED LIVE URL]
📧 Direct Email: [Email from EMAILS ON PAGE if present, else omit this line]

---

RULES:
- Use ONLY the companies and URLs provided in the LIVE DATA below. Never invent URLs or companies.
- Only include roles explicitly marked Trainee, Intern, Fresher, or where experience starts from 0 (0-6 Months, 0-1 Year, 0-2 Years). Exclude roles requiring 1+ or 2+ years minimum.
- After all 5 alerts, add a markdown table: | # | Company | Role | Type | Apply Link |
- End with: *Generated on {TODAY_DISPLAY} | Verified Links Only*

LIVE DATA:
{live_context}"""


def call_gemini_free_tier(client: genai.Client, prompt: str) -> str:
    """Call Gemini Free Tier (without paid search grounding tool) with model fallback."""
    last_err = None
    for model_name in dict.fromkeys(MODEL_CANDIDATES):
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                print(f"[Model: {model_name} | Attempt {attempt}/{MAX_RETRIES}] Generating formatted alerts...")
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                )
                text = (response.text or "").strip()
                if not text:
                    raise RuntimeError("Empty response from Gemini API")
                print(f"✅ Got response from {model_name} ({len(text)} chars)")
                return text
            except Exception as e:
                last_err = e
                msg = str(e)
                print(f"⚠️  {model_name} attempt {attempt} failed: {msg[:240]}")
                if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "404" in msg or "NOT_FOUND" in msg:
                    break  # immediately try next model in fallback list
                time.sleep((2 ** attempt) + random.uniform(0.5, 1.5))
    raise RuntimeError(f"All Gemini models failed: {last_err}")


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

        # Rotate order slightly each day for variety
        random.Random(f"{TODAY}-{scope['key']}").shuffle(pages)
        job_content = call_gemini_free_tier(client, build_prompt(scope, pages[:10]))

        header = (
            f"# 🚨 {scope['title']} – Daily Alert | {TODAY_DISPLAY}\n"
            f"> 🤖 Auto-generated by IT Jobs Gujarat GitHub Actions Agent  \n"
            f"> 🌐 Live Career Pages Verified (HTTP 200) | ✅ Fresher & 0–2 Yrs Only\n\n"
            f"---\n\n"
        )
        full_content = header + job_content + "\n"
        with open(scope["output_file"], "w", encoding="utf-8") as f:
            f.write(full_content)
        print(f"✅ Saved → {scope['output_file']}")


if __name__ == "__main__":
    run()
