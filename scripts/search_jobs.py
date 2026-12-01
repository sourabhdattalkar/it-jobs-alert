"""
IT Jobs Ahmedabad & Gujarat – Daily Job Alert Script
====================================================
Uses the current Google GenAI SDK (`google-genai`) with Google Search
grounding to find, verify, and format daily IT fresher job alerts
for both Ahmedabad and All Gujarat.
"""

import os
import random
import re
import time
from datetime import datetime, timedelta, timezone

import requests
from google import genai
from google.genai import types

# ── CONFIG ────────────────────────────────────────────────────────────────────
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
MODEL_NAME = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
IST = timezone(timedelta(hours=5, minutes=30))
TODAY = datetime.now(IST).strftime("%Y-%m-%d")
TODAY_DISPLAY = datetime.now(IST).strftime("%d %B %Y")
OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "..", "daily_jobs")
MAX_RETRIES = 4

SCOPES = [
    {
        "key": "ahm",
        "title": "IT JOBS AHMEDABAD",
        "region": "Ahmedabad, Gujarat",
        "cities": "Ahmedabad (Prahlad Nagar, SG Highway, Makarba, Science City, Thaltej, Vastrapur)",
        "output_file": os.path.join(OUTPUT_DIR, f"jobs_{TODAY}.md"),
    },
    {
        "key": "guj",
        "title": "IT JOBS GUJARAT",
        "region": "All Gujarat (Surat, Vadodara, Rajkot, Gandhinagar, Ahmedabad)",
        "cities": "Surat, Vadodara, Rajkot, Gandhinagar (GIFT City / Infocity), and Ahmedabad",
        "output_file": os.path.join(OUTPUT_DIR, f"gujarat_jobs_{TODAY}.md"),
    },
]
# ─────────────────────────────────────────────────────────────────────────────


def build_prompt(scope: dict) -> str:
    return f"""Today is {TODAY_DISPLAY}. You are an IT job alert agent for {scope['region']}, India.

Search for 5 REAL, ACTIVE IT fresher / trainee / internship job openings across {scope['cities']} posted or active in the last 7 days.
Verify each job on the company's official career/current-openings/opportunities page (or sitemap.xml) before including it.

Target roles: Software Developer Trainee, Python / AI-ML Trainee, Web Developer (React / Node / PHP / .NET), Mobile Dev (Android / iOS / Flutter), QA Intern, UI/UX Intern.

Format EACH verified job EXACTLY like this (keep all emojis, no extra text between jobs):

### 🚨 {scope['title']} | INTERNSHIP & FRESHER OPPORTUNITIES

🔥 [Company] Is Hiring [Role Type] – Apply Now!

🏢 Company: [Company] ([Short Description | City])
📍 Location: [City, Gujarat]
💼 Type: [Trainee / Internship / Fresher]
⏳ Duration: [Full Time / 6 Months / Permanent]

🔹 Open Positions:

* [Role] ([0-6 Months / 0-1 Year / 0-2 Years / Fresher])

🌟 Opportunity to:

* [Benefit 1]
* [Benefit 2]
* [Benefit 3]

⚡ Apply Now – Limited Seats!

📩 Apply Here: [VERIFIED direct URL to official career/job page]
📧 Direct Email: [HR/Career email if publicly listed, else omit this line]

---

RULES:
- First check the company's actual career/current-openings/opportunities page (or sitemap.xml) to get the real, live URL.
- Only include roles explicitly marked Trainee, Intern, Fresher, or where required experience starts from 0 (e.g., 0 Years, 0-6 Months, 0-1, 0-2 Years). Exclude roles requiring 1+ or 2+ years minimum.
- Only use REAL company names and verified live apply links.
- End with: *Generated on {TODAY_DISPLAY} | Verified Links Only*"""


def call_gemini_with_retry(client: genai.Client, prompt: str) -> str:
    """Call Gemini with Google Search grounding and exponential backoff."""
    config = types.GenerateContentConfig(
        tools=[types.Tool(google_search=types.GoogleSearch())],
    )
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            print(f"[Attempt {attempt}/{MAX_RETRIES}] Calling Gemini ({MODEL_NAME}) with Google Search...")
            response = client.models.generate_content(
                model=MODEL_NAME,
                contents=prompt,
                config=config,
            )
            text = (response.text or "").strip()
            if not text:
                raise RuntimeError("Empty response from Gemini API")
            print(f"✅ Got response ({len(text)} chars)")
            return text
        except Exception as e:
            wait = (2 ** attempt) + random.uniform(1, 3)
            print(f"⚠️  Attempt {attempt} failed: {e}")
            if attempt == MAX_RETRIES:
                raise
            print(f"   Waiting {wait:.1f}s before retry...")
            time.sleep(wait)
    raise RuntimeError("Exhausted retries")


def check_links(text: str) -> None:
    """Log HTTP reachability of Apply Here links for visibility in CI logs."""
    urls = re.findall(r"Apply Here:\s*(https?://\S+)", text)
    for url in urls:
        try:
            r = requests.head(url, allow_redirects=True, timeout=8, headers={"User-Agent": "Mozilla/5.0"})
            if r.status_code >= 400:
                r = requests.get(url, allow_redirects=True, timeout=8, headers={"User-Agent": "Mozilla/5.0"})
            print(f"   🔗 {r.status_code} → {url}")
        except Exception as e:
            print(f"   ⚠️  Check failed ({e}) → {url}")


def run():
    if not GEMINI_API_KEY:
        raise ValueError("GEMINI_API_KEY not set. Add it as a GitHub Secret.")

    print(f"\n{'='*55}")
    print(f"  IT Jobs Ahmedabad & Gujarat Agent – {TODAY_DISPLAY}")
    print(f"{'='*55}\n")

    client = genai.Client(api_key=GEMINI_API_KEY)
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    for scope in SCOPES:
        print(f"\n📍 Generating {scope['title']}...")
        job_content = call_gemini_with_retry(client, build_prompt(scope))
        check_links(job_content)

        header = (
            f"# 🚨 {scope['title']} – Daily Alert | {TODAY_DISPLAY}\n"
            f"> 🤖 Auto-generated by IT Jobs Gujarat GitHub Actions Agent  \n"
            f"> 🔍 Powered by Gemini + Google Search | ✅ Fresher & 0–2 Yrs Only\n\n"
            f"---\n\n"
        )
        full_content = header + job_content + "\n"
        with open(scope["output_file"], "w", encoding="utf-8") as f:
            f.write(full_content)
        print(f"✅ Saved → {scope['output_file']}")


if __name__ == "__main__":
    run()
