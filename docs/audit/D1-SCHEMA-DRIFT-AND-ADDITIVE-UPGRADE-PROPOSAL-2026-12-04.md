# ASTON OS 15.5 — D1 Schema Drift & Additive Upgrade Proposal

**Date:** 2026-12-04 (Argentina local date)  
**Base commit:** `7b4e6ddab6871358086172e5ef7333217f70427b` (PR #111 merge)  
**Status:** proposal and evidence classification only — no executable production migration is included or approved.  
**Scope:** existing D1 schema artifacts, the six checked-in migrations, the 12-table runtime-consumer contract, and the local schema snapshot rehearsal.

## 1. Decision

Do not apply the current six-file migration directory, root `schema.sql`, or the staging baseline to production as a batch.

The next safe direction is a **preflighted, additive-only upgrade design**. It must preserve every existing table and row, create only explicitly approved missing runtime tables, add only individually verified missing columns, and stop on any unknown or incompatible shape. It must not infer tenant ownership or silently repair an unexpected schema.

This document does not contain SQL intended for execution. It does not authorize production or staging changes.

## 2. Evidence and limits

### Repository evidence

- Root `schema.sql` declares 21 application tables.
- The local D1 runtime-consumer contract covers 12 table names: `documents`, `object_types`, `objects`, `links`, `lineage_events`, `agent_plans`, `agent_actions`, `agent_plan_approvals`, `access_policies`, `access_decisions`, `swarm_tasks`, and `audit_log`.
- The detailed source-level runtime-consumer map is documented in open draft PR #108 and has not been merged; treat its route/reachability classifications as provisional until reviewed.
- PR #111's Wrangler rehearsal successfully captured local snapshots for an empty database, a **synthetic** two-table fixture, and the canonical `schema.sql` fixture. The synthetic fixture is not a live production snapshot.
- Cloudflare CI step `D1 local schema snapshot rehearsal (local only)` completed successfully on the PR #111 head commit.
- The six files under `migrations/` are incremental fragments, not a complete and history-aware production bootstrap.
- `wrangler.toml` configures the production DB binding and a separate preview DB with `migrations_dir = "migrations"`. The preview migration setting must not be mistaken for proof that those migrations ran against production.

### Previously recorded production observation — stale until rechecked

A prior read-only catalog inspection recorded two ASTON application tables: `aston_engineering_audit` and `aston_engineering_tasks`. It did not show a `d1_migrations` table. That observation did not include application rows and did not establish migration history.

**This is not a current production snapshot.** Before any future production-specific plan, an operator must re-confirm the target database identity and collect a complete schema-only catalog through a separately approved read-only inspection. The local synthetic fixture must never be represented as production evidence.

## 3. Drift classification

| Runtime table | Canonical schema | Existing migration coverage | Assessment |
|---|---|---|---|
| `documents` | Full table includes `tenant` and `index_status` | Base create, then tenant and status ALTERs | **Conflicting paths.** Canonical schema followed by incremental ALTERs duplicates columns. Existing legacy shape must be inspected before selecting a path. |
| `object_types` | Present | None | **Missing bootstrap coverage.** Candidate for create-if-absent only after exact runtime contract review. |
| `objects` | Present | None | **Missing bootstrap coverage.** Candidate for create-if-absent only after exact runtime contract review. |
| `links` | Full table includes `tenant` | Adds `tenant` and indexes only | **Incomplete and shape-sensitive.** Migration assumes base table exists; canonical schema already has the column. |
| `lineage_events` | Full table includes `tenant` | Adds `tenant` and index only | **Incomplete and shape-sensitive.** Migration assumes base table exists; canonical schema already has the column. |
| `agent_plans` | Present | None | **Missing bootstrap coverage.** Required by the governed-agent lifecycle in the source-level consumer map. |
| `agent_actions` | Present | None | **Missing bootstrap coverage.** Required by the governed-agent lifecycle in the source-level consumer map. |
| `agent_plan_approvals` | Present | Create table and indexes | **Partial coverage.** Approval table exists as a migration, but its plan/action parent tables have no base migrations. |
| `access_policies` | Present | None | **Missing bootstrap coverage.** Source-level access evaluation dependency. |
| `access_decisions` | Present | None | **Missing bootstrap coverage.** Source-level access decision audit dependency. |
| `swarm_tasks` | Present | None | **Missing bootstrap coverage.** Source consumer is best-effort; runtime activation remains binding/route dependent. |
| `audit_log` | Present | None | **Missing bootstrap coverage and tenant-model question.** Canonical table has no `tenant` column; do not add one until every writer, reader, and retention/reporting contract is reconciled. |

### Other canonical tables

The remaining nine canonical tables are not part of the 12-table runtime-consumer contract exercised by PR #109. Their source modules and route reachability need separate review before treating them as mandatory production dependencies. Do not create all 21 tables merely because they appear in `schema.sql`.

## 4. Structural hazards to preserve in the design

1. **No complete base chain:** the current migrations do not create the base `links`, `lineage_events`, `agent_plans`, `agent_actions`, `access_policies`, `access_decisions`, `swarm_tasks`, or `audit_log` tables.
2. **Duplicate-column hazards:** the canonical schema already defines `documents.tenant`, `documents.index_status`, `links.tenant`, and `lineage_events.tenant`; the incremental migrations attempt to add those columns.
3. **No trustworthy migration ledger in the last observed catalog:** do not assume filenames or the current `migrations/` directory describe what was deployed.
4. **Tenant ownership:** legacy rows must never be assigned a tenant by guess, default business logic, or inferred actor. Existing empty-tenant semantics must remain excluded from tenant-scoped access until an authoritative mapping is separately approved.
5. **Audit isolation:** `audit_log` in the canonical schema is not tenant-scoped. Confirm whether the application writes tenant identifiers into `detail`, how reads are scoped, and whether the table is intended to be global before proposing any shape change.
6. **Constraints and indexes:** table existence alone is insufficient. Compare exact column order/types/nullability/defaults, primary-key positions, unique/check constraints, indexes and their column order, and foreign-key declarations. The canonical schema currently declares a CHECK on `agent_plan_approvals.auth_method` and a UNIQUE constraint on `object_type_versions(tenant, type_id, version)`; these must not be lost by a simplified recreation.
7. **No implicit rollback promise:** additive DDL may not have a safe inverse. Recovery must be based on an operator-approved backup/restore point, not a destructive down migration.

## 5. Proposed additive upgrade algorithm — design only

For each evidence-backed starting-state fixture, the future runner should implement this sequence:

1. **Identify target and freeze:** verify database identity, Worker binding/version, and the approved change window. Production execution is outside this proposal.
2. **Read-only preflight:** collect `sqlite_master`, `PRAGMA table_info`, `PRAGMA index_list`, `PRAGMA index_info`, and `PRAGMA foreign_key_list` for every in-scope table. Capture exact definitions and a deterministic fingerprint.
3. **Classify every object:** each required table is either absent, exactly compatible, or incompatible/unknown. An incompatible or unknown table stops the entire plan before any DDL.
4. **Create missing tables only:** create only tables explicitly approved in the reviewed allowlist, using definitions reviewed against actual SQL consumers. Never replace or drop an existing table.
5. **Add missing columns individually:** because SQLite/D1 does not provide a portable `ADD COLUMN IF NOT EXISTS` guard, the orchestrator must inspect each table first and issue an ALTER only when the column is proven absent. If present with a different type, nullability, default, or semantics, stop for manual review.
6. **Create indexes after their columns are verified:** compare index definitions, not only names. A same-named but different index is a conflict, not success.
7. **Re-snapshot and verify:** compare the resulting catalog to the expected schema contract, then execute the exact representative parameterized statements for each confirmed runtime consumer.
8. **Verify tenant boundaries:** run positive and negative cross-tenant tests for every tenant-scoped consumer. Do not backfill ownership.
9. **Record evidence:** store before/after schema-only snapshots, fingerprints, tool versions, SQL statement hashes, test results, and reviewer approval in an auditable change record.

A failure at any preflight or postcondition must stop the sequence. No `DROP`, `REPLACE`, table rebuild, destructive column rewrite, row backfill, or automatic tenant assignment is in scope.

## 6. Required disposable fixtures

The next test unit should exercise the proposed algorithm only in Wrangler local D1 with isolated temporary persistence directories:

- **Empty fixture:** no ASTON application tables.
- **Observed-catalog fixture:** synthetic `aston_engineering_audit` and `aston_engineering_tasks` only; explicitly not claimed to be production.
- **Canonical fixture:** root `schema.sql` already applied.
- **Legacy documents fixture:** only if backed by a trustworthy schema artifact; test each verified column combination, including missing/present `tenant` and `index_status`.
- **Partial legacy fixture:** each base-table presence/absence state only when supported by deployment evidence.
- **Conflict fixtures:** same table or index name with incompatible definitions; runner must fail before writes.
- **Tenant fixture:** two synthetic tenants plus unassigned legacy rows; prove no cross-tenant reads/writes and no ownership inference.

Required assertions include idempotent rerun, deterministic fingerprints, stop-on-conflict, index/constraint preservation, prepared-statement compatibility, and tenant isolation. Tests must use `--local` and a disposable `--persist-to` directory. The test must not accept or construct `--remote`.

## 7. Production gates — unchanged

No production proposal can be considered executable until all of these are independently satisfied:

- [ ] Reconfirm production D1 ID and active Worker binding/version with read-only inspection.
- [ ] Capture a current complete schema-only snapshot, including indexes and constraints.
- [ ] Recover migration history from trustworthy deployment records, or explicitly document that it is unknown.
- [ ] Verify exact deployed route and queue reachability for every in-scope consumer.
- [ ] Review the SQL and tenant predicates against source consumers.
- [ ] Verify operator-approved backup and restore/PITR procedure and recovery point.
- [ ] Pass every applicable disposable local D1 fixture and adversarial conflict test.
- [ ] Obtain independent engineering/security review.
- [ ] Obtain explicit user approval for the exact target, SQL, execution window, and recovery plan.

Passing GitHub Actions or local D1 tests does not satisfy these production gates.

## 8. Explicit non-actions

- No production or staging D1 query/write was performed for this proposal.
- No migration SQL was authored for execution or applied.
- No application rows were read, backfilled, changed, or deleted.
- No Worker deployment, traffic, binding, secret, queue, or infrastructure change was made.
- No existing migration, `schema.sql`, or runtime code was modified.
- No tenant ownership was inferred.
