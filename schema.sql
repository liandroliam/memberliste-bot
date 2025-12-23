CREATE TABLE IF NOT EXISTS actids (
  guild_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  act_id   TEXT NOT NULL,
  role     TEXT NOT NULL DEFAULT 'Member',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (guild_id, user_id)
);

ALTER TABLE actids
	ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'Member';

CREATE TABLE IF NOT EXISTS roster_messages (
  guild_id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
