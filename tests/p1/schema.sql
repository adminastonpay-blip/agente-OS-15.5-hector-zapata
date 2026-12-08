CREATE TABLE IF NOT EXISTS p1_permit_consumptions (
  permit_id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL UNIQUE,
  tenant_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action_digest TEXT NOT NULL,
  consumed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS p1_action_markers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  permit_id TEXT NOT NULL UNIQUE,
  operation_id TEXT NOT NULL UNIQUE,
  tenant_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  marker_value TEXT NOT NULL,
  action_digest TEXT NOT NULL,
  committed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS p1_adapter_evidence (
  operation_id TEXT PRIMARY KEY,
  permit_id TEXT NOT NULL UNIQUE,
  tenant_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  trace_id TEXT NOT NULL,
  result_statement TEXT NOT NULL,
  result_digest TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS p1_proof_records (
  operation_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  record_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
