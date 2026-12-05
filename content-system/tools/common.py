"""Shared helpers: config, paths, database, logging, kill-switch check. No creator-specific values here."""
import logging, os, sqlite3, sys
from pathlib import Path
import yaml

ROOT = Path(__file__).resolve().parent.parent

def load_env(path=None):
    p = Path(path or ROOT / ".env")
    if p.exists():
        for line in p.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())

def load_config(path=None):
    with open(path or ROOT / "config" / "creator.yaml") as f:
        return yaml.safe_load(f)

def db_path(cfg=None):
    cfg = cfg or load_config()
    p = Path(os.environ.get("SYSTEM_DB") or cfg["paths"]["database"])
    return p if p.is_absolute() else ROOT / p

def connect(cfg=None):
    p = db_path(cfg); p.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(p, timeout=30)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode=WAL"); con.execute("PRAGMA foreign_keys=ON")
    return con

def get_logger(name):
    (ROOT / "logs").mkdir(exist_ok=True)
    lg = logging.getLogger(name)
    if not lg.handlers:
        lg.setLevel(logging.INFO)
        h = logging.FileHandler(ROOT / "logs" / f"{name}.log")
        h.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
        lg.addHandler(h)
    return lg

class Paused(Exception):
    pass

def is_paused(con, account=None):
    """True if everything is paused, or the given account is paused."""
    rows = con.execute("SELECT key FROM control WHERE value='1'").fetchall()
    keys = {r["key"] for r in rows}
    return "pause_all" in keys or (account is not None and f"pause:{account}" in keys)

def assert_not_paused(con, account=None):
    """EVERY posting/messaging tool must call this immediately before touching a live account."""
    if is_paused(con, account):
        raise Paused(f"paused ({'all' if is_paused(con) else account})")
