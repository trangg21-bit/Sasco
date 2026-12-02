-- Isolated terminal POC results. Does not update sales orders or inventory.
CREATE TABLE sasco.s90_bridge_test_jobs (
  id uuid PRIMARY KEY,
  device_id text NOT NULL,
  request_id uuid NOT NULL,
  reference text NOT NULL UNIQUE,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0 AND amount_minor <= 1000000000000),
  currency_code text NOT NULL CHECK (currency_code ~ '^[0-9]{3}$'),
  state text NOT NULL CHECK (state IN ('queued', 'claimed', 'approved_by_app', 'cancelled', 'unconfirmed')),
  claim_token text,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  completed_at timestamptz,
  UNIQUE (device_id, request_id)
);
CREATE INDEX s90_bridge_test_jobs_queue_idx ON sasco.s90_bridge_test_jobs (device_id, created_at);
CREATE UNIQUE INDEX s90_bridge_test_jobs_one_active_idx ON sasco.s90_bridge_test_jobs (device_id) WHERE state = 'claimed';
