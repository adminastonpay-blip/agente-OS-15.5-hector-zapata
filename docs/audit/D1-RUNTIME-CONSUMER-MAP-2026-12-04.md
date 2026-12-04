# ASTON OS 15.5 — D1 Runtime Consumer Map

**Date:** 2026-12-04  
**Reviewed source commit:** `318df78c9b8c9ae00127de65fa8135ca53f88161`  
**Scope:** source-level mapping of D1 SQL consumers, entrypoint dispatch, and failure behavior.  
**Change type:** documentation only. No SQL, schema, runtime code, configuration, secrets, bindings, or infrastructure changed.

## 1. Safety boundary

This review is based on repository source and the previously recorded read-only production D1 catalog snapshot. It does not query or modify remote D1. It does not prove that every route is enabled in the active production deployment: deployed bindings, traffic, identity policy, and runtime reachability require separate validation.

No migration is approved by this document. In particular, do not apply `schema.sql`, `migrations-staging/0001_staging_baseline.sql`, or the six incremental files to production as a batch.

## 2. Confirmed runtime dispatch

The Worker entrypoint imports and dispatches `handleGovernedAgents` and `handleV21`. It also exports the ETL queue handler. Therefore, the following source paths are connected to the main Worker entrypoint:

- Governed agent plan routes in `src/agents/governed.ts`.
- RAG, ontology, lineage, swarm, and audit routes in `src/routes/v21.ts`.
- ETL queue processing through the exported `queue()` handler; actual queue activation remains environment/binding dependent.

The entrypoint does not import/dispatch the standalone `handleAccess`, `handleTrust`, or `handleDecisions` route handlers in the reviewed source snapshot. Their direct HTTP surfaces must not be treated as live solely because their source files exist. Some helper functions are still called transitively: `evaluateAccess` from `src/access/access.ts` is used by governed-agent plan operations.

## 3. D1 table consumer map

| Table | Source consumer and operation | Runtime relationship | Missing-table behavior / assessment |
|---|---|---|---|
| `documents` | `src/routes/v21.ts`: RAG ingest INSERT and index-status UPDATE; `src/etl.ts`: queue consumer INSERT and cron SELECT | Main `handleV21` route and exported queue handler | RAG ingest returns persistence failure; queue consumer catches the failure and retries the message. This is a direct dependency for D1-backed RAG/ETL. |
| `object_types` | `src/ontology.ts`: create object type INSERT | Called by dispatched `/v1/ontology/types` route | Ontology type creation fails if absent. |
| `objects` | `src/ontology.ts`: create/read objects; `src/access/access.ts`: secure object reads | Ontology object creation route is dispatched; secure-read helper is not itself wired as a direct route in this entrypoint | Object/ontology workflows fail if absent. |
| `links` | `src/ontology.ts`: create and traverse tenant-scoped links | Called by dispatched `/v1/ontology/links` and impact paths | Link creation/traversal fails if absent. Existing tenant migration only ALTERs this table; it does not create its base. |
| `lineage_events` | `src/lineage.ts`: INSERT and SELECT; called from RAG, ETL, ontology, and governed-agent flows | Transitive dependency of several dispatched routes and queue work | When DB is bound, `emitLineage` attempts the INSERT without swallowing the error. A missing table can fail the calling operation. Existing migration only ALTERs this table; it does not create its base. |
| `agent_plans` | `src/agents/governed.ts`: plan INSERT, SELECT, UPDATE | Main entrypoint dispatches `handleGovernedAgents` | Mandatory for governed-plan lifecycle; create/list/approve/execute paths fail if absent. No base-table migration was found. |
| `agent_actions` | `src/agents/governed.ts`: action INSERT, SELECT, UPDATE | Main entrypoint dispatches `handleGovernedAgents` | Mandatory for governed-plan lifecycle; no base-table migration was found. |
| `agent_plan_approvals` | `src/agents/governed.ts`: approval INSERT, SELECT, single-use UPDATE | Main entrypoint dispatches `handleGovernedAgents` | Mandatory for durable approval/execute path. A migration creates this table, but the parent plan/action tables have no base migrations. |
| `access_policies` | `src/access/access.ts`: SELECT/UPSERT used by `evaluateAccess` | `evaluateAccess` is called by governed-agent plan create/approve/execute flows | Missing table prevents the access decision needed by governed plans. No base-table migration was found. |
| `access_decisions` | `src/access/access.ts`: INSERT for each access evaluation | Transitive dependency of governed-agent flows | Missing table causes access evaluation to fail. No base-table migration was found. |
| `swarm_tasks` | `src/do/supervisor.ts`: INSERT for parent and child task records | Supervisor DO is called by dispatched `/v1/swarm/plan` | Writes are explicitly best-effort (`.catch(() => {})`); task execution may continue without D1 task records. No base migration was found. |
| `audit_log` | `src/routes/v21.ts`: INSERT for `/v1/audit` and decision audit | Main `handleV21` route | INSERT errors are swallowed. The route's `persisted.d1` indicator reflects binding presence, not confirmed row persistence; treat this as a reporting/observability limitation. No base migration was found. |

### Source-only tables requiring separate reachability proof

The repository schema also declares tables such as `decisions`, `decision_evidence`, `decision_feedback`, `extraction_certificates`, `object_type_versions`, and `quarantine_objects`. Their source modules contain SQL references, but the corresponding standalone route handlers are not directly dispatched by the reviewed `src/index.ts` snapshot. Do not classify these as active production route dependencies without tracing every transitive call site and verifying deployment/version reachability.

## 4. Migration compatibility findings

The six production migration files do not form a complete bootstrap:

1. `20261117_agent_plan_approvals.sql` creates approvals but not `agent_plans` or `agent_actions`.
2. `20261117_tenant_scoped_links.sql` adds a column to `links` but does not create `links`.
3. `20261118_rag_document_00_base.sql` creates `documents`; the following migrations add tenant and index status.
4. `20261119_lineage_tenant_isolation.sql` adds a column to `lineage_events` but does not create `lineage_events`.
5. The canonical `schema.sql` and staging baseline already include columns that the incremental tenant/status migrations attempt to add. Applying both paths to the same database can produce duplicate-column failures.
6. The inspected production catalog snapshot contained only `aston_engineering_audit` and `aston_engineering_tasks` as ASTON application tables and did not show a `d1_migrations` ledger. That snapshot does not establish which migrations were applied historically.

The SQLite rehearsal in PR #105 and Wrangler/Miniflare local rollback harness in PRs #106/#107 are distinct test layers. Passing local rollback tests does not resolve missing base tables or establish the production migration history.

## 5. Safe next validation gate

Before proposing any D1 schema changes:

1. Freeze the deployed Worker version and exact production binding configuration using read-only inspection.
2. Confirm the active Worker commit/version and whether the relevant D1-backed routes and queue consumer are reachable under current auth/binding configuration.
3. Recover migration history from trustworthy deployment records; do not infer it from table presence or source files.
4. Build disposable Wrangler/Miniflare D1 fixtures for:
   - empty-database bootstrap;
   - the exact inspected legacy catalog;
   - each evidence-backed intermediate schema state;
   - canonical schema followed by attempted incremental migrations.
5. Assert required tables/columns/indexes and representative parameterized SQL for the confirmed runtime paths.
6. Verify tenant scoping and failure behavior, including that missing audit/lineage storage is not falsely reported as durable persistence.
7. Only then prepare a separately reviewed migration proposal with explicit preconditions, backups/recovery, and a no-write production rehearsal.

## 6. Explicit non-actions

- No production or staging D1 query/write was performed during this source review.
- No migration was applied or rewritten.
- No Worker was deployed; no traffic, binding, secret, route, or namespace was changed.
- No runtime code or schema was modified.
- This document is not approval to execute a migration.
