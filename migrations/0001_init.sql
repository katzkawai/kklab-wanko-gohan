-- 給餌記録テーブル
CREATE TABLE IF NOT EXISTS feedings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fed_at TEXT NOT NULL,           -- ISO-8601 UTC timestamp
  local_date TEXT NOT NULL,       -- YYYY-MM-DD in household timezone (with day rollover at morning_start_hour)
  slot TEXT NOT NULL CHECK (slot IN ('morning', 'evening')),
  feeder_name TEXT NOT NULL,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_feedings_fed_at ON feedings (fed_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedings_local_date_slot ON feedings (local_date, slot);

-- 家族・ペット設定テーブル（単一行 id = 1）
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  dog_name TEXT NOT NULL DEFAULT 'わんこ',
  family_members TEXT NOT NULL DEFAULT '["パパ","ママ","わたし"]',
  morning_start_hour INTEGER NOT NULL DEFAULT 4,
  evening_start_hour INTEGER NOT NULL DEFAULT 15,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT OR IGNORE INTO settings (id, dog_name, family_members, morning_start_hour, evening_start_hour)
VALUES (1, 'わんこ', '["パパ","ママ","わたし"]', 4, 15);
