"""
Activate 24/7 Cloudflare Worker Bot (One-Time Setup)
====================================================
Reads bot_token from telegram_config.json, pipes secrets securely via stdin
to `npx wrangler secret put` (never exposing secrets in CLI args/logs),
saves cloud_stats_url + cloud_admin_key to telegram_config.json, and sets
the Telegram webhook so the bot runs 24/7 even when your laptop is OFF.
"""

import json
import os
import secrets
import subprocess
import sys
import urllib.request

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
WORKER_DIR = os.path.join(BASE_DIR, "cloudflare-worker")
CONFIG_PATH = os.path.join(BASE_DIR, "telegram_config.json")
WORKER_BASE = "https://it-jobs-gujarat-bot.sourabhdattalkar.workers.dev"


def run_wrangler(args: list[str], stdin_text: str | None = None) -> int:
    cmd = ["npx.cmd" if os.name == "nt" else "npx", "wrangler", *args]
    res = subprocess.run(
        cmd,
        cwd=WORKER_DIR,
        input=stdin_text,
        text=True,
        check=False,
    )
    return res.returncode


def put_secret(name: str, value: str) -> None:
    rc = run_wrangler(["secret", "put", name], stdin_text=value + "\n")
    if rc != 0:
        raise RuntimeError(f"Failed to upload Wrangler secret {name}")


def main() -> int:
    if not os.path.exists(CONFIG_PATH):
        print(f"[ERROR] Missing {CONFIG_PATH}")
        return 1

    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    bot_token = cfg["bot_token"]
    admin_key = cfg.get("cloud_admin_key") or secrets.token_urlsafe(24)
    webhook_secret = secrets.token_urlsafe(24)

    print("1/4 Checking Wrangler authentication...")
    if run_wrangler(["whoami"]) != 0:
        print("Opening browser for Cloudflare login...")
        if run_wrangler(["login"]) != 0:
            print("[ERROR] Wrangler login failed.")
            return 1

    print("2/4 Uploading secrets securely via stdin...")
    put_secret("BOT_TOKEN", bot_token)
    put_secret("ADMIN_KEY", admin_key)
    put_secret("WEBHOOK_SECRET", webhook_secret)

    cfg["cloud_stats_url"] = f"{WORKER_BASE}/admin/stats"
    cfg["cloud_admin_key"] = admin_key
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2)

    print("3/4 Registering Telegram Webhook...")
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{bot_token}/setWebhook",
        data=json.dumps({
            "url": f"{WORKER_BASE}/webhook",
            "secret_token": webhook_secret,
            "drop_pending_updates": False,
        }).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        res = json.loads(r.read().decode("utf-8"))
    print("Webhook result:", res)

    print("4/4 Testing /admin/stats endpoint...")
    sreq = urllib.request.Request(
        cfg["cloud_stats_url"],
        headers={
            "Authorization": f"Bearer {admin_key}",
            "User-Agent": "ITJobsBot-Admin/1.0",
        },
    )
    with urllib.request.urlopen(sreq, timeout=15) as r:
        data = json.loads(r.read().decode("utf-8"))
    print(f"✅ 24/7 Cloud Bot Active! Users tracked: {len(data.get('stats', {}).get('users', {}))}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
