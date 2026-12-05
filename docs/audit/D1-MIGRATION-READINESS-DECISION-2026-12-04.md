# ASTON OS 15.5 — D1 Migration Readiness Decision

**Date:** 2026-12-04  
**Base commit:** `4d5c9c57cc489139022936bcb237ee330ab37c12`  
**Scope:** decision record from the D1 catalog inventory, migration SQL review, runtime-consumer contract test, and local rollback rehearsal.  
**Status:** readiness assessment only. No production migration is proposed for execution by this change.

## 1. Decision

**Do not apply the current six-file migration set to production. Do not apply `schema.sql` or the staging baseline to production.**

The repository currently has useful local evidence, but it does not yet have a proven, history-aware upgrade path for the configured production D1 database. The safe next action is to preserve the current state, establish a complete read-only production schema snapshot and recovery plan, then design and rehearse a dedicated additive upgrade path against disposable D1 fixtures.

This decision is deliberately conservative: no runtime behavior needs to change to record it.

## 2. Evidence considered

### Repository and CI evidence

- Main commit reviewed: `4d5c9c57cc489139022936bcb237ee330ab37c12` (merge of PR #109).
- PR #109 adds a Wrangler local-D1 contract rehearsal. It creates a disposable local database, applies canonical `schema.sql`, checks the required table/column contract, performs representative writes and tenant-filtered reads, and verifies a missing-table failure in a separate empty local database.
- The Cloudflare CI workflow for the merge commit completed successfully. This includes the D1 local compatibility rehearsal, local migration rollback rehearsal, D1 runtime consumer contract rehearsal, TypeScript check, security tests, and Wrangler dry runs. These are CI/local checks, not production D1 validation.
- The local rollback rehearsal proves Wrangler's behavior for a synthetic three-migration fixture: prior migration remains recorded, failed migration DDL is rolled back, and later migration is not applied. It does not prove that the existing ASTON migration set is a valid production upgrade.
- PR #105 (SQLite compatibility findings) and PR #108 (runtime-consumer map) remain open drafts as of this review. Their findings are treated as review evidence, not merged policy.

### Production catalog snapshot previously inspected read-only

- The configured production D1 catalog showed two ASTON application tables: `aston_engineering_audit` and `aston_engineering_tasks`.
- The Cloudflare internal `_cf_KV` table is not an ASTON application table.
- No `d1_migrations` table appeared in that catalog snapshot.
- The inspection queried catalog metadata only; it did not read application rows.

This snapshot is not a complete schema export and does not establish historical migration execution. Reconfirm the current catalog immediately before any future migration proposal.

### Runtime-consumer contract exercised locally

The PR #109 test covers these 12 table names against the canonical schema:

`documents`, `object_types`, `objects`, `links`, `lineage_events`, `agent_plans`, `agent_actions`, `agent_plan_approvals`, `access_policies`, `access_decisions`, `swarm_tasks`, and `audit_log`.

This validates the test's representative SQL contract against a local canonical-schema fixture. It does not prove that every feature is enabled or reachable in the currently deployed Worker, nor that the production D1 database has these tables.

## 3. Why the current migration set is not production-ready

The six files under `migrations/` are not a complete bootstrap or a verified upgrade chain:

| File | Current operation | Readiness issue |
|---|---|---|
| `20261117_agent_plan_approvals.sql` | Creates approval table and indexes | Does not create the parent `agent_plans` or `agent_actions` tables used by the governed-agent lifecycle. |
| `20261117_tenant_scoped_links.sql` | Adds `links.tenant` and indexes | Assumes `links` already exists; the migration set contains no base creation for it. |
| `20261118_rag_document_00_base.sql` | Creates base `documents` table | Uses `IF NOT EXISTS`; subsequent additive migrations still depend on the starting column set. |
| `20261118_rag_document_01_tenant.sql` | Adds `documents.tenant` | Fails if the canonical schema has already created that column. |
| `20261118_rag_document_02_status.sql` | Adds `documents.index_status` | Fails if the canonical schema has already created that column. |
| `20261119_lineage_tenant_isolation.sql` | Adds `lineage_events.tenant` and index | Assumes `lineage_events` exists; fails if canonical schema already has the column. |

The disposable compatibility rehearsal reproduced missing-base-table failures for `links` and `lineage_events`, and duplicate-column failures when the incremental files were run after the canonical schema.

The root `schema.sql` declares 21 application tables. The staging baseline also declares 21 tables, but its own header explicitly limits it to an isolated, empty staging database. Neither file is a safe production repair command.

## 4. Required migration strategy

A future production proposal must distinguish three starting states instead of assuming one:

1. **Empty database bootstrap** — a fresh disposable D1 database with no ASTON application tables.
2. **Observed production-like starting state** — a disposable fixture containing only the two application tables seen in the last read-only production catalog snapshot.
3. **Intermediate or canonical states** — only states supported by trustworthy deployment artifacts or reproduced from the exact repository history.

For each state, the rehearsal must verify:

- exact table and column definitions;
- primary keys, unique constraints, indexes, and foreign-key assumptions;
- all required runtime-consumer SQL statements;
- tenant isolation for every tenant-scoped read and write;
- behavior when a required table is missing;
- idempotency and safe stop-on-error behavior;
- recovery and rollback expectations.

A proposed additive bootstrap must use explicit preconditions. `CREATE TABLE IF NOT EXISTS` alone is insufficient where a table may already exist with an incompatible shape. Any column addition must first establish whether that column exists; never assume that a migration ledger is complete or authoritative when the production catalog snapshot did not contain one.

No ownership may be inferred for legacy rows. Any legacy tenant assignment requires an authoritative mapping and separate approval; otherwise records must remain unassigned and excluded from tenant-scoped access.

## 5. Production release gates

All gates below are mandatory before a production migration can even be considered:

- [ ] Reconfirm the production D1 database identity and active Worker binding through read-only inspection.
- [ ] Capture a complete schema-only snapshot: tables, columns, indexes, constraints, and any migration metadata. Do not read application rows unless a separate, justified review requires it.
- [ ] Establish an operator-approved backup and restore/PITR procedure, including a verified recovery point and responsible operator.
- [ ] Reconcile migration history from trustworthy deployment records; do not infer it from filenames, table presence, or the current repository alone.
- [ ] Confirm the exact runtime routes and queue consumers reachable in the deployed Worker version.
- [ ] Build disposable Wrangler local-D1 fixtures for every evidenced starting state and run the proposed upgrade end-to-end.
- [ ] Independently review the SQL diff, tenant predicates, failure modes, and rollback/recovery plan.
- [ ] Obtain explicit user approval for the specific production migration, target database, execution window, and recovery plan.

Passing CI, a local D1 rehearsal, or a Wrangler dry run does not satisfy these production gates.

## 6. Explicit non-actions

This decision record makes no production changes:

- No production or staging D1 SQL was executed.
- No migration file or schema was changed.
- No production rows were read, inserted, updated, or deleted.
- No Worker deployment, traffic change, binding change, secret change, or queue change was made.
- No staging migration was dispatched.
- No repository runtime code was changed.

## 7. Next implementation unit

After this decision record is reviewed, the next safe engineering unit is a **schema snapshot and upgrade-fixture rehearsal**, still local/read-only with respect to Cloudflare production. It should produce machine-checkable snapshots for the empty, production-like, and any evidence-backed intermediate fixtures before any executable production migration is authored.
