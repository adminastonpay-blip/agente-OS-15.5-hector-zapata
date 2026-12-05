import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = process.cwd();
const database = "aston-d1-schema-snapshot";
const tempRoot = mkdtempSync(join(tmpdir(), "aston-d1-schema-snapshot-"));
const configPath = join(root, ".wrangler.d1-snapshot-" + process.pid + "-" + randomUUID() + ".toml");
const productionLikeSql = join(tempRoot, "production-like.sql");
const expectedCanonicalRuntimeTables = [
  "access_decisions", "access_policies", "agent_actions", "agent_plan_approvals",
  "agent_plans", "audit_log", "documents", "lineage_events", "links",
  "object_types", "objects", "swarm_tasks",
];

writeFileSync(configPath, [
  'name = "aston-d1-schema-snapshot"',
  'main = "src/index.ts"',
  'compatibility_date = "2026-11-03"',
  "",
  "[[d1_databases]]",
  'binding = "DB"',
  'database_name = "' + database + '"',
  'database_id = "00000000-0000-0000-0000-000000000004"',
  "",
].join("\n"));

writeFileSync(productionLikeSql, `
CREATE TABLE aston_engineering_audit (
  id TEXT PRIMARY KEY, tenant TEXT NOT NULL, task_id TEXT,
  actor TEXT NOT NULL, action TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL
);
CREATE TABLE aston_engineering_tasks (
  id TEXT PRIMARY KEY, tenant TEXT NOT NULL, title TEXT NOT NULL,
  status TEXT NOT NULL, priority TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL, created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
`);

function execute(stateDir, args) {
  mkdirSync(stateDir, { recursive: true });
  // This harness is intentionally local-only: --remote is never accepted or constructed.
  const result = spawnSync("npx", [
    "wrangler", "d1", "execute", database,
    "--local", "--config", configPath, "--persist-to", stateDir, ...args,
  ], {
    cwd: root, encoding: "utf8", timeout: 120_000,
    env: { ...process.env, CI: "true", NO_D1_WARNING: "true" },
  });
  if (result.error) throw result.error;
  const output = (result.stdout || "") + "\n" + (result.stderr || "");
  assert.equal(result.status, 0, "Local D1 command failed.\n" + output);
  return output;
}

function parseRows(output) {
  const start = output.indexOf("[");
  const end = output.lastIndexOf("]");
  assert.ok(start >= 0 && end > start, "Expected Wrangler JSON output.\n" + output);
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

function query(stateDir, sql) {
  return parseRows(execute(stateDir, ["--command", sql, "--json"]));
}

function snapshot(stateDir, label) {
  const objects = query(stateDir,
    "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name");
  const tables = objects.filter((item) => item.type === "table");
  const columns = {};
  for (const table of tables) {
    const safeName = table.name.replaceAll('"', '""');
    columns[table.name] = query(stateDir, 'PRAGMA table_info("' + safeName + '")')
      .map((column) => ({
        name: column.name, type: column.type, notnull: Number(column.notnull),
        default: column.dflt_value, primaryKeyPosition: Number(column.pk),
      }));
  }
  const normalized = JSON.stringify({ objects, columns });
  return {
    fixture: label,
    tableCount: tables.length,
    indexCount: objects.filter((item) => item.type === "index").length,
    tables: tables.map((item) => item.name),
    fingerprintSha256: createHash("sha256").update(normalized).digest("hex"),
  };
}

try {
  const emptyState = join(tempRoot, "empty");
  const productionLikeState = join(tempRoot, "production-like");
  const canonicalState = join(tempRoot, "canonical");

  const empty = snapshot(emptyState, "empty-database");
  assert.equal(empty.tableCount, 0, "Empty fixture must start without application tables.");

  execute(productionLikeState, ["--file", productionLikeSql]);
  const productionLike = snapshot(productionLikeState, "production-like-two-table-fixture");
  assert.deepEqual(productionLike.tables, ["aston_engineering_audit", "aston_engineering_tasks"]);

  execute(canonicalState, ["--file", join(root, "schema.sql")]);
  const canonical = snapshot(canonicalState, "canonical-schema-sql");
  for (const table of expectedCanonicalRuntimeTables) {
    assert.ok(canonical.tables.includes(table), "Canonical schema missing runtime table: " + table);
  }

  console.log(JSON.stringify({
    mode: "local-only",
    source: "schema.sql plus synthetic disposable fixtures",
    snapshots: [empty, productionLike, canonical],
    note: "Fingerprints describe these local fixtures only; they are not a production D1 snapshot.",
  }, null, 2));
  console.log("PASS local D1 schema snapshot rehearsal");
} finally {
  rmSync(configPath, { force: true });
  rmSync(tempRoot, { recursive: true, force: true });
}
