"""Create the database (safe to run twice). Usage: python tools/init_db.py [--dry-run]"""
import sys
from common import connect, load_config, get_logger

# Traceable rows carry: account_id, platform, script_id, hook_id, cta_id, post_id.
TRACE = "account_id TEXT, platform TEXT, script_id TEXT, hook_id TEXT, cta_id TEXT, post_id TEXT"
T = lambda name, cols: f"CREATE TABLE IF NOT EXISTS {name} (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, {cols})"

SCHEMA = [
 "CREATE TABLE IF NOT EXISTS control (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, note TEXT)",
 T("accounts", "account_id TEXT UNIQUE, platform TEXT, handle TEXT, status TEXT DEFAULT 'new', ramp_step INTEGER DEFAULT 1, is_scout INTEGER DEFAULT 0, followers INTEGER, connected INTEGER DEFAULT 0, tracked_link TEXT, notes TEXT"),
 T("research_items", "url TEXT, creator TEXT, followers INTEGER, views INTEGER, typical_views INTEGER, posted_at TEXT, length_s REAL, first3s TEXT, structure TEXT, cta TEXT, top_comments TEXT, funnel_stage TEXT, breakout_ratio REAL, score INTEGER, why TEXT"),
 T("scripts", "script_id TEXT UNIQUE, week INTEGER, body_no INTEGER, funnel_stage TEXT, text TEXT, status TEXT DEFAULT 'draft'"),
 T("hooks", "hook_id TEXT, script_id TEXT, hook_type TEXT, text TEXT, status TEXT DEFAULT 'draft'"),
 T("ctas", "cta_id TEXT, kind INTEGER, text TEXT, pinned_comment TEXT"),
 T("captions", f"script_id TEXT, account_id TEXT, text TEXT, hashtags TEXT"),
 T("videos", f"file_name TEXT UNIQUE, {TRACE}, week INTEGER, length_s REAL, status TEXT DEFAULT 'edited', checks_passed INTEGER DEFAULT 0, fingerprint TEXT"),
 T("posts", f"{TRACE}, file_name TEXT, scheduled_at TEXT, posted_at TEXT, url TEXT, status TEXT DEFAULT 'scheduled'"),
 T("post_results", "post_id TEXT, pulled_at TEXT, views INTEGER, viewed_vs_swiped REAL, avg_watched REAL, likes INTEGER, comments INTEGER, shares INTEGER, saves INTEGER, follows INTEGER, profile_visits INTEGER"),
 T("leads", f"lead_ref TEXT UNIQUE, {TRACE}, source TEXT, name TEXT, phone TEXT, email TEXT, consent INTEGER DEFAULT 0, opted_out INTEGER DEFAULT 0, stage TEXT DEFAULT 'new', last_contact_at TEXT"),
 T("messages", f"lead_ref TEXT, {TRACE}, direction TEXT, channel TEXT, body TEXT, template TEXT, model TEXT"),
 T("outreach_queue", "account_id TEXT, lead_ref TEXT, opener_type TEXT, body TEXT, status TEXT DEFAULT 'queued', replied INTEGER DEFAULT 0"),
 T("signups", f"lead_ref TEXT, {TRACE}, signed_up_at TEXT"),
 T("survey_answers", f"lead_ref TEXT, {TRACE}, investment TEXT, answers_json TEXT, route TEXT"),
 T("bridge_sales", f"lead_ref TEXT, {TRACE}, offer TEXT, amount REAL, sold_at TEXT"),
 T("calls", f"lead_ref TEXT, {TRACE}, booked_at TEXT, showed INTEGER, closed INTEGER"),
 T("attendance", f"lead_ref TEXT, class_date TEXT, minutes INTEGER, present_at_offer INTEGER"),
 T("sales", f"lead_ref TEXT, {TRACE}, plan TEXT, amount REAL, sold_at TEXT, churned_at TEXT"),
 T("onboarding_steps", "lead_ref TEXT, step TEXT, done_at TEXT, nudged_24h INTEGER DEFAULT 0, nudged_72h INTEGER DEFAULT 0, flagged_7d INTEGER DEFAULT 0"),
 T("scores", "item_type TEXT, item_id TEXT, scorer TEXT, score INTEGER, weaknesses TEXT, reasons TEXT"),
 T("tests", "name TEXT, variable TEXT, start_at TEXT, end_at TEXT, result TEXT"),
 T("incidents", "kind TEXT, account_id TEXT, detail TEXT, resolved INTEGER DEFAULT 0, rule_added TEXT"),
 T("model_ledger", "agent TEXT, purpose TEXT, model TEXT, input_tokens INTEGER, output_tokens INTEGER, cost_usd REAL"),
]

def main(argv):
    if "--dry-run" in argv:
        print(f"would create {len(SCHEMA)} tables"); return 0
    con = connect(load_config())
    for s in SCHEMA: con.execute(s)
    con.execute("INSERT OR IGNORE INTO control(key,value) VALUES('pause_all','0')")
    con.commit()
    n = con.execute("SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone()[0]
    get_logger("init_db").info("db ready, %s tables", n)
    print(f"db ready: {n} tables"); return 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
