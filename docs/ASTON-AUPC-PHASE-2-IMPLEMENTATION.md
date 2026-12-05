# AUPC Phase 2 — Durable Receipt Store Implementation

**Status:** implementation proposal; pending CI and review. Not deployed.
**Related design:** `docs/ASTON-AUPC-PHASE-2-PERSISTENCE-DESIGN.md` (PR #113).

## Implemented in this branch

- Dedicated SQLite-backed Durable Object class: `AupcReceiptStore`.
- Tenant-partitioned object identity derived from a domain-separated SHA-256 digest of the authenticated tenant ID.
- A second tenant check on every write and receipt lookup.
- Immutable receipt rows protected by SQLite update/delete triggers.
- Unique receipt IDs and unique tenant + operation IDs.
- Idempotent claim: repeated issuance with the same trusted source-record digest returns the original envelope and receipt ID.
- A changed trusted source record for an already receipted tenant + operation returns HTTP 409; it never overwrites the original record.
- The issuer returns success only after the Durable Object confirms the durable insert or returns the previously persisted envelope. Missing binding and storage failures return 503.
- The existing mission-token `ReplayGuard` remains separate and unchanged.

## Test coverage in this branch

The route-level proof tests use an in-memory namespace test double to cover:
- original receipt reuse on duplicate requests;
- changed evidence/source record conflict;
- tenant partitioning for identical operation IDs;
- missing receipt-store binding fail-closed behavior;
- existing identity, approval, evidence, and signature checks.

**Important limitation:** these test doubles do not prove SQLite persistence, Durable Object restart recovery, or true concurrent request behavior. A Wrangler/Miniflare local Durable Object integration suite is still a required acceptance gate before this phase can be marked complete.

## Configuration and activation boundary

The branch adds the new Durable Object class and binding declarations to `wrangler.toml` for both preview and the Worker environment so CI can validate the declared class/binding contract. These are repository configuration changes only. No Cloudflare resource was created, no migration/deployment was run, and no live binding or secret was changed.

The route remains fail-closed in any environment where `AUPC_RECEIPTS` is not actually bound. Production activation requires a separate explicit approval and controlled deployment.

## Remaining acceptance gates

1. Run `npm run check` and `npm run test:proof` in CI.
2. Add and pass a local Wrangler/Miniflare Durable Object integration test for atomic duplicate claims, restart persistence, cross-tenant isolation, immutable rows, and storage failures.
3. Verify the new SQLite Durable Object class lifecycle against the repository's declarative `[exports]` configuration in a disposable local/staging environment.
4. Review the diff and merge only after the above evidence is green.

No D1 schema or migration is introduced. No claim is made about exactly-once execution of the underlying operation; the guarantee is limited to one durable AUPC receipt per tenant + operation key.
