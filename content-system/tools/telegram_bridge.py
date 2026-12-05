"""Telegram bridge. Long-polls and obeys ONLY telegram.allowed_user_id. Run: python tools/telegram_bridge.py
Commands: status, pause all, resume, pause [account], resume [account]. Others are acknowledged as not built yet."""
import sys, time
from common import connect, load_config, get_logger
import killswitch as ks
from alerts import api

KNOWN_LATER = {"brief","approve","reject","uploaded","top hooks","account","leads","outreach","webinar","scorecard"}

def handle(text, con):
    t = " ".join(text.strip().lower().split())
    if t == "pause all": ks.pause_all(con, "telegram"); return "Paused everything. No posts or messages will go out. Send 'resume' to restart."
    if t == "resume": ks.resume_all(con); return "Resumed all (per-account pauses stay until you resume them)."
    if t.startswith("pause "): a = t[6:]; ks.pause_account(con, a, "telegram"); return f"Paused {a}."
    if t.startswith("resume "): a = t[7:]; ks.resume_account(con, a); return f"Resumed {a}."
    if t == "status":
        n = con.execute("SELECT count(*) FROM accounts WHERE connected=1").fetchone()[0]
        return f"State: {ks.status(con)}. Connected accounts: {n}."
    if t.split(" ")[0] in KNOWN_LATER or t in KNOWN_LATER: return "That command isn't built yet."
    return "Unknown command. Try: status, pause all, resume."

def run():
    cfg = load_config(); allowed = cfg["telegram"]["allowed_user_id"]
    if not allowed: print("Set telegram.allowed_user_id first."); return 1
    con = connect(cfg); log = get_logger("telegram"); offset = None
    while True:
        try:
            r = api("getUpdates", {"timeout": 30, "offset": offset}, timeout=45)
            for u in r.get("result", []):
                offset = u["update_id"] + 1
                m = u.get("message") or {}
                if m.get("from", {}).get("id") != allowed or "text" not in m:
                    log.warning("ignored message from non-allowed sender"); continue
                api("sendMessage", {"chat_id": allowed, "text": handle(m["text"], con)})
        except Exception as e:
            log.error("poll error: %s", type(e).__name__); time.sleep(5)

if __name__ == "__main__":
    sys.exit(run())
