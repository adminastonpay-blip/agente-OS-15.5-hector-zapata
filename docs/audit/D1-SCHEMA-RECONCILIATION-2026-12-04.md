# ASTON OS 15.5 — D1 Schema Reconciliation

**Date:** 2026-12-04  
**Base commit:** `102102d57fd3e16171ede9fe649969d8e33d1e2a`  
**Scope:** read-only comparison of repository schema, migration files, source consumers, and the configured production D1 catalog.  
**Status:** inventory and risk classification; no migration plan is approved or executed.

## 1. Safety boundary

This document records inspection only. It does not authorize or perform:
- SQL writes or migrations against production D1;
- staging deployment, Worker deployment, traffic changes, or binding changes;
- secret changes, database replacement, data backfills, or tenant ownership inference;
- application code changes or schema changes.

The production D1 catalog was queried read-only through `sqlite_master`. No application rows were read.

## 2. Evidence snapshot

Repository state:
- `schema.sql` declares **21 application tables**.
- `migrations-staging/0001_staging_baseline.sql` also declares **21 application tables** and is explicitly marked for an isolated, empty staging D1. It must not be applied to production.
- `migrations/` contains six incremental SQL files. It is not a complete production bootstrap.
- Production `wrangler.toml` points the `DB` binding at D1 database ID `04ef0fcc-cf13-494c-8752-a300d6e6fe90`.

Production D1 read-only catalog:
- Application tables present: `aston_engineering_audit`, `aston_engineering_tasks`.
- Cloudflare internal table present: `_cf_KV` (not an ASTON application table).
- No `d1_migrations` table appeared in the inspected catalog; therefore this snapshot provides no in-database migration ledger.
- The catalog query returned table and index definitions only; no application rows were selected.

This confirms a schema/catalog mismatch. It does **not** prove that every table in `schema.sql` is required by the currently active Worker routes.

## 3. Table dependency matrix

“Consumer located” means a source file references the named D1 table in a search result or inspected SQL statement. It is not a claim that the associated feature is live or reachable in production.

| Table | In production D1 | Source consumer located | Production migration coverage | Initial assessment |
|---|---:|---|---|---|
| `documents` | No | `src/etl.ts`, `src/routes/v21.ts` | Base create + tenant + index-status alterations | Direct runtime dependency for RAG/ETL paths; migration chain exists but is untracked in current catalog. |
| `messages` | No | No confirmed D1 SQL consumer in this pass | None | Schema-only until exact SQL call sites are proven. |
| `object_types` | No | `src/ontology.ts` | None | Direct ontology dependency; no production base migration. |
| `objects` | No | `src/ontology.ts`, `src/infra/stack.ts`, `src/do/simulation.ts` | None | Direct ontology/related module dependency; no production base migration. |
| `links` | No | `src/ontology.ts`, `src/routes/v21.ts` | Tenant-column alteration only | Base table is absent from production migrations; alteration assumes it already exists. |
| `lineage_events` | No | `src/lineage.ts` | Tenant-column alteration only | Base table is absent from production migrations; alteration assumes it already exists. |
| `swarm_tasks` | No | `src/do/supervisor.ts` | None | Source consumer located; exact runtime path and D1 reachability require follow-up. |
| `simulations` | No | No confirmed D1 SQL consumer in this pass | None | Schema-only until exact SQL call sites are proven. |
| `audit_log` | No | `src/routes/v21.ts` | None | Route writes are conditional on DB binding; missing table can break the corresponding path. |
| `extraction_certificates` | No | `src/extraction/certificate.ts` | None | Direct module dependency; no production base migration. |
| `object_type_versions` | No | `src/ontology/trust.ts` | None | Direct trust-layer dependency; no production base migration. |
| `data_contracts` | No | No confirmed D1 SQL consumer in this pass | None | Schema-only until exact SQL call sites are proven. |
| `quarantine_objects` | No | `src/ontology/trust.ts` | None | Direct trust-layer dependency; no production base migration. |
| `access_policies` | No | `src/access/access.ts` | None | Direct authorization-data dependency; no production base migration. |
| `access_decisions` | No | `src/access/access.ts` | None | Direct access-audit dependency; no production base migration. |
| `decisions` | No | `src/decisions/decisions.ts`, risk modules/routes | None | Direct decision/risk dependency; no production base migration. |
| `decision_evidence` | No | `src/decisions/decisions.ts` | None | Direct decision-evidence dependency; no production base migration. |
| `decision_feedback` | No | `src/decisions/decisions.ts` | None | Direct decision-feedback dependency; no production base migration. |
| `agent_plans` | No | `src/agents/governed.ts` | None | Required by governed-agent flow; no production base migration. |
| `agent_actions` | No | `src/agents/governed.ts` | None | Required by governed-agent flow; no production base migration. |
| `agent_plan_approvals` | No | `src/agents/governed.ts` | Create table + indexes | Incremental migration exists, but its parent plan/action tables have no production base migration. |

## 4. Migration sequence and structural risks

| Migration | Operation | Preconditions / risk |
|---|---|---|
| `20261117_agent_plan_approvals.sql` | Creates `agent_plan_approvals` and indexes | Does not create `agent_plans` or `agent_actions`, which the same governed flow also queries and updates. |
| `20261117_tenant_scoped_links.sql` | Adds `links.tenant` and indexes | Assumes `links` already exists. Fails if the full canonical schema has already created `tenant`. |
| `20261118_rag_document_00_base.sql` | Creates base `documents` table | Uses `IF NOT EXISTS`; compatible with an already-created documents table. |
| `20261118_rag_document_01_tenant.sql` | Adds `documents.tenant` and index | Not safe after the current `schema.sql` or staging baseline, which already includes `tenant`. |
| `20261118_rag_document_02_status.sql` | Adds `documents.index_status` and index | Not safe after the current `schema.sql` or staging baseline, which already includes `index_status`. |
| `20261119_lineage_tenant_isolation.sql` | Adds `lineage_events.tenant` and index | Assumes `lineage_events` exists; fails if the canonical schema has already added `tenant`. |

### Confirmed design hazards

1. **No complete production bootstrap:** several ALTER migrations assume base tables that are not created anywhere in `migrations/`.
2. **Fresh-schema vs upgrade-path collision:** the canonical schema and staging baseline already contain tenant/status columns that incremental migrations try to add. Applying both paths to the same database can fail with duplicate-column errors.
3. **No migration ledger in the inspected production catalog:** the read-only catalog did not show `d1_migrations`; applied migration state cannot be inferred from the repository file list.
4. **Staging baseline is not a production repair script:** it is a separate, broad initial schema and must remain isolated from the production database.
5. **Health probe limitation:** `SELECT 1` confirms D1 query availability, not existence or compatibility of application tables.

## 5. Recommended safe next sequence

1. Freeze this inventory against the base commit above.
2. Inspect every located consumer's exact SQL, route reachability, and whether the call is optional or mandatory.
3. Reconcile migration history from trustworthy deployment artifacts and repository/CI records; do not infer it from table presence alone.
4. Design two explicit paths on disposable local D1 fixtures:
   - empty-database bootstrap;
   - upgrade from each evidenced legacy schema state.
5. Test idempotency, tenant isolation, foreign-key assumptions, indexes, rollback/recovery strategy, and failure behavior.
6. Produce a reviewed production migration proposal only after the target database and current schema state are independently confirmed.

## 6. Explicit non-actions

No production D1 SQL was written. No migration was applied. No Worker version, secret, binding, route, namespace, or traffic percentage was changed. No staging workflow was dispatched. No repository runtime code or schema was modified.
