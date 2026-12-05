"""Send a Telegram message to the allowed user. Usage: python tools/alerts.py "text"
Used by every tool for error alerts. Never prints the token."""
import json, os, sys, urllib.request
from common import load_env, load_config, get_logger

def api(method, payload, token=None, timeout=60):
    load_env()
    token = token or os.environ.get("TELEGRAM_BOT_TOKEN")
    if not token: raise RuntimeError("TELEGRAM_BOT_TOKEN missing in .env")
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/{method}",
        data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)

def alert(text, cfg=None):
    cfg = cfg or load_config()
    uid = cfg["telegram"]["allowed_user_id"]
    if not uid:
        get_logger("alerts").warning("no allowed_user_id; alert not sent: %s", text); return False
    try:
        api("sendMessage", {"chat_id": uid, "text": text[:4000]}); return True
    except Exception as e:
        get_logger("alerts").error("send failed: %s", type(e).__name__); return False

if __name__ == "__main__":
    print("sent" if alert(" ".join(sys.argv[1:])) else "not sent")
