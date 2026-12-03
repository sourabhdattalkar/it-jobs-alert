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

CREATE TABLE IF NOT EXISTS portal_users (
  username TEXT PRIMARY KEY,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'partner',
  label TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS student_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  google_sub TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  telegram_chat_id TEXT NOT NULL DEFAULT '',
  telegram_username TEXT NOT NULL DEFAULT '',
  target_city TEXT NOT NULL DEFAULT 'ahm',
  plan TEXT NOT NULL DEFAULT 'free',
  ats_credits_left INTEGER NOT NULL DEFAULT 1,
  ats_reset_month TEXT NOT NULL DEFAULT '',
  created_at_ist TEXT NOT NULL,
  last_login_ist TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ats_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  target_role TEXT NOT NULL DEFAULT '',
  before_score INTEGER NOT NULL DEFAULT 0,
  after_score INTEGER NOT NULL DEFAULT 0,
  template_id TEXT NOT NULL DEFAULT 'classic',
  had_jd INTEGER NOT NULL DEFAULT 0,
  created_at_ist TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS roadmaps (
  slug TEXT PRIMARY KEY,
  sort_order INTEGER NOT NULL DEFAULT 99,
  icon TEXT NOT NULL DEFAULT '🗺️',
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  level TEXT NOT NULL DEFAULT 'Beginner',
  category TEXT NOT NULL DEFAULT 'Data & AI',
  tools_json TEXT NOT NULL DEFAULT '[]',
  content_json TEXT NOT NULL,
  updated_at_ist TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS roadmap_progress (
  email TEXT NOT NULL,
  slug TEXT NOT NULL,
  checked_json TEXT NOT NULL DEFAULT '[]',
  updated_at_ist TEXT NOT NULL,
  PRIMARY KEY (email, slug)
);
