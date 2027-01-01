-- Apply after deck-admin.sql to the dedicated DECKS database, before enabling the workflow.
-- Additive only: existing public deck_live and its history remain untouched.
CREATE TABLE IF NOT EXISTS deck_accounts (
 id TEXT PRIMARY KEY, nickname TEXT NOT NULL COLLATE NOCASE UNIQUE,
 role TEXT NOT NULL CHECK(role IN ('guest','reviewer')),
 key_hash TEXT UNIQUE, key_cipher TEXT, active INTEGER NOT NULL CHECK(active IN (0,1)),
 note TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL CHECK(revision>=1),
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 CHECK((active=1 AND key_hash IS NOT NULL AND key_cipher IS NOT NULL) OR
       (active=0 AND key_hash IS NULL AND key_cipher IS NULL))
);
CREATE TABLE IF NOT EXISTS deck_submissions (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, owner_name TEXT NOT NULL,
 signature TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)),
 ack_near INTEGER NOT NULL CHECK(ack_near IN (0,1)),
 status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','published')),
 revision INTEGER NOT NULL CHECK(revision>=1), created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 reviewer_id TEXT, reviewer_name TEXT, reviewed_at TEXT, reason TEXT NOT NULL DEFAULT '',
 published_at TEXT, batch_id TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS deck_submissions_active_signature ON deck_submissions(signature)
 WHERE status IN ('pending','approved');
CREATE INDEX IF NOT EXISTS deck_submissions_owner ON deck_submissions(owner_id,created_at);
CREATE INDEX IF NOT EXISTS deck_submissions_status ON deck_submissions(status,created_at);
CREATE TABLE IF NOT EXISTS deck_workflow_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT NOT NULL, action TEXT NOT NULL,
 target_id TEXT NOT NULL, occurred_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS deck_publish_batches (
 id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, created_at TEXT NOT NULL,
 manifest TEXT NOT NULL CHECK(json_valid(manifest) AND json_type(manifest)='array')
);
-- Validate every selected row in the same SQL transaction as publication.
CREATE TRIGGER IF NOT EXISTS deck_publish_validate BEFORE INSERT ON deck_publish_batches
BEGIN
 SELECT CASE WHEN json_array_length(NEW.manifest) NOT BETWEEN 1 AND 50
 OR (SELECT COUNT(DISTINCT json_extract(value,'$.id')) FROM json_each(NEW.manifest))<>json_array_length(NEW.manifest)
 OR (SELECT COUNT(*) FROM deck_submissions s JOIN json_each(NEW.manifest) j
     ON s.id=json_extract(j.value,'$.id') AND s.revision=json_extract(j.value,'$.revision')
     WHERE s.status='approved')<>json_array_length(NEW.manifest)
 THEN RAISE(ABORT,'stale publish batch') END;
END;
CREATE TRIGGER IF NOT EXISTS deck_publish_apply AFTER INSERT ON deck_publish_batches
BEGIN
 INSERT INTO deck_live(id,signature,base_token,revision,published,payload,updated_at)
 SELECT 'live-'||s.id,s.signature,'',1,1,json_set(s.payload,'$.published',json('true')),NEW.created_at
 FROM deck_submissions s JOIN json_each(NEW.manifest) j ON s.id=json_extract(j.value,'$.id');
 UPDATE deck_submissions SET status='published',revision=revision+1,published_at=NEW.created_at,
   updated_at=NEW.created_at,batch_id=NEW.id
 WHERE id IN (SELECT json_extract(value,'$.id') FROM json_each(NEW.manifest));
 INSERT INTO deck_workflow_audit(actor_id,action,target_id,occurred_at)
 VALUES(NEW.actor_id,'publish',NEW.id,NEW.created_at);
END;
