import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const root = process.cwd();
const database = "aston-d1-schema-rehearsal";
const configPath = join(root, `.wrangler.d1-rehearsal-${process.pid}-${randomUUID()}.toml`);
const tempRoot = mkdtempSync(join(tmpdir(), "aston-d1-schema-rehearsal-"));

const migrationFiles = [
  "20261117_agent_plan_approvals.sql",
  "20261117_tenant_scoped_links.sql",
  "20261118_rag_document_00_base.sql",
  "20261118_rag_document_01_tenant.sql",
  "20261118_rag_document_02_status.sql",
  "20261119_lineage_tenant_isolation.sql",
];

const productionLikeFixture = join(tempRoot, "production-like-catalog.sql");
writeFileSync(productionLikeFixture, `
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

writeFileSync(configPath, `
name = "aston-d1-schema-rehearsal"
main = "src/index.ts"
compatibility_date = "2026-11-03"

[[d1_databases]]
binding = "DB"
database_name = "${database}"
database_id = "00000000-0000-0000-0000-000000000001"
`);

function executeLocal(stateDir, filePath) {
  mkdirSync(stateDir, { recursive: true });
  const result = spawnSync(
    "npx",
    [
      "wrangler",
      "d1",
      "execute",
      database,
      "--local",
      "--config",
      configPath,
      "--persist-to",
      stateDir,
      "--file",
      filePath,
    ],
    {
      cwd: root,
      encoding: "utf8",
      timeout: 120_000,
      env: { ...process.env, CI: "true", NO_D1_WARNING: "true" },
    },
  );

  if (result.error) throw result.error;
  return {
    status: result.status,
    output: `${result.stdout || ""}\n${result.stderr || ""}`,
  };
}

function expectPass(label, stateDir, filePath) {
  const result = executeLocal(stateDir, filePath);
  assert.equal(
    result.status,
    0,
    `Expected local D1 SQL to pass: ${label}\n${result.output}`,
  );
  console.log(`PASS ${label}`);
}

function expectFailure(label, stateDir, filePath, pattern) {
  const result = executeLocal(stateDir, filePath);
  assert.notEqual(
    result.status,
    0,
    `Expected local D1 SQL to fail: ${label}\n${result.output}`,
  );
  assert.match(
    result.output,
    pattern,
    `Unexpected local D1 failure for ${label}\n${result.output}`,
  );
  console.log(`PASS ${label} (expected incompatibility reproduced)`);
}

function runMigrationSet(name, setup) {
  const stateDir = join(tempRoot, name);
  if (setup) expectPass(`${name}: fixture setup`, stateDir, setup);

  for (const file of migrationFiles) {
    const migrationPath = resolve(root, "migrations", file);
    const label = `${name}: ${file}`;

    if (file === "20261117_tenant_scoped_links.sql") {
      const pattern = name === "canonical-schema"
        ? /duplicate column name: tenant/i
        : /no such table.*links/i;
      expectFailure(label, stateDir, migrationPath, pattern);
    } else if (file === "20261119_lineage_tenant_isolation.sql") {
      const pattern = name === "canonical-schema"
        ? /duplicate column name: tenant/i
        : /no such table.*lineage_events/i;
      expectFailure(label, stateDir, migrationPath, pattern);
    } else if (file === "20261118_rag_document_01_tenant.sql" && name === "canonical-schema") {
      expectFailure(label, stateDir, migrationPath, /duplicate column name: tenant/i);
    } else if (file === "20261118_rag_document_02_status.sql" && name === "canonical-schema") {
      expectFailure(label, stateDir, migrationPath, /duplicate column name: index_status/i);
    } else {
      expectPass(label, stateDir, migrationPath);
    }
  }


  if (name === "canonical-schema") {
    const state = executeLocal(stateDir, resolve(root, "migrations/20261118_rag_document_01_tenant.sql"));
    assert.notEqual(state.status, 0);
    assert.match(state.output, /duplicate column name: tenant/i);
    const status = executeLocal(stateDir, resolve(root, "migrations/20261118_rag_document_02_status.sql"));
    assert.notEqual(status.status, 0);
    assert.match(status.output, /duplicate column name: index_status/i);
    console.log("PASS canonical-schema: documents tenant/status duplicate-column failures reproduced");
  }
}

try {
  runMigrationSet("empty-database", null);
  runMigrationSet("production-like-catalog", productionLikeFixture);
  runMigrationSet("canonical-schema", resolve(root, "schema.sql"));
  console.log("PASS all disposable local D1 schema compatibility assertions");
} finally {
  rmSync(configPath, { force: true });
  rmSync(tempRoot, { recursive: true, force: true });
}
