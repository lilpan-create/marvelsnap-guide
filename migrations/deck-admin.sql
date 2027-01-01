-- Apply manually to a dedicated DECKS database (not VIEWS). No migration runs in a public request.
CREATE TABLE IF NOT EXISTS deck_live (
  id TEXT PRIMARY KEY NOT NULL,
  signature TEXT NOT NULL UNIQUE,
  base_token TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL CHECK(revision >= 1),
  published INTEGER NOT NULL CHECK(published IN (0,1)),
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS deck_live_history (
  id TEXT NOT NULL, revision INTEGER NOT NULL, signature TEXT NOT NULL,
  base_token TEXT NOT NULL, published INTEGER NOT NULL, payload TEXT NOT NULL,
  updated_at TEXT NOT NULL, PRIMARY KEY(id,revision)
);
CREATE TRIGGER IF NOT EXISTS deck_live_insert AFTER INSERT ON deck_live
BEGIN
  INSERT INTO deck_live_history VALUES(NEW.id,NEW.revision,NEW.signature,NEW.base_token,NEW.published,NEW.payload,NEW.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS deck_live_update AFTER UPDATE ON deck_live
BEGIN
  INSERT INTO deck_live_history VALUES(NEW.id,NEW.revision,NEW.signature,NEW.base_token,NEW.published,NEW.payload,NEW.updated_at);
END;
