-- Keep the two receipt types distinct. No message bodies or provider IDs are needed.
ALTER TABLE ac_digests
  ADD COLUMN tested_at timestamptz,
  ADD COLUMN delivered_at timestamptz;
