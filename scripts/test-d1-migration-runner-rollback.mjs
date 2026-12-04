import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, relative, sep } from "node:path";
import { randomUUID } from "node:crypto";

const root = process.cwd();
const database = "aston-d1-runner-rollback";
const tempRoot = mkdtempSync(join(root, ".tmp-aston-d1-runner-"));
const migrationsDir = join(tempRoot, "migrations");
const stateDir = join(tempRoot, "persist");
const configPath = join(root, `.wrangler.d1-runner-${process.pid}-${randomUUID()}.toml`);

mkdirSync(migrationsDir, { recursive: true });
writeFileSync(join(migrationsDir, "0001_create_probe.sql"), `
CREATE TABLE migration_probe (id INTEGER PRIMARY KEY);
`);
writeFileSync(join(migrationsDir, "0002_fail_after_ddl.sql"), `
CREATE TABLE migration_probe_rollback (id INTEGER PRIMARY KEY);
INSERT INTO intentionally_missing_table (id) VALUES (1);
`);
writeFileSync(join(migrationsDir, "0003_must_not_run.sql"), `
CREATE TABLE migration_probe_unreached (id INTEGER PRIMARY KEY);
`);

const migrationsPath = relative(root, migrationsDir).split(sep).join("/");
writeFileSync(configPath, `
name = "aston-d1-runner-rollback"
main = "src/index.ts"
compatibility_date = "2026-11-03"

[[d1_databases]]
binding = "DB"
database_name = "${database}"
database_id = "00000000-0000-0000-0000-000000000002"
migrations_dir = "${migrationsPath}"
`);

function run(args, expectedStatus) {
  const result = spawnSync("npx", ["wrangler", ...args], {
    cwd: root,
    encoding: "utf8",
    timeout: 120_000,
    env: { ...process.env, CI: "true", NO_D1_WARNING: "true" },
  });
  if (result.error) throw result.error;
  const output = `${result.stdout || ""}\n${result.stderr || ""}`;
  if (expectedStatus === "failure") {
    assert.notEqual(result.status, 0, `Expected command to fail:\n${output}`);
  } else {
    assert.equal(result.status, 0, `Expected command to pass:\n${output}`);
  }
  return output;
}

try {
  const migrationArgs = [
    "d1", "migrations", "apply", database,
    "--local", "--config", configPath, "--persist-to", stateDir,
  ];
  const failedApply = run(migrationArgs, "failure");
  assert.match(
    failedApply,
    /intentionally_missing_table|no such table/i,
    `The second fixture migration should fail for its deliberate missing table.\n${failedApply}`,
  );

  const query = run([
    "d1", "execute", database,
    "--local", "--config", configPath, "--persist-to", stateDir,
    "--command",
    "SELECT 'ledger' AS kind, name FROM d1_migrations UNION ALL SELECT 'table' AS kind, name FROM sqlite_master WHERE type='table' AND name LIKE 'migration_probe%';",
    "--json",
  ], "success");

  const jsonStart = query.indexOf("[");
  const jsonEnd = query.lastIndexOf("]");
  assert.ok(jsonStart >= 0 && jsonEnd > jsonStart, `Expected JSON query output.\\n${query}`);
  const parsed = JSON.parse(query.slice(jsonStart, jsonEnd + 1));
  const payload = Array.isArray(parsed) ? parsed : [parsed];
  const rows = payload.flatMap((item) => item.results || item.result || []);
  const ledgerNames = rows.filter((row) => row.kind === "ledger").map((row) => row.name);
  const tableNames = rows.filter((row) => row.kind === "table").map((row) => row.name);

  assert.ok(
    ledgerNames.includes("0001_create_probe.sql"),
    `The first migration must remain applied.\n${query}`,
  );
  assert.ok(
    !ledgerNames.includes("0002_fail_after_ddl.sql"),
    `The failed migration must not be recorded in the ledger.\n${query}`,
  );
  assert.ok(
    !ledgerNames.includes("0003_must_not_run.sql"),
    `The migration after the failure must not run.\n${query}`,
  );
  assert.ok(
    tableNames.includes("migration_probe"),
    `The first migration's table must remain.\n${query}`,
  );
  assert.ok(
    !tableNames.includes("migration_probe_rollback"),
    `DDL from the failed migration must roll back.\n${query}`,
  );
  assert.ok(
    !tableNames.includes("migration_probe_unreached"),
    `DDL from the migration after failure must not exist.\n${query}`,
  );

  console.log("PASS: Wrangler D1 local migration runner preserved the prior migration.");
  console.log("PASS: failed migration was rolled back and omitted from d1_migrations.");
  console.log("PASS: later migrations were not applied after the failure.");
} finally {
  rmSync(configPath, { force: true });
  rmSync(tempRoot, { recursive: true, force: true });
}
