# ASTON AUPC Phase 2 — Durable Receipt Persistence Design

**Status:** design proposal for review; no runtime implementation or infrastructure change.
**Baseline:** `main` at `ba908376c7ddef8edc86e262b5729ca3a1581928`.
**Scope:** durable AUPC receipt storage and issuance idempotency within ASTON OS 15.5.

## 1. Verified baseline

- `POST /v1/proof/issue` resolves a trusted operation record, validates tenant/actor and governance evidence, signs an Ed25519 envelope, and returns it.
- The current handler generates a fresh `receipt_id` and `attestation_id` on every successful request. It does not persist the envelope.
- The independent verifier already accepts an injected, read-only receipt resolver, but no durable receipt resolver is implemented.
- `ReplayGuard` is a SQLite-backed Durable Object whose primary key protects one-time mission-token JTIs. Its schema and API are mission-token-specific; it is not an AUPC receipt store and must not be repurposed.
- `wrangler.toml` currently declares SQLite-backed Durable Object classes. D1 has unresolved schema/migration drift recorded by the D1 audit work. No D1 migration is justified by this phase's evidence.

## 2. Proposed storage boundary

Introduce a dedicated, tenant-partitioned AUPC receipt-store Durable Object behind a narrow service interface. Keep signing, authorization, proof-source resolution, and verification orchestration outside the storage class.

The storage adapter must expose only operations equivalent to:

- `putIfAbsent(tenantId, operationId, receiptId, envelope)`
- `getByReceiptId(tenantId, receiptId)`
- `getByOperationId(tenantId, operationId)`

The concrete interface and error types must be finalized with implementation tests before wiring it into the HTTP route.

### Partitioning and privacy

- Derive the Durable Object name from a domain-separated SHA-256 digest of the authenticated tenant identifier; never use a client-supplied tenant value.
- Every stored row includes the tenant identifier and every read verifies it before returning an envelope.
- A lookup for a receipt belonging to another tenant must be non-disclosing (not found / indeterminate at the API boundary).
- Do not put actor IDs, operation payloads, evidence references, or credentials in object names or logs.

### Durable record and uniqueness

Within each tenant partition, persist an immutable record containing:
- `receipt_id`;
- `operation_id`;
- canonical signed envelope;
- envelope SHA-256 digest;
- creation timestamp.

Enforce uniqueness for both `receipt_id` and `operation_id` in the same SQLite-backed object. The operation uniqueness constraint is the idempotency boundary: repeated issuance for the same tenant + operation returns the exact previously stored envelope, including its original receipt ID and signature. It must not create a new signed envelope.

### Atomic issuance algorithm

1. Resolve and validate the trusted proof-source record using the authenticated tenant and actor, as today.
2. Query the tenant partition by operation ID. If present, return the exact stored envelope; do not sign again.
3. If absent, construct and sign a candidate envelope.
4. Atomically insert the candidate only if the operation ID and receipt ID are both unused.
5. If a concurrent request wins the insert, load and return the winner's stored envelope.
6. If the operation ID already exists with a different trusted evidence digest or incompatible immutable operation identity, fail with a conflict; never overwrite or silently replace the receipt.
7. If persistence is unavailable or the atomic outcome cannot be established, fail closed (503). Never return a newly signed receipt as successful unless durable storage confirms it.

The Durable Object is the serialization/atomicity boundary. The implementation must use a documented SQLite transaction/uniqueness strategy and prove race behavior in tests; a process-local mutex or in-memory cache is insufficient.

## 3. Why not reuse existing storage blindly

- **ReplayGuard:** protects mission-token one-time JTIs; reusing it would couple unrelated security domains and create schema/API ambiguity.
- **D1:** current repository evidence records unresolved base-table and duplicate-column migration hazards. No AUPC migration should be authored or applied until the D1 compatibility gate is separately closed with authoritative schema evidence.
- **R2:** useful for immutable archives and external evidence artifacts, but not the primary atomic uniqueness/lookup index for issuance idempotency.
- **Existing general-purpose DOs:** do not assume they are suitable. AUPC receipts require a dedicated tenant-scoped contract, immutable operation uniqueness, and verifier-compatible retrieval.

This proposal does not assert that a new Durable Object class is already deployed or bound. Adding its class export/binding is a later reviewed code/configuration step and must be isolated from production activation.

## 4. Required implementation tests

The implementation PR must include tests proving:

1. first issuance persists and returns the exact envelope;
2. same tenant + same operation returns byte-for-byte/canonically identical stored envelope and receipt ID;
3. concurrent duplicate requests produce one durable receipt;
4. same operation ID in different tenants is isolated;
5. cross-tenant receipt lookup never discloses the envelope;
6. receipt ID collision is rejected without overwrite;
7. same operation with changed trusted evidence is a conflict, not an overwrite;
8. storage failure returns fail-closed and does not return an unpersisted receipt;
9. process/object restart retains receipt and idempotency index;
10. verifier resolver reads the persisted record without mutation.

Tests must run against the actual local Durable Object SQLite runtime (Wrangler/Miniflare), not only an in-memory fake or generic SQLite approximation. Any test fake may supplement, but cannot replace, that integration test.

## 5. Rollout gates and non-goals

This design PR:
- does not add SQL or D1 migrations;
- does not change `wrangler.toml`, bindings, secrets, routes, or production resources;
- does not deploy or enable `/v1/proof/issue`;
- does not configure signing keys or the trusted proof source;
- does not claim exactly-once execution of the underlying operation. It provides idempotent receipt issuance for a tenant/operation key only.

Before production use, a separate implementation PR must pass typecheck, unit/adversarial tests, local Durable Object integration tests, and CI. A later production activation requires explicit approval for binding/secret configuration and controlled deployment.

## 6. Acceptance decision requested

Review and approve the dedicated tenant-partitioned Durable Object approach, the one-receipt-per-tenant-operation idempotency rule, and the fail-closed behavior before implementation begins.
