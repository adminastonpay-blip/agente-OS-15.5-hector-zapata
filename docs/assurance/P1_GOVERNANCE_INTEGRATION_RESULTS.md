# ASTON P1 Governance Integration — Readiness and Execution Results

**Status: BLOCKED — implementation and end-to-end verification not yet complete**  
**Scope:** isolated local P1 validation only. No production deployment, no Stripe/USDC, no Shopify changes, no migration, and no modification of existing operational modules in this readiness pass.

## 1. P0 baseline

PR #193 is merged. Its dedicated local D1 workflow proved the adapter-level properties recorded in `P0_EXECUTION_RESULTS.md`: a local D1 marker write, atomic permit consumption plus marker insertion, deterministic SHA-256 result digest, local Ed25519 AUPC envelope signature verification, sequential replay denial (HTTP 409), and concurrent single-commit behavior.

P0 did **not** exercise production Control Gate or SafetyInterlock. The P0 receipt explicitly identifies `ASTON_OS_P0_LOCAL_TEST` as issuer and marks both production governance components as not exercised. This remains the correct interpretation of P0.

## 2. Source inspection findings

The following existing source files were inspected on the repository default branch:

| Component | Source | Finding |
|---|---|---|
| Control Gate | `src/core/control-gate.ts` | Existing `authorizeChat`, `authorizeInference`, and `authorizeAction` paths issue in-memory WeakMap capabilities for model/recovery operations. There is no generic, D1-action-bound signed permit API that the P0 adapter can validate. |
| SafetyInterlock policy | `src/do/safety-interlock.ts` | The actual Durable Object evaluates `ProposedAction` through `evaluatePolicy`, persists pending approvals, and records audit events. |
| SafetyInterlock decision | `src/do/safety-interlock.ts` | Internal `/decide` accepts `approval_id`, `approved`, and a caller-supplied `operator` string. The DO method itself does not authenticate the human approver or verify an approver role. |
| Approval route | `src/routes/defense.ts` | `/v1/defense/approve` derives `operator` from the already-resolved `identity.actor`, which is preferable to caller JSON, but this route does not enforce a dedicated human-approver role before forwarding the decision. |
| Identity | `src/lib/identity.ts`, `src/types.ts` | `resolveIdentity` delegates to the existing authentication boundary and falls back to public identity. `Identity` carries method, tenant, actor, roles, and clearance. |
| AUPC issuance | `src/routes/proof.ts` | Production issuance requires authenticated identity, trusted `AUPC_PROOF_SOURCE`, `AUPC_RECEIPTS`, and the configured AUPC signing key/key ID. It validates the trusted source record rather than accepting client claims. |
| AUPC verification | `src/routes/proof-verify.ts`, `src/core/aupc-verifier.ts` | Independent verification requires `AUPC_TRUST_REGISTRY` and `AUPC_TIMESTAMP_VERIFIER`. Without them the result must remain INDETERMINATE; local signature verification alone is not the independent verifier. |
| D1 adapter | `tests/p0/worker.ts` | P0 verifies a test-issued Ed25519 permit. Its current issuer and governance fields are intentionally test-only and cannot be represented as production Control Gate authorization. |

## 3. P1 blockers

### P1-B1 — Action-bound Control Gate permit

Add an additive, narrowly scoped Control Gate API for the P1 test action. It must:
- accept only an authenticated `Identity` created by the existing authentication boundary;
- bind tenant, actor, workload/delegation, purpose, policy digest, approval reference/digest, adapter, target, action type, canonical payload digest, issuance time, expiry, and unique permit ID;
- fail closed for public identity, missing bindings/keys, malformed payload, policy denial, or unavailable SafetyInterlock;
- produce a permit format that the D1 adapter can independently validate and consume once;
- preserve existing model/recovery permit APIs and behavior.

The existing WeakMap inference permit is not interchangeable with a cross-boundary D1 adapter permit.

### P1-B2 — Authenticated human approval

The approval route must require a verified human identity with the dedicated `agent_approver` role (or another explicitly approved least-privilege role), and must derive the approver exclusively from that identity. The approval must be bound to the exact pending action digest, tenant, requester, and expiry.

The current direct `/decide` interface accepts a free-form operator string. A raw string is not proof of human authentication. Preserve the existing internal route only if all callers are proven to be behind an authenticated, role-checked Worker boundary; otherwise add a separately scoped verified decision contract and deny untrusted callers.

Required negative cases: public identity, API-key identity without approver role, wrong tenant, self-approval where policy prohibits it, changed action digest, expired approval, replayed decision, and concurrent decision attempts.

### P1-B3 — AUPC from trusted execution evidence

The adapter must persist a trusted operation/evidence record. The AUPC proof source must resolve that record using authenticated tenant and actor context and validate the adapter-generated result digest. The signed receipt must say:
- `control_gate: allowed`;
- `safety_interlock: allowed`;
- `human_approval: verified` when approval was required;
- `execution_state: executed` only after a committed D1 result has been read back and verified.

Do not sign a receipt from client-supplied governance claims. If production signing/trust/timestamp dependencies are unavailable, report INDETERMINATE and do not claim P1 green.

### P1-B4 — Real local integration test

The P1 test must run the actual ControlGate class, actual SafetyInterlock Durable Object implementation, actual local D1 adapter, actual AUPC proof-source/receipt path, and independent verifier contract. Use a real local Miniflare/workerd-backed SQLite DO and D1 environment; do not use a fake SQL implementation as the sole evidence for this integrated path.

Record commit SHA, tool versions, workflow/job URLs, test counts, result digest, AUPC payload digest, replay/concurrency results, and cleanup confirmation.

## 4. Required end-to-end sequence

1. Worker authentication resolves a non-public identity.
2. Control Gate evaluates the exact action and policy context.
3. SafetyInterlock records the policy decision and, where required, a pending approval.
4. A role-verified human approver approves the exact pending action through the authenticated Worker boundary.
5. Control Gate issues a short-lived, action-bound permit carrying the verified approval reference/digest.
6. D1 adapter validates the permit immediately before the side effect and atomically consumes it with the synthetic marker insert.
7. Adapter reads back the committed row and stores authoritative evidence.
8. AUPC proof source resolves the authoritative record; production AUPC issuer signs and stores the receipt.
9. Independent verifier resolves trust and timestamp evidence and returns VALID, INVALID, or INDETERMINATE.

## 5. Acceptance criteria

P1 may be marked GREEN only when all of the following are evidenced:
- one complete approved execution produces exactly one synthetic D1 marker and one permit consumption;
- a second use of the same permit is rejected (HTTP 409) without a second marker;
- wrong tenant/actor, missing role, altered payload, expired permit/approval, revoked authority, invalid signature, and approval replay are denied without side effects;
- concurrent replay produces at most one committed marker;
- no receipt can claim EXECUTED or verified human approval when source evidence is absent or inconsistent;
- AUPC payload binds tenant, actor, action digest, approval, operation, trace, adapter result digest, and evidence reference;
- independent verifier returns VALID only when configured trust and trusted timestamp evidence are available; otherwise INDETERMINATE;
- local-only configuration and cleanup are verified; no remote D1 or production resource is used.

## 6. Execution result

- P0 baseline: PASS (see `P0_EXECUTION_RESULTS.md`).
- P1 source inspection: COMPLETE.
- P1 runtime integration: NOT STARTED — blocked by P1-B1 through P1-B3.
- P1 end-to-end tests: NOT RUN.
- Production deployment: NOT PERFORMED.
- Stripe/USDC: OUT OF SCOPE and untouched.

**Decision:** Do not mark P1 green, do not connect payment rails, and do not describe ASTON as officially consolidated on the basis of P0. Resolve the blockers with additive changes and then run the integrated local test suite.
