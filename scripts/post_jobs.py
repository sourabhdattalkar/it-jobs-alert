"""
IT Jobs Ahmedabad – Telegram & WhatsApp Job Poster
==================================================
Reads today's daily_jobs/jobs_YYYY-MM-DD.md file, parses individual job
alerts, sends the next unposted job (or all jobs) to configured Telegram
chats/channels, and exports WhatsApp-ready messages.

Usage:
  python scripts/post_jobs.py                   # Post next unposted job
  python scripts/post_jobs.py --mode all        # Post all remaining jobs
  python scripts/post_jobs.py --dry-run         # Preview without sending
  python scripts/post_jobs.py --whatsapp-only   # Only generate WhatsApp txt
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DAILY_DIR = os.path.join(BASE_DIR, "daily_jobs")
LOGS_DIR = os.path.join(BASE_DIR, "logs")
CONFIG_PATH = os.path.join(BASE_DIR, "telegram_config.json")

IST = timezone(timedelta(hours=5, minutes=30))


def today_str() -> str:
    return datetime.now(IST).strftime("%Y-%m-%d")


def load_config() -> dict:
    if not os.path.exists(CONFIG_PATH):
        raise FileNotFoundError(
            f"Missing {CONFIG_PATH}. Copy telegram_config.example.json to telegram_config.json and fill your token & chat_ids."
        )
    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def parse_jobs(md_path: str) -> list[str]:
    """Extract individual job alert blocks from the daily markdown file."""
    with open(md_path, "r", encoding="utf-8") as f:
        content = f.read()

    # Split on the job heading marker (supports Ahmedabad, Gujarat, etc.)
    pattern = re.compile(r"(?=^###\s*🚨\s*IT JOBS\b)", re.MULTILINE)
    parts = pattern.split(content)

    jobs: list[str] = []
    for part in parts:
        part = part.strip()
        if not part.startswith("###"):
            continue
        # Stop before any summary section or horizontal rule divider
        block = re.split(r"\n---\s*(?:\n|$)|\n##\s+📊", part, maxsplit=1)[0].strip()
        if block:
            jobs.append(block)
    return jobs


def format_for_telegram(raw_block: str) -> str:
    """Clean markdown heading/bullets into crisp plain-text Telegram message."""
    lines = []
    for line in raw_block.splitlines():
        if line.startswith("### "):
            lines.append(line[4:].strip())
        elif line.startswith("* "):
            lines.append("• " + line[2:].strip())
        else:
            lines.append(line)
    return "\n".join(lines).strip()


def format_for_whatsapp(raw_block: str) -> str:
    """Format a job block using WhatsApp bold syntax (*text*)."""
    lines = []
    for line in raw_block.splitlines():
        if line.startswith("### "):
            lines.append("*" + line[4:].strip() + "*")
        elif line.startswith("🔥 "):
            lines.append("*" + line.strip() + "*")
        elif line.startswith("* "):
            lines.append("• " + line[2:].strip())
        else:
            lines.append(line)
    return "\n".join(lines).strip()


def export_whatsapp_file(jobs: list[str], date_str: str, prefix: str = "") -> str:
    os.makedirs(DAILY_DIR, exist_ok=True)
    out_path = os.path.join(DAILY_DIR, f"whatsapp_{prefix}{date_str}.txt")
    blocks = []
    for idx, job in enumerate(jobs, start=1):
        blocks.append(f"--- JOB {idx} ---\n\n{format_for_whatsapp(job)}")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n\n" + ("=" * 40) + "\n\n".join([""] + blocks) + "\n")
    return out_path


def load_sent_state(state_path: str) -> dict:
    if os.path.exists(state_path):
        with open(state_path, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"sent_indices": [], "history": []}


def save_sent_state(state_path: str, state: dict) -> None:
    os.makedirs(os.path.dirname(state_path), exist_ok=True)
    with open(state_path, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2, ensure_ascii=False)


def send_telegram_message(
    bot_token: str, chat_id: str, text: str, disable_preview: bool = True
) -> dict:
    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    payload = json.dumps(
        {
            "chat_id": chat_id,
            "text": text,
            "disable_web_page_preview": disable_preview,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        url, data=payload, headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Telegram API HTTP {e.code} for chat_id={chat_id}: {detail}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Post Ahmedabad IT jobs to Telegram & export WhatsApp text")
    parser.add_argument("--file", help="Path to daily jobs markdown file (defaults to today's file)")
    parser.add_argument("--mode", choices=["next", "all"], default="next", help="Post next unsent job or all remaining jobs")
    parser.add_argument("--force", action="store_true", help="Ignore sent state and re-send from index 0")
    parser.add_argument("--dry-run", action="store_true", help="Print what would be sent without calling Telegram API")
    parser.add_argument("--whatsapp-only", action="store_true", help="Only export WhatsApp text file")
    args = parser.parse_args()

    date_str = today_str()
    md_path = args.file or os.path.join(DAILY_DIR, f"jobs_{date_str}.md")
    if not os.path.exists(md_path):
        print(f"[ERROR] Jobs file not found: {md_path}")
        return 1

    jobs = parse_jobs(md_path)
    if not jobs:
        print(f"[WARN] No job blocks found in {md_path}")
        return 1

    wa_prefix = "gujarat_" if "gujarat" in os.path.basename(md_path).lower() else ""
    wa_path = export_whatsapp_file(jobs, date_str, prefix=wa_prefix)
    print(f"[OK] Parsed {len(jobs)} jobs from {os.path.basename(md_path)}")
    print(f"[OK] WhatsApp-ready file saved: {wa_path}")

    if args.whatsapp_only:
        return 0

    config = load_config()
    bot_token = config["bot_token"]
    chat_ids = config["chat_ids"]
    disable_preview = config.get("disable_web_page_preview", True)

    state_path = os.path.join(LOGS_DIR, f"sent_state_{date_str}.json")
    state = {"sent_indices": [], "history": []} if args.force else load_sent_state(state_path)
    sent_set = set(state.get("sent_indices", []))

    pending_indices = [i for i in range(len(jobs)) if i not in sent_set]
    if not pending_indices:
        print(f"[INFO] All {len(jobs)} jobs for {date_str} have already been posted today.")
        return 0

    to_send = pending_indices if args.mode == "all" else [pending_indices[0]]

    for idx in to_send:
        msg = format_for_telegram(jobs[idx])
        print(f"\n--- Job {idx + 1}/{len(jobs)} ---")
        if args.dry_run:
            print(msg)
            continue

        for chat_id in chat_ids:
            res = send_telegram_message(bot_token, str(chat_id), msg, disable_preview)
            msg_id = res.get("result", {}).get("message_id")
            print(f"[SENT] Job {idx + 1} -> chat_id={chat_id} (message_id={msg_id})")

        state["sent_indices"].append(idx)
        state["history"].append(
            {
                "job_index": idx,
                "sent_at_ist": datetime.now(IST).isoformat(),
                "chat_ids": chat_ids,
            }
        )
        save_sent_state(state_path, state)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
