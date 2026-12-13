CREATE TABLE flip_runs (
  id uuid PRIMARY KEY,
  manager_hash text UNIQUE NOT NULL,
  crew_hash text UNIQUE NOT NULL,
  layout jsonb NOT NULL,
  sequence jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  progress integer NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= jsonb_array_length(sequence)),
  state text NOT NULL DEFAULT 'active' CHECK (state IN ('active','paused','complete')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);
CREATE INDEX flip_runs_expiry ON flip_runs (expires_at);
CREATE TABLE flip_events (
  run_id uuid REFERENCES flip_runs(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  action text NOT NULL CHECK (action IN ('start','confirm','pause','resume')),
  actor text NOT NULL CHECK (actor IN ('coordinator','crew')),
  sign_name text,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, revision)
);
