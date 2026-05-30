CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS rpc_cache (
  key text PRIMARY KEY,
  data jsonb NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS rpc_cache_tags_gin ON rpc_cache USING gin(tags);
CREATE INDEX IF NOT EXISTS rpc_cache_expires_at_idx ON rpc_cache(expires_at);

CREATE TABLE IF NOT EXISTS ens_cache (
  name text PRIMARY KEY,
  resolved_address bytea,
  reverse_name text,
  resolved_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS ens_cache_expires_at_idx ON ens_cache(expires_at);

CREATE TABLE IF NOT EXISTS address_labels (
  address bytea PRIMARY KEY,
  labels text[] NOT NULL DEFAULT '{}',
  source text NOT NULL,
  risk_level text NOT NULL DEFAULT 'unknown' CHECK (risk_level IN ('low', 'medium', 'high', 'unknown')),
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS address_labels_labels_gin ON address_labels USING gin(labels);

CREATE TABLE IF NOT EXISTS transactions (
  hash bytea PRIMARY KEY,
  chain_id integer NOT NULL,
  block_number bigint,
  from_address bytea,
  to_address bytea,
  value numeric,
  gas_used bigint,
  status boolean,
  input_data bytea,
  logs jsonb NOT NULL DEFAULT '[]',
  fetched_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS transactions_from_chain_idx ON transactions(from_address, chain_id);
CREATE INDEX IF NOT EXISTS transactions_to_chain_idx ON transactions(to_address, chain_id);

CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY,
  subject_address bytea,
  chain_id integer NOT NULL,
  input_text text NOT NULL,
  report_json jsonb NOT NULL,
  risk_score integer NOT NULL,
  risk_level text NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'unknown')),
  generated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reports_subject_chain_idx ON reports(subject_address, chain_id);

CREATE TABLE IF NOT EXISTS heuristic_runs (
  id uuid PRIMARY KEY,
  report_id uuid REFERENCES reports(id) ON DELETE CASCADE,
  rule_id text NOT NULL,
  triggered boolean NOT NULL,
  severity text NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  confidence numeric NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  evidence jsonb NOT NULL DEFAULT '[]',
  evaluated_at timestamptz NOT NULL DEFAULT now()
);
