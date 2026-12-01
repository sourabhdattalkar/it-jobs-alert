CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  first_seen_ist TEXT NOT NULL,
  last_seen_ist TEXT NOT NULL,
  interactions INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS daily_stats (
  date TEXT PRIMARY KEY,
  interactions INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS daily_users (
  date TEXT NOT NULL,
  user_id TEXT NOT NULL,
  PRIMARY KEY (date, user_id)
);

CREATE TABLE IF NOT EXISTS daily_actions (
  date TEXT NOT NULL,
  action TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (date, action)
);

CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp_ist TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  telegram_username TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  feedback TEXT NOT NULL
);
