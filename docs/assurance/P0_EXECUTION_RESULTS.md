# ASTON P0 — Local D1 Proof-Carrying Execution Results

**Status:** implementation added; reproducible execution pending CI validation  
**Scope:** local-only D1 marker write, one-use signed permit, SHA-256 evidence, AUPC signature verification  
**Production impact:** none  
**Payments:** Stripe and USDC explicitly excluded

## 1. Current result status

This document is intentionally not marked PASS until the dedicated local Wrangler/Miniflare test completes on an exact commit and its logs are inspected.

| Acceptance criterion | Current status |
|---|---|
| Test-only D1 adapter implemented | Added in `tests/p0/worker.ts` |
| Permit signature, expiry and action digest validation | Added |
| Atomic one-use permit consumption + marker insert | Added using one D1 `batch()` transaction and unique constraints |
| Read-back and canonical stored-row evidence | Added |
| SHA-256 `result_digest` recomputation | Automated test added |
| AUPC signed with ephemeral Ed25519 test key | Automated test added |
| AUPC signature independently verified in test runner | Automated test added |
| Sequential replay rejected | Automated test added |
| Concurrent replay constrained to one commit | Automated test added |
| Local D1 sandbox cleanup | Automated test teardown added |
| Reproducible CI run and captured hashes/logs | Pending |

## 2. Isolation controls

- The P0 Worker is a separate test entrypoint; it is not imported by `src/index.ts`.
- Its generated Wrangler configuration binds only a local D1 database with a synthetic ID and contains no `remote = true`.
- Ephemeral Ed25519 permit and AUPC keys are generated per test run and written with mode `0600` to a temporary `.dev.vars` file outside the repository.
- D1 state and generated configuration live in a unique temporary directory and are removed by test teardown.
- Only synthetic marker values are written.
- No production bindings, secrets, deploy commands, Stripe, USDC, wallets, or external payment rails are used.

## 3. Atomicity model

The adapter submits permit-consumption and marker insertion in a single D1 `batch()`. Both tables enforce unique permit and operation identifiers. A uniqueness violation aborts the batch, so a replay cannot consume a permit in one statement while leaving a marker from another. The test includes sequential and concurrent replay attempts and checks the final table counts.

Evidence persistence and AUPC issuance occur after the committed marker is read back. If that post-commit stage fails, the adapter returns `UNKNOWN` and does not retry the side effect automatically.

## 4. Evidence model

The result statement binds adapter/version, operation and permit IDs, tenant/actor, trace ID, action digest/type, logical local database, fixed table, row ID, stored-row digest, committed outcome, D1 timestamp and timestamp source. It is canonicalized using ASTON's deterministic JSON canonicalizer and hashed with SHA-256.

AUPC signs a payload binding the same operation, permit, actor, tenant, action, trace, governance references, result digest and evidence reference. The test runner verifies the Ed25519 signature with the ephemeral public key generated outside the Worker.

## 5. Execution record

The following fields will be populated only from the completed CI run:

- Implementation commit SHA: pending
- Workflow run URL / ID: pending
- Node version: pending
- Wrangler version: pending
- Test summary: pending
- Result digest: pending
- AUPC payload digest: pending
- Replay response: pending
- Final D1 counts: pending
- Temporary sandbox cleanup: pending

No execution hashes or logs are fabricated. The run is PASS only after the local D1 worker has completed the actual insert, AUPC verification and replay tests successfully.
