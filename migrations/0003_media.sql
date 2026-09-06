CREATE TABLE media (
  id TEXT PRIMARY KEY,
  owner_type TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  collection TEXT NOT NULL,
  position INTEGER NOT NULL,
  r2_key TEXT NOT NULL,
  content_type TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  meta TEXT NOT NULL DEFAULT '{}',
  UNIQUE (owner_type, owner_id, collection, position)
);

CREATE INDEX media_owner ON media (owner_type, owner_id, collection);
