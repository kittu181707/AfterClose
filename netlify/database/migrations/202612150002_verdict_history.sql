-- Archive only verified assessments, never the unassessed placeholder.
-- The trigger is in the same transaction as the snapshot, including scheduled runs.
CREATE TABLE ac_verdict_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  repo text NOT NULL REFERENCES ac_sources(repo) ON DELETE CASCADE,
  topic bigint NOT NULL,
  recorded_at timestamptz NOT NULL,
  verdict jsonb NOT NULL CHECK (verdict->>'source' = 'gateway')
);
CREATE INDEX ac_verdict_timeline ON ac_verdict_history (repo, topic, id);

-- Old snapshots know when they were saved, not necessarily the original AI time.
INSERT INTO ac_verdict_history(repo, topic, recorded_at, verdict)
SELECT s.repo, v.key::bigint, coalesce((v.value->>'assessedAt')::timestamptz,s.synced,now()),v.value
FROM ac_sources s CROSS JOIN LATERAL jsonb_each(s.snapshot->'verdicts') v
WHERE v.value->>'source' = 'gateway';

CREATE FUNCTION ac_archive_verdicts() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO ac_verdict_history(repo, topic, recorded_at, verdict)
  SELECT NEW.repo, v.key::bigint, coalesce((v.value->>'assessedAt')::timestamptz,now()), v.value
  FROM jsonb_each(NEW.snapshot->'verdicts') v
  WHERE v.value->>'source' = 'gateway'
    AND (TG_OP = 'INSERT' OR v.value IS DISTINCT FROM OLD.snapshot->'verdicts'->v.key);
  RETURN NEW;
END
$$;
CREATE TRIGGER ac_save_verdicts AFTER INSERT OR UPDATE OF snapshot ON ac_sources
FOR EACH ROW WHEN (NEW.snapshot IS NOT NULL) EXECUTE FUNCTION ac_archive_verdicts();
