# Tools index (search before writing a new script)
| Script | Does | Input | Output |
|---|---|---|---|
| common.py | config, db, logging, `assert_not_paused()` | creator.yaml, .env | helpers |
| init_db.py | create/upgrade database | creator.yaml | data/system.db |
| killswitch.py | pause/resume all or one account | CLI args | control table |
| telegram_bridge.py | Telegram commands (allowed user only) | bot token | replies, kill switch |
| alerts.py | send a Telegram alert | text | message |
| backup.py | nightly DB backup, keep N | db | backups/*.db |
