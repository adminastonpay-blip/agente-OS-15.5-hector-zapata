import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const root = process.cwd();
const database = "aston-d1-tenant-hito3-" + process.pid;
const tempRoot = mkdtempSync(join(tmpdir(), "aston-d1-tenant-hito3-"));
const stateDir = join(tempRoot, "d1-state");
const configPath = join(root, ".wrangler.d1-tenant-hito3-" + process.pid + "-" + randomUUID() + ".toml");
const seedPath = join(tempRoot, "tenant-fixtures.sql");

writeFileSync(configPath, [
  'name = "aston-d1-tenant-hito3"',
  'main = "src/index.ts"',
  'compatibility_date = "2026-11-03"',
  "",
  "[[d1_databases]]",
  'binding = "DB"',
  'database_name = "' + database + '"',
  'database_id = "00000000-0000-0000-0000-000000000031"',
  "",
].join("\n"));

function runD1(args) {
  mkdirSync(stateDir, { recursive: true });
  const result = spawnSync("npx", [
    "wrangler", "d1", "execute", database,
    "--local", "--config", configPath, "--persist-to", stateDir, ...args,
  ], {
    cwd: root, encoding: "utf8", timeout: 120_000,
    env: { ...process.env, CI: "true", NO_D1_WARNING: "true" },
  });
  if (result.error) throw result.error;
  const output = (result.stdout || "") + "\n" + (result.stderr || "");
  assert.equal(result.status, 0, "D1 command failed:\n" + output);
  return output;
}

function rowsFrom(output) {
  const start = output.indexOf("[");
  const end = output.lastIndexOf("]");
  assert.ok(start >= 0 && end > start, "Expected Wrangler JSON query output:\n" + output);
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

function query(sql) {
  return rowsFrom(runD1(["--command", sql, "--json"]));
}

try {
  runD1(["--file", join(root, "schema.sql")]);
  console.log("PASS canonical schema.sql bootstraps isolated local D1");

  writeFileSync(seedPath, [
    "INSERT INTO object_types (id, name, properties, created_at) VALUES ('hito3-type', 'Hito3Fixture', '{}', 1);",
    "INSERT INTO objects (id, type_id, tenant, properties, version, valid_from, created_at) VALUES ('alpha-object', 'hito3-type', 'tenant-alpha', '{\\"owner\\":\\"alpha\\"}', 1, 1, 1);",
    "INSERT INTO objects (id, type_id, tenant, properties, version, valid_from, created_at) VALUES ('beta-object', 'hito3-type', 'tenant-beta', '{\\"owner\\":\\"beta\\"}', 1, 1, 1);",
    "INSERT INTO documents (id, source, chunk, created_at, tenant, index_status) VALUES ('alpha-doc', 'fixture', 'alpha', 1, 'tenant-alpha', 'INDEXED');",
    "INSERT INTO documents (id, source, chunk, created_at, tenant, index_status) VALUES ('beta-doc', 'fixture', 'beta', 1, 'tenant-beta', 'INDEXED');",
    "INSERT INTO links (id, tenant, from_id, to_id, type, properties, version, valid_from, created_at) VALUES ('alpha-link', 'tenant-alpha', 'alpha-object', 'alpha-object', 'related', '{}', 1, 1, 1);",
    "INSERT INTO links (id, tenant, from_id, to_id, type, properties, version, valid_from, created_at) VALUES ('beta-link', 'tenant-beta', 'beta-object', 'beta-object', 'related', '{}', 1, 1, 1);",
    "INSERT INTO lineage_events (id, tenant, object_id, parent_ids, transformation, pipeline_version, actor, metadata, ts) VALUES ('alpha-lineage', 'tenant-alpha', 'shared-object', '[]', 'fixture', 'hito3', 'alpha-actor', '{}', 1);",
    "INSERT INTO lineage_events (id, tenant, object_id, parent_ids, transformation, pipeline_version, actor, metadata, ts) VALUES ('beta-lineage', 'tenant-beta', 'shared-object', '[]', 'fixture', 'hito3', 'beta-actor', '{}', 1);",
    "INSERT INTO access_policies (id, tenant, name, role, object_type, action, purpose, clearance, effect, priority, created_by, created_at) VALUES ('alpha-policy', 'tenant-alpha', 'alpha allow', '*', '*', 'read', '*', '*', 'allow', 100, 'alpha-actor', 1);",
    "INSERT INTO access_policies (id, tenant, name, role, object_type, action, purpose, clearance, effect, priority, created_by, created_at) VALUES ('beta-policy', 'tenant-beta', 'beta allow', '*', '*', 'read', '*', '*', 'allow', 100, 'beta-actor', 1);",
    "INSERT INTO access_decisions (id, tenant, actor, action, object_type, purpose, effect, reason, created_at) VALUES ('alpha-decision', 'tenant-alpha', 'alpha-actor', 'read', 'Fixture', 'hito3', 'allow', 'fixture', 1);",
    "INSERT INTO access_decisions (id, tenant, actor, action, object_type, purpose, effect, reason, created_at) VALUES ('beta-decision', 'tenant-beta', 'beta-actor', 'read', 'Fixture', 'hito3', 'allow', 'fixture', 1);"
  ].join("\n"));
  runD1(["--file", seedPath]);
  console.log("PASS fixtures seeded for two independent tenants");

  // D1 is not a row-level-security database: a raw query without tenant scope
  // can see both tenants. This is an explicit boundary assertion, not a pass
  // condition for application authorization.
  const unfiltered = query("SELECT tenant, id FROM objects WHERE type_id = 'hito3-type' ORDER BY tenant");
  assert.deepEqual(unfiltered.map((r) => r.tenant), ["tenant-alpha", "tenant-beta"]);
  console.log("PASS boundary confirmed: raw unfiltered D1 query can see both tenants (no native RLS)");

  const tables = [
    ["objects", "id"],
    ["documents", "id"],
    ["links", "id"],
    ["lineage_events", "id"],
    ["access_policies", "id"],
    ["access_decisions", "id"],
  ];
  for (const [table, key] of tables) {
    const alpha = query("SELECT tenant, " + key + " FROM " + table + " WHERE tenant = 'tenant-alpha'");
    const beta = query("SELECT tenant, " + key + " FROM " + table + " WHERE tenant = 'tenant-beta'");
    assert.ok(alpha.length > 0, table + " fixture missing for tenant-alpha");
    assert.ok(beta.length > 0, table + " fixture missing for tenant-beta");
    assert.ok(alpha.every((row) => row.tenant === "tenant-alpha"), table + " leaked tenant-beta to alpha query");
    assert.ok(beta.every((row) => row.tenant === "tenant-beta"), table + " leaked tenant-alpha to beta query");
    console.log("PASS tenant-scoped SQL isolation: " + table);
  }

  const alphaCrossRead = query("SELECT id FROM objects WHERE tenant = 'tenant-alpha' AND id = 'beta-object'");
  const betaCrossRead = query("SELECT id FROM objects WHERE tenant = 'tenant-beta' AND id = 'alpha-object'");
  assert.equal(alphaCrossRead.length, 0);
  assert.equal(betaCrossRead.length, 0);
  console.log("PASS explicit cross-tenant object reads return zero rows");

  const alphaLineage = query("SELECT id FROM lineage_events WHERE tenant = 'tenant-alpha' AND object_id = 'shared-object'");
  const betaLineage = query("SELECT id FROM lineage_events WHERE tenant = 'tenant-beta' AND object_id = 'shared-object'");
  assert.deepEqual(alphaLineage.map((r) => r.id), ["alpha-lineage"]);
  assert.deepEqual(betaLineage.map((r) => r.id), ["beta-lineage"]);
  console.log("PASS colliding external object identifier remains tenant-scoped in lineage");

  console.log("HITO3 D1 SQL INTEGRATION: PASS (10 assertions groups)");
} finally {
  try { rmSync(configPath, { force: true }); } catch {}
  try { rmSync(tempRoot, { recursive: true, force: true }); } catch {}
}
