CREATE TABLE ac_digests (
  room text PRIMARY KEY REFERENCES ac_rooms(id) ON DELETE CASCADE,
  destination text NOT NULL,
  baseline jsonb NOT NULL,
  lease timestamptz,
  attempted timestamptz,
  failed boolean NOT NULL DEFAULT false
);
