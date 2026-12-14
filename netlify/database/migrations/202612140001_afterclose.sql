CREATE TABLE ac_sources (
 repo text PRIMARY KEY,
 snapshot jsonb,
 synced timestamptz,
 lease timestamptz,
 touched timestamptz NOT NULL DEFAULT now(),
 error text
);
CREATE TABLE ac_rooms (
 id text PRIMARY KEY,
 repo text NOT NULL REFERENCES ac_sources(repo) ON DELETE CASCADE,
 active timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ac_rooms_repo ON ac_rooms(repo,active);
CREATE TABLE ac_decisions (
 room text NOT NULL REFERENCES ac_rooms(id) ON DELETE CASCADE,
 topic integer NOT NULL,
 revision int NOT NULL,
 stamp text NOT NULL,
 status text NOT NULL,
 actor text NOT NULL,
 note text NOT NULL,
 changed timestamptz NOT NULL DEFAULT now(),
 until_at timestamptz,
 PRIMARY KEY(room,topic,revision)
);
CREATE TABLE ac_budgets (bucket text PRIMARY KEY, used int NOT NULL, created timestamptz NOT NULL DEFAULT now());
