"""Kill switch. Usage: python tools/killswitch.py pause-all|resume|pause <account>|resume <account>|status
State lives in the database; every posting/messaging tool calls common.assert_not_paused()."""
import sys
from common import connect, load_config, get_logger

def set_flag(con, key, on, note=""):
    con.execute("INSERT INTO control(key,value,note,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP) "
                "ON CONFLICT(key) DO UPDATE SET value=excluded.value, note=excluded.note, updated_at=CURRENT_TIMESTAMP",
                (key, "1" if on else "0", note))
    con.commit()
    get_logger("killswitch").info("%s -> %s %s", key, on, note)

def pause_all(con, note=""): set_flag(con, "pause_all", True, note)
def resume_all(con):
    set_flag(con, "pause_all", False)
def pause_account(con, acct, note=""): set_flag(con, f"pause:{acct}", True, note)
def resume_account(con, acct): set_flag(con, f"pause:{acct}", False)

def status(con):
    rows = con.execute("SELECT key FROM control WHERE value='1'").fetchall()
    keys = [r["key"] for r in rows]
    return "PAUSED ALL" if "pause_all" in keys else ("paused: " + ", ".join(k[6:] for k in keys) if keys else "running")

def main(argv):
    con = connect(load_config())
    cmd = argv[0] if argv else "status"
    if cmd == "pause-all": pause_all(con, "cli")
    elif cmd == "resume": resume_account(con, argv[1]) if len(argv) > 1 else resume_all(con)
    elif cmd == "pause" and len(argv) > 1: pause_account(con, argv[1], "cli")
    print(status(con)); return 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
