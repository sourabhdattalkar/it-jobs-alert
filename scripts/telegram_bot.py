"""
IT Jobs Ahmedabad & Gujarat – Interactive Telegram Bot
======================================================
Runs continuously and serves jobs from the latest daily markdown files in
daily_jobs/:
  - jobs_YYYY-MM-DD.md          (/jobs)
  - gujarat_jobs_YYYY-MM-DD.md  (/gujobs)

Also collects user feedback / issue reports via /feedback (Name, Mobile,
Feedback/Issue), stores them in feedback/feedback.csv & feedback.jsonl,
and forwards an alert to the admin chat_ids in telegram_config.json.

Uses HTTP Keep-Alive (requests.Session) for fast responses and a lock file
to prevent duplicate instances from causing Telegram 409 Conflict delays.
"""

import csv
import glob
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone

import requests

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

sys.path.insert(0, os.path.dirname(__file__))
from post_jobs import (  # noqa: E402
    BASE_DIR,
    DAILY_DIR,
    LOGS_DIR,
    format_for_telegram,
    format_for_whatsapp,
    load_config,
    parse_jobs,
)

IST = timezone(timedelta(hours=5, minutes=30))
SESSION = requests.Session()
FEEDBACK_DIR = os.path.join(BASE_DIR, "feedback")
STATS_FILE = os.path.join(LOGS_DIR, "bot_stats.json")

SCOPES = {
    "ahm": {"prefix": "jobs_", "label": "Ahmedabad", "switch_cmd": "guj"},
    "guj": {"prefix": "gujarat_jobs_", "label": "All Gujarat", "switch_cmd": "ahm"},
}

FEEDBACK_SESSIONS: dict[int, dict] = {}


def acquire_single_instance_lock():
    """Ensure only one bot poller runs at a time to avoid 409 Conflict."""
    os.makedirs(LOGS_DIR, exist_ok=True)
    lock_path = os.path.join(LOGS_DIR, "telegram_bot.lock")
    lock_file = open(lock_path, "w")
    try:
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(lock_file.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        lock_file.close()
        raise SystemExit(
            "[ERROR] Another telegram_bot.py instance is already running. Exiting to prevent 409 Conflict."
        )
    lock_file.write(str(os.getpid()))
    lock_file.flush()
    return lock_file


def get_latest_jobs_file(scope: str = "ahm") -> tuple[str | None, str]:
    """Return (file_path, date_label) for today's file or newest available file."""
    prefix = SCOPES[scope]["prefix"]
    today = datetime.now(IST).strftime("%Y-%m-%d")
    today_path = os.path.join(DAILY_DIR, f"{prefix}{today}.md")
    if os.path.exists(today_path):
        return today_path, today

    files = sorted(glob.glob(os.path.join(DAILY_DIR, f"{prefix}[0-9]*.md")))
    if not files:
        return None, today
    latest = files[-1]
    date_label = os.path.basename(latest).replace(prefix, "").replace(".md", "")
    return latest, date_label


def extract_apply_url(raw_block: str) -> str | None:
    match = re.search(r"Apply Here:\s*(https?://\S+)", raw_block)
    return match.group(1).strip() if match else None


def extract_company_line(raw_block: str) -> str:
    match = re.search(r"^🔥\s*(.+)$", raw_block, re.MULTILINE)
    return match.group(1).strip() if match else "IT Job Opportunity"


def tg_api(bot_token: str, method: str, payload: dict | None = None, timeout: int = 35) -> dict:
    """Call Telegram Bot API over a persistent Keep-Alive HTTPS session."""
    url = f"https://api.telegram.org/bot{bot_token}/{method}"
    if payload is not None:
        resp = SESSION.post(url, json=payload, timeout=timeout)
    else:
        resp = SESSION.get(url, timeout=timeout)
    if not resp.ok:
        raise requests.HTTPError(
            f"HTTP {resp.status_code} ({method}): {resp.text}", response=resp
        )
    return resp.json()


def build_menu_keyboard() -> dict:
    return {
        "inline_keyboard": [
            [
                {"text": "📍 Ahmedabad Jobs", "callback_data": "job:ahm:0"},
                {"text": "🗺️ All Gujarat Jobs", "callback_data": "job:guj:0"},
            ],
            [
                {"text": "📊 Today Summary", "callback_data": "today"},
                {"text": "📋 All Ahmedabad Jobs", "callback_data": "all:ahm"},
            ],
            [
                {"text": "📝 Feedback / Issue", "callback_data": "feedback"},
            ],
        ]
    }


def build_job_keyboard(scope: str, idx: int, total: int, apply_url: str | None) -> dict:
    rows = []
    if apply_url:
        rows.append([{"text": "🔗 Apply Now (Official Link)", "url": apply_url}])

    nav_row = []
    if idx > 0:
        nav_row.append({"text": "⬅️ Prev", "callback_data": f"job:{scope}:{idx - 1}"})
    nav_row.append({"text": f"📄 {idx + 1}/{total}", "callback_data": "noop"})
    if idx < total - 1:
        nav_row.append({"text": "Next ➡️", "callback_data": f"job:{scope}:{idx + 1}"})
    rows.append(nav_row)

    other_scope = SCOPES[scope]["switch_cmd"]
    other_label = SCOPES[other_scope]["label"]
    rows.append([
        {"text": "📋 All Jobs", "callback_data": f"all:{scope}"},
        {"text": f"🗺️ {other_label}", "callback_data": f"job:{other_scope}:0"},
    ])
    rows.append([
        {"text": "🏠 Main Menu", "callback_data": "menu"},
        {"text": "📝 Feedback", "callback_data": "feedback"},
    ])
    return {"inline_keyboard": rows}


def send_main_menu(bot_token: str, chat_id: int | str) -> None:
    tg_api(bot_token, "sendMessage", {
        "chat_id": chat_id,
        "text": (
            "👋 Welcome to *IT Jobs Gujarat & Ahmedabad Bot*!\n\n"
            "Select an option below or send a command:\n"
            "• /jobs — Ahmedabad IT fresher jobs (0–2 yrs)\n"
            "• /gujobs — All Gujarat IT fresher jobs (Surat, Rajkot, Gandhinagar, Ahmedabad)\n"
            "• /today — Quick summary of all companies & links\n"
            "• /all — Send all Ahmedabad job messages\n"
            "• /feedback — Share feedback or report an issue"
        ),
        "parse_mode": "Markdown",
        "reply_markup": build_menu_keyboard(),
    })


def send_job_card(
    bot_token: str,
    chat_id: int | str,
    scope: str,
    idx: int,
    edit_msg_id: int | None = None,
) -> None:
    label = SCOPES[scope]["label"]
    md_path, date_label = get_latest_jobs_file(scope)
    if not md_path:
        tg_api(bot_token, "sendMessage", {
            "chat_id": chat_id,
            "text": f"⚠️ No {label} jobs file found yet. Please generate today's file first.",
        })
        return

    jobs = parse_jobs(md_path)
    if not jobs:
        tg_api(bot_token, "sendMessage", {
            "chat_id": chat_id,
            "text": f"⚠️ No jobs parsed from {os.path.basename(md_path)}.",
        })
        return

    idx = max(0, min(idx, len(jobs) - 1))
    raw = jobs[idx]
    text = f"📍 {label}  |  📅 {date_label}  |  Job {idx + 1}/{len(jobs)}\n\n" + format_for_telegram(raw)
    keyboard = build_job_keyboard(scope, idx, len(jobs), extract_apply_url(raw))

    if edit_msg_id is not None:
        try:
            tg_api(bot_token, "editMessageText", {
                "chat_id": chat_id,
                "message_id": edit_msg_id,
                "text": text,
                "disable_web_page_preview": True,
                "reply_markup": keyboard,
            })
            return
        except requests.HTTPError:
            pass

    tg_api(bot_token, "sendMessage", {
        "chat_id": chat_id,
        "text": text,
        "disable_web_page_preview": True,
        "reply_markup": keyboard,
    })


def send_all_jobs(bot_token: str, chat_id: int | str, scope: str = "ahm") -> None:
    label = SCOPES[scope]["label"]
    md_path, date_label = get_latest_jobs_file(scope)
    if not md_path:
        tg_api(bot_token, "sendMessage", {"chat_id": chat_id, "text": f"⚠️ No {label} jobs file found."})
        return

    jobs = parse_jobs(md_path)
    tg_api(bot_token, "sendMessage", {
        "chat_id": chat_id,
        "text": f"🚨 Sending all {len(jobs)} verified {label} IT jobs ({date_label}):",
    })
    for i, raw in enumerate(jobs, start=1):
        apply_url = extract_apply_url(raw)
        markup = {"inline_keyboard": [[{"text": "🔗 Apply Now", "url": apply_url}]]} if apply_url else None
        payload = {
            "chat_id": chat_id,
            "text": f"[{i}/{len(jobs)}]\n\n" + format_for_telegram(raw),
            "disable_web_page_preview": True,
        }
        if markup:
            payload["reply_markup"] = markup
        tg_api(bot_token, "sendMessage", payload)
        time.sleep(0.25)


def send_summary(bot_token: str, chat_id: int | str) -> None:
    sections = []
    for scope in ("ahm", "guj"):
        label = SCOPES[scope]["label"]
        md_path, date_label = get_latest_jobs_file(scope)
        if not md_path:
            continue
        jobs = parse_jobs(md_path)
        lines = [f"📊 {label} ({date_label}) — {len(jobs)} Companies:"]
        for i, raw in enumerate(jobs, start=1):
            title = extract_company_line(raw)
            url = extract_apply_url(raw) or "N/A"
            lines.append(f"{i}. {title}\n   📩 {url}")
        sections.append("\n".join(lines))

    if not sections:
        tg_api(bot_token, "sendMessage", {"chat_id": chat_id, "text": "⚠️ No jobs files found."})
        return

    footer = "Tap /jobs (Ahmedabad) or /gujobs (All Gujarat) to browse with buttons."
    tg_api(bot_token, "sendMessage", {
        "chat_id": chat_id,
        "text": "\n\n".join(sections) + "\n\n" + footer,
        "disable_web_page_preview": True,
    })


def send_whatsapp_message(
    bot_token: str,
    chat_id: int | str,
    scope: str = "ahm",
    idx: int | None = None,
) -> None:
    label = SCOPES[scope]["label"]
    md_path, date_label = get_latest_jobs_file(scope)
    if not md_path:
        tg_api(bot_token, "sendMessage", {"chat_id": chat_id, "text": f"⚠️ No {label} jobs file found."})
        return

    jobs = parse_jobs(md_path)
    if idx is not None and 0 <= idx < len(jobs):
        tg_api(bot_token, "sendMessage", {
            "chat_id": chat_id,
            "text": "📲 Copy & forward to WhatsApp:\n\n" + format_for_whatsapp(jobs[idx]),
            "disable_web_page_preview": True,
        })
        return

    tg_api(bot_token, "sendMessage", {
        "chat_id": chat_id,
        "text": f"📲 WhatsApp-ready {label} messages ({date_label}):",
    })
    for raw in jobs:
        tg_api(bot_token, "sendMessage", {
            "chat_id": chat_id,
            "text": format_for_whatsapp(raw),
            "disable_web_page_preview": True,
        })
        time.sleep(0.25)


def normalize_mobile(raw: str) -> str | None:
    """Validate and normalize a 10 to 13 digit mobile number."""
    digits = re.sub(r"\D", "", raw)
    if len(digits) == 10:
        return digits
    if len(digits) in (11, 12, 13) and digits.startswith(("0", "91")):
        return digits[-10:]
    return None


def save_feedback(entry: dict) -> tuple[str, str]:
    """Append feedback entry to CSV and JSONL files under feedback/."""
    os.makedirs(FEEDBACK_DIR, exist_ok=True)
    csv_path = os.path.join(FEEDBACK_DIR, "feedback.csv")
    jsonl_path = os.path.join(FEEDBACK_DIR, "feedback.jsonl")

    fieldnames = [
        "timestamp_ist",
        "chat_id",
        "telegram_username",
        "name",
        "mobile",
        "feedback",
    ]
    write_header = not os.path.exists(csv_path) or os.path.getsize(csv_path) == 0
    with open(csv_path, "a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        if write_header:
            writer.writeheader()
        writer.writerow({k: entry.get(k, "") for k in fieldnames})

    with open(jsonl_path, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")

    return csv_path, jsonl_path


def notify_admins_feedback(bot_token: str, admin_chat_ids: list, entry: dict) -> None:
    """Forward newly submitted feedback to configured admin chat IDs."""
    uname = f"@{entry['telegram_username']}" if entry.get("telegram_username") else "N/A"
    alert = (
        "📩 New Bot Feedback / Issue Received!\n\n"
        f"👤 Name: {entry['name']}\n"
        f"📱 Mobile: {entry['mobile']}\n"
        f"💬 Feedback/Issue:\n{entry['feedback']}\n\n"
        f"🆔 User: {uname} (chat_id: {entry['chat_id']})\n"
        f"🕒 Time: {entry['timestamp_ist']}"
    )
    for admin_id in admin_chat_ids:
        try:
            tg_api(bot_token, "sendMessage", {"chat_id": str(admin_id), "text": alert})
        except Exception as e:
            print(f"[WARN] Could not notify admin {admin_id}: {e}")


def start_feedback_flow(bot_token: str, chat_id: int) -> None:
    FEEDBACK_SESSIONS[chat_id] = {"step": "name", "data": {}}
    tg_api(bot_token, "sendMessage", {
        "chat_id": chat_id,
        "text": (
            "📝 *Feedback & Issue Report*\n\n"
            "Please enter your *Full Name*:\n"
            "_(Send /cancel anytime to exit)_"
        ),
        "parse_mode": "Markdown",
    })


def handle_feedback_step(
    bot_token: str,
    chat_id: int,
    username: str,
    raw_text: str,
    admin_chat_ids: list,
) -> bool:
    """Process an active /feedback conversation step. Returns True if handled."""
    session = FEEDBACK_SESSIONS.get(chat_id)
    if not session:
        return False

    step = session["step"]
    if step == "name":
        if len(raw_text) < 2:
            tg_api(bot_token, "sendMessage", {
                "chat_id": chat_id,
                "text": "⚠️ Please enter a valid *Full Name* (or send /cancel to exit):",
                "parse_mode": "Markdown",
            })
            return True
        session["data"]["name"] = raw_text
        session["step"] = "mobile"
        tg_api(bot_token, "sendMessage", {
            "chat_id": chat_id,
            "text": "📱 Great! Now please enter your *10-digit Mobile Number*:\n_(or /cancel to stop)_",
            "parse_mode": "Markdown",
        })
        return True

    if step == "mobile":
        mobile = normalize_mobile(raw_text)
        if not mobile:
            tg_api(bot_token, "sendMessage", {
                "chat_id": chat_id,
                "text": "⚠️ Invalid mobile number. Please enter a valid *10-digit mobile number* (e.g. `9876543210`), or /cancel:",
                "parse_mode": "Markdown",
            })
            return True
        session["data"]["mobile"] = mobile
        session["step"] = "message"
        tg_api(bot_token, "sendMessage", {
            "chat_id": chat_id,
            "text": "💬 Thanks! Now type your *Feedback or Issue Found* in the bot:",
            "parse_mode": "Markdown",
        })
        return True

    if step == "message":
        if len(raw_text) < 3:
            tg_api(bot_token, "sendMessage", {
                "chat_id": chat_id,
                "text": "⚠️ Please write a few words describing your feedback or issue (or /cancel):",
            })
            return True

        entry = {
            "timestamp_ist": datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST"),
            "chat_id": chat_id,
            "telegram_username": username,
            "name": session["data"]["name"],
            "mobile": session["data"]["mobile"],
            "feedback": raw_text,
        }
        save_feedback(entry)
        FEEDBACK_SESSIONS.pop(chat_id, None)

        tg_api(bot_token, "sendMessage", {
            "chat_id": chat_id,
            "text": (
                "✅ Thank you! Your feedback has been saved.\n\n"
                f"👤 Name: {entry['name']}\n"
                f"📱 Mobile: {entry['mobile']}\n"
                f"💬 Feedback: {entry['feedback']}\n\n"
                "Send /start anytime to view the main menu."
            ),
        })
        notify_admins_feedback(bot_token, admin_chat_ids, entry)
        print(f"[FEEDBACK] Saved from {entry['name']} ({entry['mobile']})")
        return True

    return False


def load_stats() -> dict:
    if os.path.exists(STATS_FILE):
        try:
            with open(STATS_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"total_interactions": 0, "users": {}, "daily": {}}


def save_stats(stats: dict) -> None:
    os.makedirs(LOGS_DIR, exist_ok=True)
    with open(STATS_FILE, "w", encoding="utf-8") as f:
        json.dump(stats, f, indent=2, ensure_ascii=False)


def record_user_activity(
    user_id: int | str,
    username: str = "",
    first_name: str = "",
    action: str = "message",
) -> None:
    """Persist unique user count, daily active users, and action counts."""
    now_ist = datetime.now(IST)
    today_key = now_ist.strftime("%Y-%m-%d")
    ts_str = now_ist.strftime("%Y-%m-%d %H:%M:%S IST")
    uid = str(user_id)

    stats = load_stats()
    stats["total_interactions"] = stats.get("total_interactions", 0) + 1

    users = stats.setdefault("users", {})
    user_rec = users.setdefault(
        uid,
        {
            "first_name": first_name or "",
            "username": username or "",
            "first_seen_ist": ts_str,
            "last_seen_ist": ts_str,
            "interactions": 0,
        },
    )
    if first_name:
        user_rec["first_name"] = first_name
    if username:
        user_rec["username"] = username
    user_rec["last_seen_ist"] = ts_str
    user_rec["interactions"] = user_rec.get("interactions", 0) + 1

    daily = stats.setdefault("daily", {})
    day_rec = daily.setdefault(today_key, {"unique_users": [], "interactions": 0, "actions": {}})
    if uid not in day_rec["unique_users"]:
        day_rec["unique_users"].append(uid)
    day_rec["interactions"] = day_rec.get("interactions", 0) + 1
    actions = day_rec.setdefault("actions", {})
    actions[action] = actions.get(action, 0) + 1

    save_stats(stats)


def count_feedback_entries() -> int:
    jsonl_path = os.path.join(FEEDBACK_DIR, "feedback.jsonl")
    if not os.path.exists(jsonl_path):
        return 0
    with open(jsonl_path, "r", encoding="utf-8") as f:
        return sum(1 for line in f if line.strip())


def send_stats(bot_token: str, chat_id: int | str, admin_chat_ids: list) -> None:
    if str(chat_id) not in {str(x) for x in admin_chat_ids}:
        tg_api(bot_token, "sendMessage", {
            "chat_id": chat_id,
            "text": "🔒 Sorry, /stats is available to bot admins only.",
        })
        return

    stats = load_stats()
    users = stats.get("users", {})
    daily = stats.get("daily", {})
    today_key = datetime.now(IST).strftime("%Y-%m-%d")
    today_rec = daily.get(today_key, {"unique_users": [], "interactions": 0, "actions": {}})

    import html as _html
    top_actions = sorted(
        today_rec.get("actions", {}).items(), key=lambda x: x[1], reverse=True
    )[:6]
    actions_str = "\n".join(f"• {_html.escape(str(k))}: {v}" for k, v in top_actions) or "• No actions yet today"

    recent_users = sorted(
        users.items(), key=lambda item: item[1].get("last_seen_ist", ""), reverse=True
    )[:8]
    user_lines = []
    for uid, info in recent_users:
        raw_label = f"@{info['username']}" if info.get("username") else (info.get("first_name") or uid)
        user_lines.append(
            f"• {_html.escape(str(raw_label))} (<code>{_html.escape(str(uid))}</code>) — {info.get('interactions', 0)} hits | {info.get('last_seen_ist', '')}"
        )
    users_str = "\n".join(user_lines) or "• None yet"

    msg = (
        "📊 <b>Bot Usage Statistics</b>\n\n"
        f"👥 <b>Total Unique Users:</b> {len(users)}\n"
        f"🔄 <b>Total Interactions:</b> {stats.get('total_interactions', 0)}\n"
        f"📅 <b>Active Today ({today_key}):</b> {len(today_rec.get('unique_users', []))} users | {today_rec.get('interactions', 0)} hits\n"
        f"📝 <b>Feedback Submitted:</b> {count_feedback_entries()}\n\n"
        f"<b>Today's Top Actions:</b>\n{actions_str}\n\n"
        f"<b>Recent Users:</b>\n{users_str}"
    )
    tg_api(bot_token, "sendMessage", {
        "chat_id": chat_id,
        "text": msg,
        "parse_mode": "HTML",
    })


def handle_message(bot_token: str, msg: dict, admin_chat_ids: list) -> None:
    chat_id = msg["chat"]["id"]
    from_user = msg.get("from", {})
    username = from_user.get("username") or ""
    first_name = from_user.get("first_name") or ""
    display_user = username or first_name or str(chat_id)
    raw_text = (msg.get("text") or "").strip()
    text = raw_text.lower()
    print(f"[IN] message from {display_user} ({chat_id}): {raw_text}")

    cmd_tag = text.split()[0] if text.startswith("/") else "text"
    record_user_activity(from_user.get("id", chat_id), username, first_name, cmd_tag)

    if text.startswith("/cancel"):
        if FEEDBACK_SESSIONS.pop(chat_id, None) is not None:
            tg_api(bot_token, "sendMessage", {
                "chat_id": chat_id,
                "text": "❌ Feedback cancelled. Send /start to view the menu anytime.",
            })
        else:
            tg_api(bot_token, "sendMessage", {"chat_id": chat_id, "text": "Nothing to cancel."})
        return

    if text.startswith("/feedback") or text == "feedback":
        start_feedback_flow(bot_token, chat_id)
        return

    if not text.startswith("/") and handle_feedback_step(bot_token, chat_id, username, raw_text, admin_chat_ids):
        return

    FEEDBACK_SESSIONS.pop(chat_id, None)

    if text.startswith("/gujobs") or text in {"gujobs", "gujarat"}:
        send_job_card(bot_token, chat_id, "guj", 0)
    elif text.startswith("/jobs") or text == "jobs":
        send_job_card(bot_token, chat_id, "ahm", 0)
    elif text.startswith("/all"):
        send_all_jobs(bot_token, chat_id, "ahm")
    elif text.startswith("/today"):
        send_summary(bot_token, chat_id)
    else:
        # /start, greetings, or any other message shows ONLY the menu (no auto job card)
        send_main_menu(bot_token, chat_id)


def handle_callback(bot_token: str, cb: dict) -> None:
    cb_id = cb["id"]
    data = cb.get("data", "")
    from_user = cb.get("from", {})
    msg = cb.get("message", {})
    chat_id = msg.get("chat", {}).get("id")
    msg_id = msg.get("message_id")
    print(f"[IN] callback from {chat_id}: {data}")

    if chat_id:
        action_tag = f"btn:{data.split(':')[0]}" if data else "btn"
        record_user_activity(
            from_user.get("id", chat_id),
            from_user.get("username") or "",
            from_user.get("first_name") or "",
            action_tag,
        )

    try:
        tg_api(bot_token, "answerCallbackQuery", {"callback_query_id": cb_id})
    except requests.RequestException:
        pass
    if not chat_id:
        return

    if data == "menu":
        send_main_menu(bot_token, chat_id)
    elif data == "today":
        send_summary(bot_token, chat_id)
    elif data == "feedback":
        start_feedback_flow(bot_token, chat_id)
    elif data.startswith("job:"):
        _, scope, idx_s = data.split(":", 2)
        send_job_card(bot_token, chat_id, scope, int(idx_s), edit_msg_id=msg_id)
    elif data.startswith("all:"):
        _, scope = data.split(":", 1)
        send_all_jobs(bot_token, chat_id, scope)


def main() -> None:
    _lock = acquire_single_instance_lock()
    config = load_config()
    bot_token = config["bot_token"]
    admin_chat_ids = config.get("admin_chat_ids") or config.get("chat_ids", [])

    me = tg_api(bot_token, "getMe")["result"]
    print(f"🤖 Bot online (Keep-Alive): @{me['username']} ({me['first_name']}) [PID {os.getpid()}]")
    for scope in ("ahm", "guj"):
        md_path, date_label = get_latest_jobs_file(scope)
        print(f"📄 [{SCOPES[scope]['label']}] Serving: {md_path or 'NONE'} ({date_label})")

    try:
        tg_api(bot_token, "setMyCommands", {
            "commands": [
                {"command": "jobs", "description": "Ahmedabad IT fresher jobs (0-2 yrs)"},
                {"command": "gujobs", "description": "All Gujarat IT fresher jobs (Surat, Rajkot, etc.)"},
                {"command": "today", "description": "Quick summary of today's companies & links"},
                {"command": "all", "description": "Send all today's Ahmedabad jobs"},
                {"command": "feedback", "description": "Share feedback or report an issue"},
                {"command": "cancel", "description": "Cancel current feedback entry"},
            ]
        })
    except Exception as e:
        print(f"[WARN] Could not set bot menu commands: {e}")

    offset = 0
    while True:
        try:
            updates = tg_api(
                bot_token,
                "getUpdates",
                {"offset": offset, "timeout": 25},
                timeout=35,
            ).get("result", [])

            for upd in updates:
                offset = upd["update_id"] + 1
                if "message" in upd:
                    handle_message(bot_token, upd["message"], admin_chat_ids)
                elif "callback_query" in upd:
                    handle_callback(bot_token, upd["callback_query"])

        except KeyboardInterrupt:
            print("\n🛑 Bot stopped.")
            break
        except Exception as e:
            print(f"[WARN] Polling error: {e}")
            time.sleep(2)


if __name__ == "__main__":
    main()
