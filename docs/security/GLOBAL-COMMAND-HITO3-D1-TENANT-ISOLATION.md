# Global Command Hito 3 — D1 tenant-isolation verification

## Architecture decision

The inspected ASTON OS repository uses Cloudflare D1 (SQLite) through the `DB` binding and `schema.sql`. It does not use PostgreSQL or native row-level security. PostgreSQL RLS is therefore not the correct integration target for this codebase.

D1 does not provide PostgreSQL-style RLS. A raw, unscoped SQL query can see rows for multiple tenants. Tenant isolation is an application responsibility: derive tenant from verified identity, include tenant predicates in every tenant-owned query, enforce policy through `evaluateAccess` / `secureReadObjects`, and audit decisions.

## Test layers

1. `scripts/test-d1-tenant-isolation-hito3.mjs` — real local D1 integration using the canonical `schema.sql`, Wrangler's local D1 runtime, and two tenant fixtures. It checks tenant-scoped queries across objects, documents, links, lineage, policies and decisions; explicit cross-tenant reads; and colliding external lineage object IDs. It also explicitly demonstrates that unfiltered raw D1 SQL sees both tenants.
2. `tests/access-d1-tenant-isolation.test.mts` — application-layer tests for `evaluateAccess`, `listPolicies`, and `secureReadObjects`. It verifies that authenticated identity supplies the tenant scope, that access defaults to deny, and that denied reads do not issue object queries. These are unit tests with a recording D1 adapter, not a live D1 binding test.

## Run

```bash
node scripts/test-d1-tenant-isolation-hito3.mjs
node --experimental-loader ./tests/ts-loader.mjs --test tests/access-d1-tenant-isolation.test.mts
```

The D1 integration script requires Docker/local Wrangler prerequisites as supported by the installed Wrangler version, plus dependency installation. It creates a temporary Wrangler config and local state directory, and removes them on exit. It does not target remote D1.

## Security boundary and limitations

- No PostgreSQL, RLS, remote D1, staging, or production resource is used.
- This harness does not create an authenticated Worker instance. It tests real D1 SQL behavior and separately tests the application access functions through a recording adapter.
- The raw D1 integration intentionally shows why application code must never issue tenant-owned reads without a tenant predicate.
- The suite does not yet prove end-to-end identity verification, route-level authorization, every tenant-owned table, queue/cache/R2 boundaries, or operator permissions.
- D1 SQL itself will not prevent a trusted Worker from accidentally issuing an unscoped query. Review and test every tenant-owned query path as part of the full assurance gate.
- No production secrets or bindings are read or changed.
