"""Nightly database backup via SQLite's backup API. Safe to run twice. Usage: python tools/backup.py [--dry-run]
Point paths.backup_dir at a cloud-synced folder for the cloud copy."""
import sqlite3, sys
from datetime import datetime
from pathlib import Path
from common import ROOT, load_config, db_path, get_logger
from alerts import alert

def main(argv):
    cfg = load_config(); src = db_path(cfg)
    d = Path(cfg["paths"]["backup_dir"]); d = d if d.is_absolute() else ROOT / d
    dest = d / f"system_{datetime.now():%Y%m%d_%H%M%S}.db"
    if "--dry-run" in argv:
        print(f"would back up {src} -> {dest}"); return 0
    try:
        d.mkdir(parents=True, exist_ok=True)
        s = sqlite3.connect(src); t = sqlite3.connect(dest); s.backup(t); t.close(); s.close()
        old = sorted(d.glob("system_*.db"))[:-int(cfg["paths"]["backup_keep"])]
        for o in old: o.unlink()
        get_logger("backup").info("ok %s", dest.name); print(f"backup ok: {dest.name}"); return 0
    except Exception as e:
        get_logger("backup").error("failed: %s", e); alert(f"Backup failed: {type(e).__name__}"); print("backup FAILED"); return 1

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
