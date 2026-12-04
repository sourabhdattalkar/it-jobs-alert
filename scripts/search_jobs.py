"""
IT Jobs India – Optimized Multi-Source Daily Job Alert Agent
============================================================
Sources (all public, non-blocked, live HTTP-200 verified):
  1. Official Company Career Pages + Sitemap/Sub-link discovery
  2. LinkedIn Public Jobs (Internship + Entry Level `f_E=1,2`, Past 7 Days `f_TPR=r604800`)
     including full Job Description verification (`jobPosting/<id>`)
  3. Unstop Public API (Fresher / Internships with min_experience <= 0)

Uses Gemini Free Tier in small chunks with STRICT NO-GUESSING rules:
only roles explicitly marked Trainee / Intern / Fresher / 0-2 Years
in the fetched text are included.

Local usage:
  python scripts/search_jobs.py --dry-scrape --scope ahm,pune
  python scripts/search_jobs.py --scope ahm
  python scripts/search_jobs.py
"""

import argparse
import json
import os
import random
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from html import unescape
from urllib.parse import quote_plus, urljoin

import requests
from google import genai
from google.genai import types

# ── CONFIG ────────────────────────────────────────────────────────────────────
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
MODEL_CANDIDATES = [
    os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite"),
    "gemini-3.5-flash",
    "gemini-3.8-flash",
]
IST = timezone(timedelta(hours=5, minutes=30))
TODAY = datetime.now(IST).strftime("%Y-%m-%d")
TODAY_DISPLAY = datetime.now(IST).strftime("%d %B %Y")
OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "..", "daily_jobs")
CSV_MASTER_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "companies_csv_master.json")
MAX_RETRIES = 3
CHUNK_SIZE = 6
MAX_ITEMS_PER_SCOPE = 12  # max 2 Gemini calls per city -> fast & free-tier safe
MAX_JOBS_PER_CITY = 7
MAX_JOBS_ALL_GUJARAT = 30
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
}

AHMEDABAD_COMPANIES = [
    ("Sanskar Technolab", "Ahmedabad", "https://sanskartechnolab.com/career"),
    ("Bytes Technolab", "Ahmedabad", "https://www.bytestechnolab.com/opportunities/"),
    ("Verve Systems", "Ahmedabad", "https://www.vervesys.com/company/current-openings/technology/"),
    ("Hidden Brains", "Ahmedabad", "https://www.hiddenbrains.com/career.html"),
    ("XcelTec", "Ahmedabad", "https://www.xceltec.com/career/"),
    ("Radixweb", "Ahmedabad", "https://radixweb.com/current-openings"),
    ("TatvaSoft", "Ahmedabad", "https://www.tatvasoft.com/career"),
    ("Simform", "Ahmedabad", "https://www.simform.com/careers/"),
    ("Agile Infoways", "Ahmedabad", "https://www.agileinfoways.com/careers/"),
    ("CMARIX", "Ahmedabad", "https://www.cmarix.com/career.html"),
    ("OpenXcell", "Ahmedabad", "https://www.openxcell.com/careers/"),
    ("Brainvire", "Ahmedabad", "https://www.brainvire.com/careers/"),
    ("Rapidops", "Ahmedabad", "https://www.rapidops.com/careers/"),
]

GANDHINAGAR_COMPANIES = [
    ("Cygnet.One", "Gandhinagar / GIFT City", "https://www.cygnet.one/careers/"),
    ("Mastek", "Gandhinagar / GIFT City", "https://www.mastek.com/careers/"),
    ("Neno Tech", "Gandhinagar (GIFT City)", "https://nenotech.in/careers/"),
    ("Argusoft", "Gandhinagar (Sector 25)", "https://www.argusoft.com/"),
    ("DRC Systems", "Gandhinagar (GIFT City)", "https://careers.drcsystems.com"),
    ("Bosc Tech Labs", "Gandhinagar (Sargasan)", "https://bosctechlabs.com/careers/"),
    ("Prismetric Technology", "Gandhinagar (Infocity)", "https://www.prismetric.com/job-opportunities/"),
    ("TechAvidus", "Gandhinagar (Kudasan)", "https://www.techavidus.com/career"),
]

GUJARAT_COMPANIES = [
    ("Webito Infotech", "Surat", "https://webitoinfotech.com/career/"),
    ("Narola Infotech", "Surat", "https://www.narolainfotech.com/careers/"),
    ("Differenz System", "Surat", "https://www.differenzsystem.com/careers"),
    ("Casepoint", "Surat", "https://www.casepoint.com/careers/"),
    ("Crest Infosystems", "Surat", "https://www.crestinfosystems.com/careers/"),
    ("Rishabh Software", "Vadodara", "https://www.rishabhsoft.com/careers"),
    ("Helios Solutions", "Vadodara", "https://www.heliossolutions.co/careers/"),
    ("Nivida Web Solutions", "Vadodara", "https://www.nividasoftware.com/career"),
    ("Improwised Technologies", "Rajkot", "https://www.improwised.com/careers/"),
    ("Codizious Technologies", "Rajkot", "https://www.codizious.com/career-at-codizious"),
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

SCOPES = [
    {
        "key": "ahm",
        "title": "IT JOBS AHMEDABAD",
        "region": "Ahmedabad, Gujarat",
        "linkedin_loc": "Ahmedabad, Gujarat, India",
        "city_match": ["ahmedabad", "gujarat"],
        "companies": AHMEDABAD_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"jobs_{TODAY}.md"),
    },
    {
        "key": "gnr",
        "title": "IT JOBS GANDHINAGAR",
        "region": "Gandhinagar (GIFT City & Infocity), Gujarat",
        "linkedin_loc": "Gandhinagar, Gujarat, India",
        "city_match": ["gandhinagar", "gift city", "infocity"],
        "companies": GANDHINAGAR_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"gandhinagar_jobs_{TODAY}.md"),
    },
    {
        "key": "guj",
        "title": "IT JOBS GUJARAT",
        "region": "All Gujarat (Ahmedabad, Gandhinagar, Surat, Vadodara, Rajkot)",
        "linkedin_loc": "Gujarat, India",
        "linkedin_locs": [
            "Surat, Gujarat, India",
            "Vadodara, Gujarat, India",
            "Rajkot, Gujarat, India",
            "Gujarat, India",
        ],
        "unstop_terms": ["surat", "vadodara", "rajkot", "gujarat"],
        "city_match": ["surat", "vadodara", "rajkot", "gandhinagar", "ahmedabad", "gujarat"],
        "max_items": 18,
        "max_jobs": MAX_JOBS_ALL_GUJARAT,
        "companies": GUJARAT_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"gujarat_jobs_{TODAY}.md"),
    },
    {
        "key": "pune",
        "title": "IT JOBS PUNE",
        "region": "Pune, Maharashtra",
        "linkedin_loc": "Pune, Maharashtra, India",
        "city_match": ["pune"],
        "companies": PUNE_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"pune_jobs_{TODAY}.md"),
    },
    {
        "key": "blr",
        "title": "IT JOBS BANGALORE",
        "region": "Bangalore (Bengaluru), Karnataka",
        "linkedin_loc": "Bengaluru, Karnataka, India",
        "city_match": ["bengaluru", "bangalore"],
        "companies": BANGALORE_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"bangalore_jobs_{TODAY}.md"),
    },
    {
        "key": "hyd",
        "title": "IT JOBS HYDERABAD",
        "region": "Hyderabad, Telangana",
        "linkedin_loc": "Hyderabad, Telangana, India",
        "city_match": ["hyderabad"],
        "companies": HYDERABAD_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"hyderabad_jobs_{TODAY}.md"),
    },
    {
        "key": "mum",
        "title": "IT JOBS MUMBAI",
        "region": "Mumbai / Navi Mumbai, Maharashtra",
        "linkedin_loc": "Mumbai, Maharashtra, India",
        "city_match": ["mumbai", "navi mumbai", "thane"],
        "companies": MUMBAI_COMPANIES,
        "output_file": os.path.join(OUTPUT_DIR, f"mumbai_jobs_{TODAY}.md"),
    },
]
# ─────────────────────────────────────────────────────────────────────────────

FRESHER_LINK_KEYWORDS = (
    "trainee", "intern", "fresher", "0-", "junior", "associate",
    "developer", "ai-ml", "python", "react", "php", "qa", "flutter", "opening", "opportunit"
)


def strip_html_chrome(html: str) -> str:
    cleaned = re.sub(
        r"<(script|style|noscript|svg|header|nav|footer)[^>]*>.*?</\1>",
        " ",
        html,
        flags=re.I | re.S,
    )
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    return re.sub(r"\s+", " ", unescape(cleaned)).strip()


def extract_fresher_sublinks(html: str, base_url: str) -> list[tuple[str, str]]:
    found = []
    seen = set()
    for href, label in re.findall(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', html, re.I | re.S):
        clean_lbl = re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", label))).strip()
        if not clean_lbl or len(clean_lbl) > 90:
            continue
        combo = (href + " " + clean_lbl).lower()
        if any(k in combo for k in FRESHER_LINK_KEYWORDS):
            full_url = urljoin(base_url, href)
            if (
                full_url.startswith("http")
                and full_url not in seen
                and not full_url.endswith((".jpg", ".png", ".svg", ".pdf", ".webp"))
            ):
                seen.add(full_url)
                found.append((clean_lbl, full_url))
    return found


def fetch_company_page(entry: tuple) -> dict | None:
    name, city, url = entry
    try:
        r = requests.get(url, headers=HEADERS, timeout=10, allow_redirects=True)
        if r.status_code != 200 or len(r.text) < 300:
            print(f"   ⚠️  {r.status_code} skip → {name}")
            return None

        links = extract_fresher_sublinks(r.text, r.url)
        text = strip_html_chrome(r.text)

        # Follow up to 2 high-signal trainee/intern/fresher sub-links on same domain
        extra_sections = []
        base_host = re.sub(r"^www\.", "", r.url.split("/")[2].lower())
        strong_links = [
            (lbl, u) for lbl, u in links
            if base_host in u.lower()
            and any(k in (lbl + " " + u).lower() for k in ("trainee", "intern", "fresher", "0-", "junior"))
            and u != r.url
        ][:2]
        for lbl, sub_url in strong_links:
            try:
                sr = requests.get(sub_url, headers=HEADERS, timeout=8, allow_redirects=True)
                if sr.status_code == 200 and len(sr.text) > 300:
                    extra_sections.append(f"[SUBPAGE {lbl} ({sr.url})]: {strip_html_chrome(sr.text)[:2500]}")
            except Exception:
                pass

        emails = sorted(set(re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", text)))
        emails = [e for e in emails if not e.endswith((".png", ".jpg", ".svg"))]

        parts = [text[:6500]]
        if extra_sections:
            parts.extend(extra_sections)
        if links:
            parts.append("RELEVANT LINKS ON PAGE:\n" + "\n".join(f"{l} -> {u}" for l, u in links[:12]))
        if emails:
            parts.append("EMAILS ON PAGE: " + ", ".join(emails[:3]))

        print(f"   ✅ Company 200 → {name} ({r.url})")
        return {
            "source": "Company Career Page",
            "name": name,
            "city": city,
            "url": r.url,
            "content": "\n".join(parts),
        }
    except Exception as e:
        print(f"   ⚠️  Company err → {name}: {str(e)[:60]}")
        return None


def fetch_linkedin_jobs(scope: dict, max_details: int = 8) -> list[dict]:
    """Fetch recent Entry-Level + Internship IT jobs from LinkedIn public guest endpoint."""
    locs = scope.get("linkedin_locs") or [scope["linkedin_loc"]]
    if len(locs) > 1:
        # Cycle through multiple state cities (e.g. Surat, Vadodara, Rajkot, Gujarat)
        search_pairs = [("software developer intern fresher", loc) for loc in locs]
        search_pairs.append(("python ai trainee junior developer", locs[-1]))
        max_details = max(max_details, 14)
    else:
        search_pairs = [
            ("software developer trainee fresher", locs[0]),
            ("python ai intern junior developer", locs[0]),
        ]
    raw_cards = []
    seen_ids = set()
    seen_li_companies = set()

    for qi, (kw, loc_query) in enumerate(search_pairs):
        if qi > 0:
            time.sleep(1.5)
        search_url = (
            "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search"
            f"?keywords={quote_plus(kw)}"
            f"&location={quote_plus(loc_query)}"
            "&f_E=1%2C2&f_TPR=r604800"
        )
        try:
            r = requests.get(search_url, headers=HEADERS, timeout=10)
            if r.status_code == 429:
                time.sleep(4.0)
                r = requests.get(search_url, headers=HEADERS, timeout=10)
            if r.status_code != 200:
                print(f"   ⚠️  LinkedIn search HTTP {r.status_code} ({scope['key']})")
                continue
            cards = re.findall(r"<li>([\s\S]*?)</li>", r.text)
            for card in cards:
                id_m = re.search(r"urn:li:jobPosting:(\d+)", card)
                title_m = re.search(r"base-search-card__title[^>]*>([\s\S]*?)</h3>", card)
                comp_m = re.search(r"base-search-card__subtitle[^>]*>([\s\S]*?)</h4>", card)
                loc_m = re.search(r"job-search-card__location[^>]*>([\s\S]*?)</span>", card)
                link_m = re.search(r'href="(https://[a-z]+\.linkedin\.com/jobs/view/[^"?]+)', card)
                if not (id_m and title_m and comp_m and link_m):
                    continue
                jid = id_m.group(1)
                if jid in seen_ids:
                    continue
                seen_ids.add(jid)
                title = re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", title_m.group(1)))).strip()
                company = re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", comp_m.group(1)))).strip()
                loc = re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", loc_m.group(1)))).strip() if loc_m else scope["region"]
                loc_low = loc.lower()
                # Strict Gandhinagar vs Ahmedabad separation so jobs do not repeat across twin cities
                if scope["key"] == "gnr" and "ahmedabad" in loc_low and not any(m in loc_low for m in ("gandhinagar", "gift", "infocity")):
                    continue
                if scope["key"] == "ahm" and any(m in loc_low for m in ("gandhinagar", "gift city", "infocity")) and "ahmedabad" not in loc_low:
                    continue
                # Skip obvious senior titles right away
                if re.search(r"\b(senior|sr\.?|lead|principal|staff|architect|manager|head|vp|director)\b", title, re.I):
                    continue
                ckey = normalize_company_key(company)
                if ckey in seen_li_companies:
                    continue
                seen_li_companies.add(ckey)
                raw_cards.append({"id": jid, "title": title, "company": company, "loc": loc, "url": link_m.group(1)})
        except Exception as e:
            print(f"   ⚠️  LinkedIn search err: {str(e)[:60]}")

    def fetch_detail(c: dict) -> dict | None:
        try:
            dr = requests.get(f"https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{c['id']}", headers=HEADERS, timeout=8)
            if dr.status_code != 200:
                return None
            # Extract job description section cleanly
            desc_m = re.search(r"show-more-less-html__markup[^>]*>([\s\S]*?)</div>", dr.text)
            desc_text = strip_html_chrome(desc_m.group(1)) if desc_m else strip_html_chrome(dr.text)
            # Extract criteria (Seniority level, Employment type)
            crit_items = re.findall(r"description__job-criteria-text[^>]*>([\s\S]*?)</span>", dr.text)
            crit = ", ".join(re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", x))).strip() for x in crit_items[:4])
            return {
                "source": "LinkedIn Jobs (Verified Live Posting)",
                "name": c["company"],
                "city": c["loc"],
                "url": c["url"],
                "content": (
                    f"JOB TITLE: {c['title']}\n"
                    f"COMPANY: {c['company']}\n"
                    f"LOCATION: {c['loc']}\n"
                    f"CRITERIA: {crit}\n"
                    f"VERIFIED LIVE URL: {c['url']}\n"
                    f"JOB DESCRIPTION:\n{desc_text[:4500]}"
                ),
            }
        except Exception:
            return None

    detailed = []
    with ThreadPoolExecutor(max_workers=5) as pool:
        for res in pool.map(fetch_detail, raw_cards[:max_details]):
            if res:
                detailed.append(res)
    print(f"   ✅ LinkedIn 200 → {len(detailed)} verified job descriptions fetched ({scope['key']})")
    return detailed


def fetch_unstop_jobs(scope: dict) -> list[dict]:
    """Fetch fresher/internship IT roles from Unstop public API."""
    items_out = []
    seen_urls = set()
    terms = scope.get("unstop_terms") or [scope["city_match"][0]]
    for term in terms:
        for opp_type in ("jobs", "internships"):
            url = (
                f"https://unstop.com/api/public/opportunity/search-result"
                f"?opportunity={opp_type}&searchTerm={quote_plus('software developer ' + term)}&per_page=10"
            )
            try:
                r = requests.get(url, headers=HEADERS, timeout=10)
                if r.status_code != 200:
                    continue
                rows = r.json().get("data", {}).get("data", [])
                for it in rows:
                    jd = it.get("jobDetail") or {}
                    min_exp = jd.get("min_experience")
                    if isinstance(min_exp, (int, float)) and min_exp > 0:
                        continue
                    filters = [f.get("name", "").lower() for f in (it.get("filters") or [])]
                    if "experienced professionals" in filters and not any(x in filters for x in ("fresher", "college students", "graduates")):
                        continue
                    title = (it.get("title") or "").strip()
                    if re.search(r"\b(senior|lead|manager|sales|hr|marketing|bde)\b", title, re.I):
                        continue
                    locs = [str(x).lower() for x in (jd.get("locations") or [])]
                    loc_str = ", ".join(str(x) for x in (jd.get("locations") or [])) or str(it.get("region") or scope["region"])
                    if locs and not any(m in " ".join(locs) for m in scope["city_match"]):
                        continue
                    org = ((it.get("organisation") or {}).get("name") or "").strip()
                    pub_url = "https://unstop.com/" + str(it.get("public_url") or "").lstrip("/")
                    if not (title and org) or pub_url in seen_urls:
                        continue
                    seen_urls.add(pub_url)
                    items_out.append({
                        "source": f"Unstop ({opp_type})",
                        "name": org,
                        "city": loc_str,
                        "url": pub_url,
                        "content": (
                            f"JOB TITLE: {title}\n"
                            f"COMPANY: {org}\n"
                            f"LOCATION: {loc_str}\n"
                            f"TYPE: {opp_type} ({jd.get('type', '')} / {jd.get('timing', '')})\n"
                            f"MIN_EXP: {min_exp}\n"
                            f"ELIGIBILITY: {', '.join(filters)}\n"
                            f"VERIFIED LIVE URL: {pub_url}"
                        ),
                    })
            except Exception as e:
                print(f"   ⚠️  Unstop err: {str(e)[:60]}")
    print(f"   ✅ Unstop API → {len(items_out)} matching fresher/intern items ({scope['key']})")
    return items_out


def fresher_relevance_score(item: dict) -> int:
    """Score how strongly an item's text signals fresher/trainee/0-2 yrs IT hiring."""
    text = (item.get("content") or "").lower()
    score = 0
    if "linkedin" in item.get("source", "").lower():
        score += 4  # already pre-filtered with f_E=1,2 (Intern / Entry Level)
    elif "company career" in item.get("source", "").lower():
        score += 3
    for kw in ("trainee", "fresher", "internship", "intern ", "0-1 year", "0 - 1", "0-2 year", "0 - 2", "0 to 6 month", "0-6 month", "entry level"):
        if kw in text:
            score += 3
    if item.get("city", "").lower() == "online":
        score -= 2  # prefer city-specific roles over generic WFH
    return score


def gather_all_sources(scope: dict) -> list[dict]:
    records = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(fetch_company_page, c) for c in scope["companies"]]
        for f in as_completed(futs):
            res = f.result()
            if res:
                records.append(res)

    records.extend(fetch_linkedin_jobs(scope, max_details=10))
    unstop_items = fetch_unstop_jobs(scope)
    # Keep city-matched Unstop items + at most 2 generic online/remote items per city
    local_unstop = [u for u in unstop_items if u.get("city", "").lower() != "online"]
    online_unstop = [u for u in unstop_items if u.get("city", "").lower() == "online"]
    records.extend(local_unstop)
    records.extend(online_unstop[:2])

    # Keep only items with explicit fresher/entry-level signals, ranked highest first
    scored = [(fresher_relevance_score(r), r) for r in records]
    scored = [pair for pair in scored if pair[0] >= 3]
    # Add light daily tie-breaker shuffle among equal scores
    rng = random.Random(f"{TODAY}-{scope['key']}")
    scored.sort(key=lambda x: (x[0], rng.random()), reverse=True)
    max_items = scope.get("max_items", MAX_ITEMS_PER_SCOPE)
    return [r for _, r in scored[:max_items]]


def build_chunk_prompt(scope: dict, items: list[dict]) -> str:
    context_blocks = []
    for i, p in enumerate(items, 1):
        context_blocks.append(
            f"=== ITEM {i} | SOURCE: {p['source']} | {p['name']} ({p['city']}) ===\n"
            f"VERIFIED LIVE URL: {p['url']}\n"
            f"{p['content']}\n"
        )
    live_context = "\n".join(context_blocks)

    return f"""You are a STRICT IT fresher job extractor for {scope['region']}, India.
Below are {len(items)} live records fetched today from Official Company Career Pages, LinkedIn Jobs, and Unstop.

STRICT RULES (DO NOT VIOLATE):
1. Include a job ONLY if its fetched text EXPLICITLY confirms an active IT / Software / AI / Data / Web / Mobile / QA / UI-UX role that accepts:
   Trainee, Intern, Internship, Fresher, Junior, Entry level, OR experience starting from 0 (e.g. "0-6 Months", "0-1 Year", "0-2 Years", "0+ Years", "Fresher").
   NEVER add "/ 0-1 Years" if the page actually says "1 to 4 years" or "at least 1 year" — SKIP that job!
2. EXCLUDE any job whose description asks for 1+ years, 2+ years, 3+ years minimum experience (even if titled "Senior/Junior"), OR non-IT roles (sales, SDR, BDR, BDE, business development, telecalling, HR/recruitment, client service, industrial/manufacturing engineering).
3. NEVER guess or invent a job title, salary, or email from memory! Use "email" ONLY if that exact email address appears verbatim in the fetched text above; otherwise leave "email" as "".
4. Use ONLY exact URLs from "VERIFIED LIVE URL" or "RELEVANT LINKS ON PAGE".
5. Return ONLY a valid JSON array (no markdown fences, no extra prose). If none qualify, return [].

Each JSON item must have these exact keys:
{{
  "company": "Company Name",
  "source": "Official Career Page / LinkedIn / Unstop",
  "tagline": "Short type | City",
  "location": "City, State",
  "type": "Trainee / Internship / Fresher / Entry Level",
  "duration": "Full Time / 6 Months / Permanent",
  "headline": "Short catchy headline using the REAL role title found in text",
  "positions": ["Exact Role Title (Exact Exp shown, e.g. 0-2 Years / Fresher)"],
  "benefits": ["Benefit 1", "Benefit 2", "Benefit 3"],
  "apply_url": "EXACT URL from data",
  "email": "Email from data if present else empty string"
}}

LIVE DATA:
{live_context}"""


def call_gemini_free_tier(client: genai.Client, prompt: str) -> list[dict]:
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
                # Permanent/quota errors skip straight to fallback model; 503/504/network retry with backoff
                if any(code in msg for code in ("429", "RESOURCE_EXHAUSTED", "404", "NOT_FOUND", "400", "INVALID_ARGUMENT")):
                    break
                if attempt < MAX_RETRIES:
                    wait_s = (2 ** attempt) + random.uniform(1.0, 2.5)
                    print(f"   ⏳ Retrying {model_name} in {wait_s:.1f}s...")
                    time.sleep(wait_s)
    raise RuntimeError(f"All Gemini models failed: {last_err}")


def normalize_company_key(name: str) -> str:
    base = (name or "").split("(")[0].strip().lower()
    base = re.sub(r"\b(pvt|private|ltd|limited|llp|inc|solutions|technologies|technology|infotech|software|india)\b", "", base)
    return re.sub(r"[^a-z0-9]", "", base)


def is_location_allowed_for_scope(scope_key: str, location_text: str) -> bool:
    """Reject jobs whose explicit city belongs exclusively to the twin city (Ahmedabad vs Gandhinagar)."""
    loc = re.sub(r"(?:sarkhej|visat)\s*[-–]\s*gandhinagar", "sg_hwy", (location_text or "").lower())
    has_gnr = any(k in loc for k in ("gandhinagar", "gift city", "gift-city", "infocity", "kudasan", "sargasan", "raysan", "koba"))
    has_ahm = "ahmedabad" in loc
    if scope_key == "gnr" and has_ahm and not has_gnr:
        return False
    if scope_key == "ahm" and has_gnr and not has_ahm:
        return False
    return True


NON_IT_ROLE_RE = re.compile(
    r"\b(sales|sdr|bdr|bde|business\s+development|client\s+service|recruiter|talent\s+acquisition|"
    r"telecall\w*|tele\s*sales|telesales|industrial\s+engineer\w*|accountant|hr\s+intern|hr\s+executive|"
    r"counselor|counsellor)\b",
    re.I,
)


def is_role_and_exp_valid(role_text: str) -> bool:
    """Reject obvious non-IT/sales/recruitment titles and min 1+ yr experience roles."""
    txt = (role_text or "").strip()
    if not txt:
        return True
    if NON_IT_ROLE_RE.search(txt):
        return False
    if re.search(r"\b(?:senior|sr\.?)\s*/?\s*junior\b", txt, re.I) and re.search(r"\b[1-9]\s*(?:to|-|\+)\s*\d*\s*year", txt, re.I):
        return False
    if re.search(r"\(\s*[1-9]\s*(?:to|-|\+)\s*\d*\s*(?:year|yr)s?", txt, re.I) and not re.search(r"\b(?:0|fresher)\b", txt, re.I):
        return False
    return True


def parse_existing_job_blocks(filepath: str, scope_key: str = "") -> list[dict]:
    """Read existing job blocks from today's markdown file so hourly runs merge instead of overwriting."""
    if not os.path.exists(filepath):
        return []
    with open(filepath, "r", encoding="utf-8") as f:
        text = f.read()
    parts = re.split(r"(?=^###\s*🚨\s*IT JOBS\b)", text, flags=re.M)
    existing = []
    for raw in parts:
        raw = raw.strip()
        if not raw.startswith("###"):
            continue
        block = re.split(r"\r?\n---\s*(?:\r?\n|$)|\r?\n##\s+📊", raw)[0].strip()
        comp_m = re.search(r"^🏢\s*Company:\s*(.+)$", block, re.M)
        loc_m = re.search(r"^📍\s*Location:\s*(.+)$", block, re.M)
        role_m = re.search(r"^\*\s*(.+)$", block, re.M)
        type_m = re.search(r"^💼\s*Type:\s*(.+)$", block, re.M)
        url_m = re.search(r"Apply Here:\s*(https?://\S+)", block)
        if not comp_m:
            continue
        loc_text = loc_m.group(1).strip() if loc_m else ""
        role_text = role_m.group(1).strip() if role_m else "Fresher"
        if scope_key and not is_location_allowed_for_scope(scope_key, f"{loc_text} {comp_m.group(1)}"):
            continue
        if scope_key and not is_role_and_exp_valid(role_text):
            continue
        comp_display = comp_m.group(1).split("(")[0].strip()
        existing.append({
            "key": normalize_company_key(comp_display),
            "url": (url_m.group(1).strip() if url_m else ""),
            "company": comp_display,
            "role": (role_m.group(1).strip() if role_m else "Fresher"),
            "type": (type_m.group(1).strip() if type_m else "Fresher"),
            "block": block,
        })
    return existing


def get_sibling_company_keys(scope_key: str) -> set[str]:
    """Prevent the same company from appearing in both Ahmedabad and Gandhinagar on the same day."""
    sibling = {"ahm": "gnr", "gnr": "ahm"}.get(scope_key)
    if not sibling:
        return set()
    sib_scope = next((s for s in SCOPES if s["key"] == sibling), None)
    if not sib_scope:
        return set()
    return {e["key"] for e in parse_existing_job_blocks(sib_scope["output_file"], sib_scope["key"]) if e.get("key")}


def build_job_block(scope: dict, j: dict) -> dict:
    positions_md = "\n".join(f"* {p}" for p in (j.get("positions") or ["Fresher / Trainee Role"]))
    benefits_md = "\n".join(f"* {b}" for b in (j.get("benefits") or [
        "Work on live industry projects",
        "Learn from experienced mentors",
        "Build a strong career foundation",
    ])[:3])
    email_line = f"\n📧 Direct Email: {j['email']}" if j.get("email") else ""
    src_badge = f" [{j['source']}]" if j.get("source") else ""
    block = (
        f"### 🚨 {scope['title']} | FRESHER & TRAINEE OPPORTUNITIES\n\n"
        f"🔥 {j.get('headline', j['company'] + ' Is Hiring Freshers – Apply Now!')}\n\n"
        f"🏢 Company: {j['company']} ({j.get('tagline', scope['region'])})\n"
        f"📍 Location: {j.get('location', scope['region'])}\n"
        f"💼 Type: {j.get('type', 'Trainee / Fresher')}{src_badge}\n"
        f"⏳ Duration: {j.get('duration', 'Full Time')}\n\n"
        f"🔹 Open Positions:\n\n"
        f"{positions_md}\n\n"
        f"🌟 Opportunity to:\n\n"
        f"{benefits_md}\n\n"
        f"⚡ Apply Now – Limited Seats!\n\n"
        f"📩 Apply Here: {j['apply_url']}{email_line}"
    )
    first_role = (j.get("positions") or ["Fresher"])[0]
    return {
        "key": normalize_company_key(j.get("company", "")),
        "url": j["apply_url"],
        "company": j["company"],
        "role": first_role,
        "type": j.get("type", "Fresher"),
        "block": block,
    }


def write_scope_markdown(scope: dict, entries: list[dict]) -> int:
    if not entries:
        return 0
    filepath = scope["output_file"]
    header = (
        f"# 🚨 {scope['title']} – Daily Alert | {TODAY_DISPLAY}\n"
        f"> 🤖 Multi-Source Verified (Career Pages + LinkedIn + Unstop + Master Directory)  \n"
        f"> 🌐 HTTP 200 Live Checked | ✅ Strict Fresher & 0–2 Yrs Only\n\n"
        f"---\n\n"
    )
    table_rows = [
        f"| {idx} | {e['company']} | {e['role']} | {e['type']} | {e['url']} |"
        for idx, e in enumerate(entries, 1)
    ]
    table = (
        "## 📊 Quick Summary\n\n"
        "| # | Company | Role | Type | Apply Link |\n"
        "|---|---|---|---|---|\n"
        + "\n".join(table_rows)
        + f"\n\n*Generated on {TODAY_DISPLAY} | Verified Links Only*\n"
    )
    full_content = header + "\n\n---\n\n".join(e["block"] for e in entries) + "\n\n---\n\n" + table
    with open(filepath, "w", encoding="utf-8") as f:
        f.write(full_content)
    return len(entries)


def merge_and_save_jobs(scope: dict, new_jobs: list[dict], cross_city_keys: set[str]) -> int:
    filepath = scope["output_file"]
    existing_entries = parse_existing_job_blocks(filepath, scope["key"])
    seen_keys = {e["key"] for e in existing_entries if e.get("key")} | cross_city_keys
    seen_urls = {e["url"] for e in existing_entries if e.get("url")}

    added_entries = []
    for j in new_jobs:
        comp_key = normalize_company_key(j.get("company", ""))
        url = (j.get("apply_url") or "").strip()
        if not comp_key or not url:
            continue
        if not is_location_allowed_for_scope(scope["key"], f"{j.get('location', '')} {j.get('tagline', '')}"):
            print(f"   ⏭️ Skipped {j.get('company')} for {scope['region']} (city mismatch: {j.get('location', '')})")
            continue
        if comp_key in seen_keys or url in seen_urls:
            continue
        seen_keys.add(comp_key)
        seen_urls.add(url)
        added_entries.append(build_job_block(scope, j))

    all_entries = existing_entries + added_entries
    if not all_entries:
        return 0

    write_scope_markdown(scope, all_entries)
    print(f"✅ Merged +{len(added_entries)} new (total {len(all_entries)}) verified jobs → {filepath}")
    return len(added_entries)


def sync_all_gujarat_rollup() -> int:
    """Keep All Gujarat daily file synced as union of Surat/Vadodara/Rajkot + Ahmedabad + Gandhinagar."""
    guj_scope = next((s for s in SCOPES if s["key"] == "guj"), None)
    ahm_scope = next((s for s in SCOPES if s["key"] == "ahm"), None)
    gnr_scope = next((s for s in SCOPES if s["key"] == "gnr"), None)
    if not (guj_scope and ahm_scope and gnr_scope):
        return 0

    ahm_entries = parse_existing_job_blocks(ahm_scope["output_file"], "ahm")
    gnr_entries = parse_existing_job_blocks(gnr_scope["output_file"], "gnr")
    guj_entries = parse_existing_job_blocks(guj_scope["output_file"], "guj")

    ahm_gnr_keys = {e["key"] for e in (ahm_entries + gnr_entries) if e.get("key")}
    rest_guj_entries = [e for e in guj_entries if e.get("key") not in ahm_gnr_keys]

    merged = []
    seen_keys = set()
    seen_urls = set()
    for entry in rest_guj_entries + ahm_entries + gnr_entries:
        k = entry.get("key", "")
        u = entry.get("url", "")
        if not k or not u or k in seen_keys or u in seen_urls:
            continue
        seen_keys.add(k)
        seen_urls.add(u)
        normalized_block = re.sub(
            r"^###\s*🚨\s*IT JOBS\s+[A-Z]+",
            f"### 🚨 {guj_scope['title']}",
            entry["block"],
            count=1,
            flags=re.M,
        )
        merged.append({**entry, "block": normalized_block})

    if not merged:
        return 0
    total = write_scope_markdown(guj_scope, merged)
    print(f"🗺️  Synced All Gujarat roll-up ({len(rest_guj_entries)} Surat/Vadodara/Rajkot/other + {len(ahm_entries)} AHM + {len(gnr_entries)} GNR = {total} total) → {guj_scope['output_file']}")
    return total


def extract_jobs_from_items(client: genai.Client, scope: dict, items: list[dict], existing_keys: set[str]) -> list[dict]:
    verified_jobs = []
    seen_companies = set(existing_keys)
    max_jobs = scope.get("max_jobs", MAX_JOBS_PER_CITY)
    for i in range(0, len(items), CHUNK_SIZE):
        chunk = items[i : i + CHUNK_SIZE]
        chunk_urls = {it["url"].strip() for it in chunk if it.get("url")}
        chunk_emails = set()
        for it in chunk:
            c = it.get("content") or ""
            chunk_urls.update(re.findall(r"->\s*(https?://\S+)", c))
            chunk_urls.update(re.findall(r"VERIFIED LIVE URL:\s*(https?://\S+)", c))
            chunk_emails.update(e.lower() for e in re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", c))

        print(f"\n🔹 Processing chunk {i // CHUNK_SIZE + 1} ({len(chunk)} items)...")
        try:
            chunk_jobs = call_gemini_free_tier(client, build_chunk_prompt(scope, chunk))
        except Exception as err:
            print(f"⚠️  Skipping chunk {i // CHUNK_SIZE + 1} for {scope['key']} after retries failed: {err}")
            continue
        for job in chunk_jobs:
            comp_key = normalize_company_key(job.get("company", ""))
            apply_url = (job.get("apply_url") or "").strip()
            role_combo = f"{job.get('headline', '')} {' '.join(job.get('positions') or [])}"
            if not is_location_allowed_for_scope(scope["key"], f"{job.get('location', '')} {job.get('tagline', '')}"):
                print(f"   ⏭️ Filtered city mismatch for {scope['key']}: {job.get('company')} ({job.get('location', '')})")
                continue
            if not is_role_and_exp_valid(role_combo):
                print(f"   ⏭️ Filtered non-IT/exp mismatch for {scope['key']}: {job.get('company')} ({role_combo[:80]})")
                continue
            if not apply_url or (chunk_urls and apply_url not in chunk_urls):
                print(f"   ⏭️ Filtered unverified URL for {scope['key']}: {job.get('company')} ({apply_url})")
                continue
            if job.get("email") and job["email"].strip().lower() not in chunk_emails:
                job["email"] = ""
            if comp_key and comp_key not in seen_companies:
                seen_companies.add(comp_key)
                verified_jobs.append(job)
        if len(verified_jobs) >= max_jobs:
            break
        if i + CHUNK_SIZE < len(items):
            time.sleep(5)
    return verified_jobs


def run_csv_batch(batch_num: int, dry_scrape: bool = False):
    if not os.path.exists(CSV_MASTER_PATH):
        raise FileNotFoundError(f"Master CSV JSON not found: {CSV_MASTER_PATH}")
    with open(CSV_MASTER_PATH, "r", encoding="utf-8") as f:
        master = json.load(f)

    batch_entries = [x for x in master if int(x.get("batch", 0)) == batch_num]
    print(f"\n{'='*60}")
    print(f"  CSV Batch {batch_num}/5 Scan ({len(batch_entries)} companies) – {TODAY_DISPLAY}")
    print(f"{'='*60}\n")

    client = None if dry_scrape else genai.Client(
        api_key=GEMINI_API_KEY,
        http_options=types.HttpOptions(timeout=60000),
    )
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    for scope_key in ("ahm", "gnr"):
        scope = next(s for s in SCOPES if s["key"] == scope_key)
        scoped_rows = [x for x in batch_entries if x.get("scope") == scope_key]
        if not scoped_rows:
            continue

        # Skip companies already present in today's file or twin-city file
        existing_keys = {e["key"] for e in parse_existing_job_blocks(scope["output_file"], scope_key)} | get_sibling_company_keys(scope_key)
        to_fetch = [
            (r["company"], r["city"], r["career_url"])
            for r in scoped_rows
            if normalize_company_key(r["company"]) not in existing_keys
        ]
        if not to_fetch:
            print(f"📍 {scope['title']}: all batch {batch_num} companies already covered today.")
            continue

        print(f"\n📍 Fetching {len(to_fetch)} CSV career pages for {scope['title']} (Batch {batch_num})...")
        fetched = []
        with ThreadPoolExecutor(max_workers=10) as pool:
            futs = [pool.submit(fetch_company_page, c) for c in to_fetch]
            for fut in as_completed(futs):
                res = fut.result()
                if res:
                    fetched.append(res)

        scored = [(fresher_relevance_score(r), r) for r in fetched]
        hot_items = [r for sc, r in sorted(scored, key=lambda x: x[0], reverse=True) if sc >= 3][:MAX_ITEMS_PER_SCOPE]
        print(f"   🔥 Hot fresher-keyword pages matching in Batch {batch_num} ({scope_key}): {len(hot_items)} / {len(fetched)}")

        if dry_scrape:
            for idx, it in enumerate(hot_items, 1):
                print(f"   [{idx}] {it['name']} ({it['city']}) → {it['url']}")
            continue

        if not hot_items:
            continue

        new_jobs = extract_jobs_from_items(client, scope, hot_items, existing_keys)
        if new_jobs:
            merge_and_save_jobs(scope, new_jobs, get_sibling_company_keys(scope_key))
        else:
            print(f"ℹ️  No explicit 0–2 yr fresher roles confirmed by AI in Batch {batch_num} ({scope_key}).")

    if not dry_scrape:
        sync_all_gujarat_rollup()


def run(selected_scopes: list[str] | None = None, dry_scrape: bool = False, csv_batch: int = 0):
    if not dry_scrape and not GEMINI_API_KEY:
        raise ValueError("GEMINI_API_KEY not set. Set env var or run with --dry-scrape to test live sources.")

    if csv_batch:
        run_csv_batch(csv_batch, dry_scrape=dry_scrape)
        return

    print(f"\n{'='*60}")
    print(f"  IT Jobs India Multi-Source Agent – {TODAY_DISPLAY}")
    print(f"{'='*60}\n")

    client = None if dry_scrape else genai.Client(
        api_key=GEMINI_API_KEY,
        http_options=types.HttpOptions(timeout=60000),
    )
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    active_scopes = [s for s in SCOPES if not selected_scopes or s["key"] in selected_scopes]
    for scope in active_scopes:
        print(f"\n📍 Gathering live sources for {scope['title']}...")
        items = gather_all_sources(scope)
        print(f"   📦 Total live records gathered: {len(items)}")

        if dry_scrape:
            for idx, it in enumerate(items[:10], 1):
                print(f"   [{idx}] {it['source']} | {it['name']} ({it['city']}) → {it['url']}")
            continue

        if not items:
            print(f"⚠️  No live items fetched for {scope['title']}; skipping.")
            continue

        existing_keys = {e["key"] for e in parse_existing_job_blocks(scope["output_file"], scope["key"])} | get_sibling_company_keys(scope["key"])
        if scope["key"] == "guj":
            ahm_s = next(s for s in SCOPES if s["key"] == "ahm")
            gnr_s = next(s for s in SCOPES if s["key"] == "gnr")
            existing_keys |= {e["key"] for e in parse_existing_job_blocks(ahm_s["output_file"], "ahm")}
            existing_keys |= {e["key"] for e in parse_existing_job_blocks(gnr_s["output_file"], "gnr")}
        verified_jobs = extract_jobs_from_items(client, scope, items, existing_keys)
        if not verified_jobs:
            print(f"⚠️  No new explicit fresher jobs extracted for {scope['title']} today; keeping existing file if any.")
            continue

        max_jobs = scope.get("max_jobs", MAX_JOBS_PER_CITY)
        merge_and_save_jobs(scope, verified_jobs[:max_jobs], get_sibling_company_keys(scope["key"]))

    if not dry_scrape and any(s["key"] in ("ahm", "gnr", "guj") for s in active_scopes):
        sync_all_gujarat_rollup()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Multi-source IT fresher job search agent")
    parser.add_argument("--scope", help="Comma-separated scopes (e.g. ahm,pune,blr)", default="")
    parser.add_argument("--csv-batch", type=int, default=0, help="Run CSV company directory batch 1..5")
    parser.add_argument("--dry-scrape", action="store_true", help="Only test live scraping without calling Gemini")
    args = parser.parse_args()
    sel = [x.strip().lower() for x in args.scope.split(",") if x.strip()] if args.scope else None
    run(selected_scopes=sel, dry_scrape=args.dry_scrape, csv_batch=args.csv_batch)
