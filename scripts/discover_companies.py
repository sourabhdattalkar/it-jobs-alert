"""
Discover & verify live HTTP-200 career pages from data/companies_raw.csv.
Outputs clean, deduplicated, strictly separated Ahmedabad (`ahm`) and
Gandhinagar (`gnr`) entries into data/companies_csv_master.json, split into
5 balanced batches for hourly GitHub Actions runs.
"""

import csv
import json
import os
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from html import unescape
from urllib.parse import urljoin, urlparse

import requests

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RAW_CSV = os.path.join(ROOT_DIR, "data", "companies_raw.csv")
OUT_JSON = os.path.join(ROOT_DIR, "data", "companies_csv_master.json")

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    )
}

CAREER_PATHS = [
    "/careers",
    "/career",
    "/careers/",
    "/career/",
    "/career.html",
    "/careers.html",
    "/current-openings",
    "/opportunities",
    "/jobs",
]


def normalize_url(raw: str) -> str:
    s = (raw or "").strip().lstrip("\\").strip()
    if not s or "@" in s:
        return ""
    low = s.lower()
    if any(bad in low for bad in ("share.google", "linkedin.com", "docs.google", "error", "http")):
        if not low.startswith("http"):
            return ""
    if any(bad in low for bad in ("share.google", "linkedin.com", "docs.google", "freshers:", "innovatics", "company level")):
        return ""
    if not low.startswith(("http://", "https://")):
        if "." in s and " " not in s:
            s = "https://" + s
        else:
            return ""
    try:
        p = urlparse(s)
        if not p.netloc or "." not in p.netloc:
            return ""
        return f"{p.scheme}://{p.netloc}".rstrip("/")
    except Exception:
        return ""


def root_domain(url: str) -> str:
    host = urlparse(url).netloc.lower()
    return re.sub(r"^www\.", "", host)


def classify_scope(city: str, area: str, address: str) -> str | None:
    c = (city or "").strip().lower()
    a = (area or "").strip().lower()
    addr = (address or "").strip().lower()
    # Strip highway names ("Sarkhej - Gandhinagar Hwy", "Visat-Gandhinagar Highway") so AHM SG-Highway offices stay AHM
    addr_clean = re.sub(r"(sarkhej[\s\-–—]+gandhinagar|visat[\s\-–—]+gandhinagar)[^,]*", " sg_highway ", addr)
    combined = f"{c} {a} {addr_clean}"

    # Exclude explicitly out-of-region hubs
    if any(x in c for x in ("pune", "nagpur", "kochi", "cochin", "hyderabad", "bengaluru", "bangalore", "mumbai", "vadodara")):
        return None
    if any(x in combined for x in ("maharashtra", "maharastra", "kerala", "telangana", "karnataka")):
        return None

    # Gandhinagar / GIFT City / Infocity strictly separated (excluding Brainvire Bodakdev typo row)
    if "bodakdev" in a or "ahmedabad" in c or "ahmedadabad" in c:
        return "ahm"
    gnr_markers = ("gandhinagar", "gift city", "gift-city", "tec-city", "infocity", "kudasan", "sargasan", "sector 25")
    if any(m in c for m in ("gandhinagar", "gift")) or any(m in a for m in gnr_markers) or any(m in addr_clean for m in ("gandhinagar", "tec-city", "gift city", "gift two", "gift one", "infocity", "kudasan", "sargasan")):
        return "gnr"

    if "ahmedabad" in addr_clean:
        return "ahm"
    return None


def find_career_url(item: dict) -> dict | None:
    base = item["base_url"]
    session = requests.Session()
    session.headers.update(HEADERS)

    # 1. Try homepage first to get canonical URL + discover exact career link
    homepage_html = ""
    final_base = base
    try:
        hr = session.get(base, timeout=8, allow_redirects=True)
        if hr.status_code == 200 and len(hr.text) > 300:
            homepage_html = hr.text
            p = urlparse(hr.url)
            final_base = f"{p.scheme}://{p.netloc}".rstrip("/")
    except Exception:
        # Try toggling www. if initial connection failed
        alt = base.replace("://", "://www.") if "://www." not in base else base.replace("://www.", "://")
        try:
            hr = session.get(alt, timeout=8, allow_redirects=True)
            if hr.status_code == 200 and len(hr.text) > 300:
                homepage_html = hr.text
                p = urlparse(hr.url)
                final_base = f"{p.scheme}://{p.netloc}".rstrip("/")
        except Exception:
            return None

    candidates = []
    if homepage_html:
        for href, label in re.findall(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', homepage_html, re.I | re.S):
            lbl = re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", label))).strip().lower()
            h_low = href.lower()
            if any(k in h_low for k in ("career", "current-opening", "current_opening", "openings", "opportunities", "jobs", "join-us")) and "/blog" not in h_low and "/work/" not in h_low:
                full = urljoin(final_base + "/", href)
                if full.startswith("http") and root_domain(full) == root_domain(final_base):
                    if not full.endswith((".pdf", ".jpg", ".png", ".svg")):
                        candidates.append(full)

    for path in CAREER_PATHS:
        candidates.append(final_base + path)

    seen = set()
    for url in candidates:
        norm_u = url.split("#")[0]
        if norm_u in seen:
            continue
        seen.add(norm_u)
        try:
            r = session.get(norm_u, timeout=7, allow_redirects=True)
            if r.status_code == 200 and len(r.text) > 400:
                low = r.text.lower()
                if any(w in low for w in ("career", "opening", "position", "apply", "job", "resume", "intern", "trainee", "hiring")):
                    return {
                        "company": item["company"],
                        "scope": item["scope"],
                        "city": "Gandhinagar" if item["scope"] == "gnr" else "Ahmedabad",
                        "area": item["area"],
                        "career_url": r.url,
                        "domain": root_domain(r.url),
                        "hr_email": item["hr_email"],
                    }
        except Exception:
            continue

    # Fallback: if homepage itself clearly shows careers/hiring info
    if homepage_html and any(w in homepage_html.lower() for w in ("we are hiring", "current openings", "send your resume")):
        return {
            "company": item["company"],
            "scope": item["scope"],
            "city": "Gandhinagar" if item["scope"] == "gnr" else "Ahmedabad",
            "area": item["area"],
            "career_url": final_base,
            "domain": root_domain(final_base),
            "hr_email": item["hr_email"],
        }
    return None


def main():
    candidates_by_domain = {}
    skipped_city = 0
    skipped_url = 0

    with open(RAW_CSV, "r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            name = re.sub(r"^\.\s*", "", (row.get("Company Name") or "").strip())
            if not name:
                continue
            scope = classify_scope(row.get("City", ""), row.get("Area", ""), row.get("Address", ""))
            if not scope:
                skipped_city += 1
                continue
            base_url = normalize_url(row.get("Website", ""))
            if not base_url:
                skipped_url += 1
                continue
            dom = root_domain(base_url)
            hr_email = (row.get("HR Email ID") or row.get("Compnay Email id") or "").strip()
            if "@" not in hr_email or "http" in hr_email.lower():
                hr_email = ""
            # Deduplicate by root domain; prefer gnr if same domain appears in gnr explicitly? Keep first seen cleanly.
            if dom not in candidates_by_domain:
                candidates_by_domain[dom] = {
                    "company": name,
                    "scope": scope,
                    "area": (row.get("Area") or "").strip(),
                    "base_url": base_url,
                    "hr_email": hr_email.replace("mailto:", "").strip(),
                }

    unique_list = list(candidates_by_domain.values())
    print(f"Parsed CSV → {len(unique_list)} unique domains (skipped non-AHM/GNR: {skipped_city}, bad/missing URL: {skipped_url})")
    print("Probing websites & career pages in parallel (this takes ~15-25s)...")

    verified = []
    with ThreadPoolExecutor(max_workers=20) as pool:
        futs = [pool.submit(find_career_url, item) for item in unique_list]
        for fut in as_completed(futs):
            res = fut.result()
            if res:
                verified.append(res)

    verified.sort(key=lambda x: (x["scope"], x["company"].lower()))

    # Assign 5 balanced batches (1..5) across all verified companies
    for idx, entry in enumerate(verified):
        entry["batch"] = (idx % 5) + 1

    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(verified, f, indent=2, ensure_ascii=False)

    ahm_cnt = sum(1 for x in verified if x["scope"] == "ahm")
    gnr_cnt = sum(1 for x in verified if x["scope"] == "gnr")
    print(f"\n✅ Saved {len(verified)} live HTTP-200 career pages → {OUT_JSON}")
    print(f"   📍 Ahmedabad (ahm): {ahm_cnt} companies")
    print(f"   📍 Gandhinagar (gnr): {gnr_cnt} companies")
    for b in range(1, 6):
        b_cnt = sum(1 for x in verified if x["batch"] == b)
        print(f"   📦 Batch {b}: {b_cnt} companies")


if __name__ == "__main__":
    main()
