"""
Laptop-Only Admin Dashboard: Bot Stats & Feedback Viewer
=======================================================
Reads stats locally from logs/bot_stats.json + feedback/feedback.csv,
OR from your 24/7 Cloudflare Worker when configured in telegram_config.json
("cloud_stats_url" & "cloud_admin_key") or via CLI flags:
  python scripts/admin_stats.py
  python scripts/admin_stats.py --url https://your-worker.workers.dev/admin/stats --key YOUR_KEY
"""

import argparse
import csv
import json
import os
import sys
import urllib.request
from datetime import datetime, timedelta, timezone

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
STATS_FILE = os.path.join(BASE_DIR, "logs", "bot_stats.json")
FEEDBACK_CSV = os.path.join(BASE_DIR, "feedback", "feedback.csv")
CONFIG_PATH = os.path.join(BASE_DIR, "telegram_config.json")
IST = timezone(timedelta(hours=5, minutes=30))


def load_cloud_config() -> tuple[str, str]:
    if not os.path.exists(CONFIG_PATH):
        return "", ""
    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        cfg = json.load(f)
    return cfg.get("cloud_stats_url", ""), cfg.get("cloud_admin_key", "")


def fetch_cloud_data(url: str, key: str) -> tuple[dict, list[dict]]:
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {key}",
            "User-Agent": "ITJobsBot-Admin/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as r:
        data = json.loads(r.read().decode("utf-8"))
    return data.get("stats", {}), data.get("feedback", [])


def load_local_data() -> tuple[dict, list[dict]]:
    stats = {}
    if os.path.exists(STATS_FILE):
        with open(STATS_FILE, "r", encoding="utf-8") as f:
            stats = json.load(f)

    rows: list[dict] = []
    if os.path.exists(FEEDBACK_CSV):
        with open(FEEDBACK_CSV, "r", encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
    return stats, rows


def print_dashboard(stats: dict, feedback_rows: list[dict], source: str) -> None:
    today = datetime.now(IST).strftime("%Y-%m-%d")
    print("=" * 60)
    print(f"  IT Jobs Bot – Laptop Admin Dashboard ({source})")
    print("=" * 60)

    if not stats:
        print("\nNo stats recorded yet.")
    else:
        users = stats.get("users", {})
        daily = stats.get("daily", {})
        today_rec = daily.get(today, {"unique_users": [], "interactions": 0, "actions": {}})

        print(f"\nTotal Unique Users   : {len(users)}")
        print(f"Total Interactions   : {stats.get('total_interactions', 0)}")
        print(f"Active Today ({today}): {len(today_rec.get('unique_users', []))} users | {today_rec.get('interactions', 0)} hits")

        print("\n--- Today's Actions ---")
        actions = sorted(today_rec.get("actions", {}).items(), key=lambda x: x[1], reverse=True)
        for act, cnt in actions:
            print(f"  {act:<18} : {cnt}")

        print("\n--- Users ---")
        sorted_users = sorted(users.items(), key=lambda x: x[1].get("interactions", 0), reverse=True)
        for uid, info in sorted_users:
            uname = f"@{info['username']}" if info.get("username") else "-"
            fname = info.get("first_name") or "-"
            print(f"  {uid:<12} | {fname:<16} | {uname:<16} | hits: {info.get('interactions', 0)} | last: {info.get('last_seen_ist', '')}")

    print("\n--- Feedback / Issues ---")
    print(f"  Total Feedback Entries: {len(feedback_rows)}")
    for i, row in enumerate(feedback_rows[-10:], start=1):
        print(f"  {i}. [{row.get('timestamp_ist')}] {row.get('name')} ({row.get('mobile')}): {row.get('feedback')}")
    print("=" * 60)


def main() -> None:
    parser = argparse.ArgumentParser(description="View IT Jobs Bot stats & feedback on your laptop")
    parser.add_argument("--url", help="Cloudflare Worker /admin/stats URL")
    parser.add_argument("--key", help="Cloudflare Worker ADMIN_KEY")
    args = parser.parse_args()

    cfg_url, cfg_key = load_cloud_config()
    url = args.url or cfg_url
    key = args.key or cfg_key

    if url and key:
        stats, rows = fetch_cloud_data(url, key)
        print_dashboard(stats, rows, "24/7 Cloud")
    else:
        stats, rows = load_local_data()
        print_dashboard(stats, rows, "Local")


if __name__ == "__main__":
    main()
