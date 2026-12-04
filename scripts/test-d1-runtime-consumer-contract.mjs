import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const root = process.cwd();
const database = "aston-d1-runtime-contract-" + process.pid;
const tempRoot = mkdtempSync(join(tmpdir(), "aston-d1-runtime-contract-"));
const stateDir = join(tempRoot, "canonical-state");
const emptyStateDir = join(tempRoot, "empty-state");
const configPath = join(root, ".wrangler.d1-contract-" + process.pid + "-" + randomUUID() + ".toml");
const seedPath = join(tempRoot, "runtime-consumer-fixtures.sql");

writeFileSync(configPath, [
  'name = "aston-d1-runtime-contract"',
  'main = "src/index.ts"',
  'compatibility_date = "2026-11-03"',
  "",
  "[[d1_databases]]",
  'binding = "DB"',
  'database_name = "' + database + '"',
  'database_id = "00000000-0000-0000-0000-000000000003"',
  "",
].join("\n"));

const requiredColumns = {
  documents: ["id", "tenant", "source", "chunk", "created_at", "index_status"],
  object_types: ["id", "name", "properties", "created_at"],
  objects: ["id", "type_id", "tenant", "properties", "version", "valid_from", "valid_to", "created_at"],
  links: ["id", "tenant", "from_id", "to_id", "type", "properties", "version", "valid_from", "valid_to", "created_at"],
  lineage_events: ["id", "tenant", "object_id", "parent_ids", "transformation", "pipeline_version", "model", "actor", "metadata", "ts"],
  agent_plans: ["id", "tenant", "agent_id", "goal", "status", "budget_calls", "budget_cost", "used_calls", "used_cost", "created_by", "created_at", "updated_at"],
  agent_actions: ["id", "plan_id", "tenant", "action", "object_type", "target_id", "payload", "estimated_cost", "status", "result", "actor", "created_at", "executed_at"],
  agent_plan_approvals: ["id", "tenant", "plan_id", "plan_digest", "approver_actor", "auth_method", "access_decision_id", "reason", "created_at", "expires_at", "consumed_at"],
  access_policies: ["id", "tenant", "name", "role", "object_type", "action", "purpose", "clearance", "effect", "row_filter", "restricted_fields", "priority", "created_by", "created_at"],
  access_decisions: ["id", "tenant", "actor", "action", "object_type", "purpose", "effect", "policy_id", "reason", "resource_id", "created_at"],
  swarm_tasks: ["id", "parent_id", "tenant", "role", "goal", "status", "attempts", "result", "created_at", "updated_at"],
  audit_log: ["id", "ts", "action", "actor", "detail"],
};

function runD1(state, args, expected) {
  mkdirSync(state, { recursive: true });
  const result = spawnSync("npx", [
    "wrangler", "d1", "execute", database,
    "--local", "--config", configPath, "--persist-to", state, ...args,
  ], {
    cwd: root, encoding: "utf8", timeout: 120_000,
    env: { ...process.env, CI: "true", NO_D1_WARNING: "true" },
  });
  if (result.error) throw result.error;
  const output = (result.stdout || "") + "\n" + (result.stderr || "");
  if (expected === "failure") {
    assert.notEqual(result.status, 0, "Expected local D1 command to fail.\n" + output);
  } else {
    assert.equal(result.status, 0, "Expected local D1 command to pass.\n" + output);
  }
  return output;
}

function resultRows(output) {
  const start = output.indexOf("[");
  const end = output.lastIndexOf("]");
  assert.ok(start >= 0 && end > start, "Expected Wrangler JSON query output.\n" + output);
  const parsed = JSON.parse(output.slice(start, end + 1));
  const rows = [];
  function visit(value) {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value.results)) rows.push(...value.results);
    for (const [key, child] of Object.entries(value)) if (key !== "results") visit(child);
  }
  visit(parsed);
  return rows;
}

function query(state, sql) {
  return resultRows(runD1(state, ["--command", sql, "--json"]));
}

try {
  runD1(stateDir, ["--file", join(root, "schema.sql")]);
  console.log("PASS canonical schema.sql bootstraps a fresh local D1 database");

  const tables = new Set(query(
    stateDir,
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  ).map((row) => row.name));
  for (const [table, expected] of Object.entries(requiredColumns)) {
    assert.ok(tables.has(table), "Canonical schema is missing runtime table: " + table);
    const columns = new Set(query(stateDir, 'PRAGMA table_info("' + table + '")').map((row) => row.name));
    for (const column of expected) {
      assert.ok(columns.has(column), "Canonical schema is missing " + table + "." + column);
    }
  }
  console.log("PASS required tables and columns verified (" + Object.keys(requiredColumns).length + " runtime tables)");

  const seedSql = [
    "INSERT INTO documents (id, tenant, source, chunk, created_at, index_status) VALUES ('doc-alpha', 'tenant-alpha', 'fixture', 'alpha document', 100, 'INDEXED');",
    "INSERT INTO documents (id, tenant, source, chunk, created_at, index_status) VALUES ('doc-beta', 'tenant-beta', 'fixture', 'beta document', 101, 'INDEXED');",
    "INSERT INTO object_types (id, name, properties, created_at) VALUES ('type-fixture', 'Fixture', '{}', 100);",
    "INSERT INTO objects (id, type_id, tenant, properties, version, valid_from, created_at) VALUES ('object-alpha', 'type-fixture', 'tenant-alpha', '{\"label\":\"alpha\"}', 1, 100, 100);",
    "INSERT INTO objects (id, type_id, tenant, properties, version, valid_from, created_at) VALUES ('object-beta', 'type-fixture', 'tenant-beta', '{\"label\":\"beta\"}', 1, 100, 100);",
    "INSERT INTO links (id, tenant, from_id, to_id, type, properties, version, valid_from, created_at) VALUES ('link-alpha', 'tenant-alpha', 'object-alpha', 'object-alpha', 'related', '{}', 1, 100, 100);",
    "INSERT INTO links (id, tenant, from_id, to_id, type, properties, version, valid_from, created_at) VALUES ('link-beta', 'tenant-beta', 'object-beta', 'object-beta', 'related', '{}', 1, 100, 100);",
    "INSERT INTO lineage_events (id, tenant, object_id, parent_ids, transformation, pipeline_version, model, actor, metadata, ts) VALUES ('lin-alpha', 'tenant-alpha', 'shared-lineage-object', '[]', 'fixture', 'test', NULL, 'actor-alpha', '{}', 100);",
    "INSERT INTO lineage_events (id, tenant, object_id, parent_ids, transformation, pipeline_version, model, actor, metadata, ts) VALUES ('lin-beta', 'tenant-beta', 'shared-lineage-object', '[]', 'fixture', 'test', NULL, 'actor-beta', '{}', 101);",
    "INSERT INTO agent_plans (id, tenant, agent_id, goal, status, budget_calls, budget_cost, used_calls, used_cost, created_by, created_at, updated_at) VALUES ('plan-alpha', 'tenant-alpha', 'agent-fixture', 'alpha goal', 'pending_approval', 10, 1, 0, 0, 'actor-alpha', 100, 100);",
    "INSERT INTO agent_actions (id, plan_id, tenant, action, object_type, target_id, payload, estimated_cost, status, actor, created_at) VALUES ('action-alpha', 'plan-alpha', 'tenant-alpha', 'read', 'Fixture', NULL, '{}', 0, 'proposed', 'actor-alpha', 100);",
    "INSERT INTO access_policies (id, tenant, name, role, object_type, action, purpose, clearance, effect, priority, created_by, created_at) VALUES ('policy-alpha', 'tenant-alpha', 'alpha policy', '*', '*', 'read', '*', '*', 'allow', 100, 'actor-alpha', 100);",
    "INSERT INTO access_decisions (id, tenant, actor, action, object_type, purpose, effect, policy_id, reason, resource_id, created_at) VALUES ('decision-alpha', 'tenant-alpha', 'actor-alpha', 'read', 'Fixture', 'test', 'allow', 'policy-alpha', 'fixture', 'object-alpha', 100);",
    "INSERT INTO agent_plan_approvals (id, tenant, plan_id, plan_digest, approver_actor, auth_method, access_decision_id, reason, created_at, expires_at) VALUES ('approval-alpha', 'tenant-alpha', 'plan-alpha', 'digest-alpha', 'human-alpha', 'access', 'decision-alpha', 'approved', 100, 9999999999999);",
    "INSERT INTO swarm_tasks (id, parent_id, tenant, role, goal, status, attempts, created_at, updated_at) VALUES ('swarm-alpha', NULL, 'tenant-alpha', 'planner', 'alpha task', 'queued', 0, 100, 100);",
    "INSERT INTO audit_log (ts, action, actor, detail) VALUES (100, 'fixture', 'actor-alpha', '{}');",
    "UPDATE documents SET index_status = 'INDEXED' WHERE id = 'doc-alpha' AND tenant = 'tenant-alpha';",
    "UPDATE agent_plans SET status = 'approved', updated_at = 101 WHERE tenant = 'tenant-alpha' AND id = 'plan-alpha' AND status = 'pending_approval';",
    "UPDATE agent_plan_approvals SET consumed_at = 102 WHERE id = 'approval-alpha' AND tenant = 'tenant-alpha' AND plan_id = 'plan-alpha' AND plan_digest = 'digest-alpha' AND consumed_at IS NULL AND expires_at > 102;",
  ].join("\n");
  writeFileSync(seedPath, seedSql);
  runD1(stateDir, ["--file", seedPath]);
  console.log("PASS representative runtime INSERT and UPDATE statements execute");

  const alphaLineage = query(stateDir, "SELECT id FROM lineage_events WHERE tenant = 'tenant-alpha' AND object_id = 'shared-lineage-object' ORDER BY ts DESC LIMIT 10").map((row) => row.id);
  const betaLineage = query(stateDir, "SELECT id FROM lineage_events WHERE tenant = 'tenant-beta' AND object_id = 'shared-lineage-object' ORDER BY ts DESC LIMIT 10").map((row) => row.id);
  assert.deepEqual(alphaLineage, ["lin-alpha"]);
  assert.deepEqual(betaLineage, ["lin-beta"]);
  const alphaLinks = query(stateDir, "SELECT id FROM links WHERE tenant = 'tenant-alpha' AND from_id = 'object-alpha' AND valid_from <= 200 AND (valid_to IS NULL OR valid_to > 200) LIMIT 50").map((row) => row.id);
  const betaLinks = query(stateDir, "SELECT id FROM links WHERE tenant = 'tenant-beta' AND from_id = 'object-beta' AND valid_from <= 200 AND (valid_to IS NULL OR valid_to > 200) LIMIT 50").map((row) => row.id);
  assert.deepEqual(alphaLinks, ["link-alpha"]);
  assert.deepEqual(betaLinks, ["link-beta"]);
  const alphaPlans = query(stateDir, "SELECT id FROM agent_plans WHERE tenant = 'tenant-alpha' ORDER BY created_at DESC LIMIT 10").map((row) => row.id);
  assert.deepEqual(alphaPlans, ["plan-alpha"]);
  console.log("PASS tenant-scoped lineage, ontology links, and governed-plan reads");

  const missingTable = runD1(emptyStateDir, ["--command", "SELECT * FROM agent_plans LIMIT 1", "--json"], "failure");
  assert.match(missingTable, /no such table.*agent_plans/i);
  console.log("PASS missing required table produces an explicit local D1 error");
  console.log("PASS all disposable D1 runtime consumer contract assertions");
} finally {
  rmSync(configPath, { force: true });
  rmSync(tempRoot, { recursive: true, force: true });
}
