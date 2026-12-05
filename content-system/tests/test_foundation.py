import os, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
os.environ["SYSTEM_DB"] = str(Path(tempfile.mkdtemp()) / "t.db")
import common, init_db, killswitch as ks, telegram_bridge as tb

class T(unittest.TestCase):
    def setUp(self):
        init_db.main([]); self.con = common.connect()
        self.con.execute("DELETE FROM control"); self.con.commit()
    def test_init_twice(self): self.assertEqual(init_db.main([]), 0)
    def test_pause_all_blocks(self):
        common.assert_not_paused(self.con, "ig1")
        ks.pause_all(self.con)
        with self.assertRaises(common.Paused): common.assert_not_paused(self.con, "ig1")
        ks.resume_all(self.con); common.assert_not_paused(self.con, "ig1")
    def test_pause_one_account(self):
        ks.pause_account(self.con, "ig1")
        with self.assertRaises(common.Paused): common.assert_not_paused(self.con, "ig1")
        common.assert_not_paused(self.con, "ig2")
    def test_telegram_commands(self):
        self.assertIn("Paused everything", tb.handle("Pause ALL", self.con))
        self.assertIn("PAUSED ALL", tb.handle("status", self.con))
        tb.handle("resume", self.con); self.assertIn("running", tb.handle("status", self.con))
    def test_traceable_columns(self):
        cols = {r[1] for r in self.con.execute("PRAGMA table_info(posts)")}
        self.assertTrue({"account_id","platform","script_id","hook_id","cta_id","post_id"} <= cols)

if __name__ == "__main__": unittest.main()
