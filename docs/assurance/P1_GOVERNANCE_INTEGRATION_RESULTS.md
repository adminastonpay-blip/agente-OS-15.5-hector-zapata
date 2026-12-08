# ASTON P1 Governance Integration — Implementation and Verification Results

**Status: PARTIAL IMPLEMENTATION — NOT P1 GREEN**  
**Branch:** `p1/ed25519-governance-controls`  
**PR:** #195 (draft, open, unmerged)  
**Scope:** additive code and isolated tests only. No deployment, production D1 access, migration, Stripe/USDC, Shopify, or payment integration.

## 1. P0 baseline

PR #193 is merged. The P0 local D1 workflow proved adapter-level D1 insertion, atomic permit consumption plus marker insertion, deterministic SHA-256 result digest, local test AUPC signature verification, sequential replay rejection (HTTP 409), and concurrent single-commit behavior.

P0 used `ASTON_OS_P0_LOCAL_TEST` and explicitly declared that production Control Gate and SafetyInterlock were not exercised. That baseline is not misrepresented as P1.

## 2. Implemented in this P1 branch

### 2.1 SafetyInterlock approver authentication

- `POST /decide` no longer accepts the legacy free-form `operator` string.
- It requires `operator_token`, a compact EdDSA JWT.
- The Durable Object verifies the Ed25519 signature using the configured public key, exact issuer and audience, `approver` role, subject, tenant, approval ID, action digest, issue time and expiry.
- The token lifetime is limited to 90 seconds.
- Invalid, unsigned, expired, wrong-tenant, wrong-approval, wrong-action or invalid-signature tokens fail closed.
- The approval row is updated only while still pending and unexpired; the Durable Object checks the update count to reject replay/races.
- The authenticated Worker route requires `identity.method === "access"` and the explicit `approver` role. It obtains the pending action context from the SafetyInterlock and signs a token from the authenticated identity, never from caller-supplied operator claims.

### 2.2 ControlGate D1 write authorization

- Added `ControlGate.authorizeD1Write` as an additive method; existing inference and recovery permit behavior is untouched.
- Added a dedicated `d1_write` policy branch that always requires human approval.
- The ControlGate asks the tenant-partitioned SafetyInterlock to create a pending approval for the exact canonical action digest.
- After the human decision, it resolves the approved record from SafetyInterlock and checks tenant and action digest before issuing a short-lived Ed25519 permit.
- The permit binds tenant ID, actor ID, action type, target, canonical payload digest, policy digest, approval ID and approval digest, issuance/expiry and unique permit ID.
- Added adapter-side `verifyD1WritePermit` for signature, key ID, expiry, tenant, actor, target and exact payload binding. A permit without a verified human approval reference/digest is rejected.

### 2.3 Tests and CI added

- `tests/safety-approver-token.test.mts`: signature, role, tenant/action binding and fail-closed trust configuration.
- `tests/d1-write-permit.test.mts`: signature and action/tenant/actor/payload binding.
- `tests/control-gate-d1-write.test.mts`: pending approval → verified approval evidence → signed permit; missing approval evidence rejected.
- `tests/safety-interlock-direct.test.mts`: actual SafetyInterlock class exercised with a test SQL harness, valid signed approval, expiry, unsigned/tampered token rejection.
- `tests/defense-approval-attribution.test.mts`: Worker boundary role enforcement and signed token forwarding.
- `npm run test:p1-governance` and `.github/workflows/p1-governance.yml` added.

**Important:** the direct SafetyInterlock test uses a test SQL harness; it is not a substitute for a real Miniflare/workerd Durable Object test. The ControlGate test uses a stubbed SafetyInterlock fetcher; it proves contract behavior, not a full production Durable Object integration.

## 3. Required configuration — not provisioned

The following must be configured out-of-band before a real P1 local integration test can use production component paths:

| Setting | Type | Purpose |
|---|---|---|
| `SAFETY_APPROVER_TOKEN_SIGNING_KEY_PKCS8_B64URL` | Worker secret | Worker signs short-lived approver JWTs after Access identity/role verification |
| `SAFETY_APPROVER_TOKEN_PUBLIC_KEY_B64URL` | Worker variable | SafetyInterlock verifies approver JWT signatures |
| `SAFETY_APPROVER_TOKEN_ISSUER` | Worker variable | Exact expected issuer |
| `CONTROL_GATE_D1_SIGNING_KEY_PKCS8_B64URL` | Worker secret | ControlGate signs D1 write permits |
| `CONTROL_GATE_D1_PUBLIC_KEY_B64URL` | Worker variable | D1 adapter verifies permit signature |
| `CONTROL_GATE_D1_KEY_ID` | Worker variable | Permit signing key identifier |

Private keys were not generated, stored, or changed in GitHub or Cloudflare. Public/private key pairing and rotation procedures still require operational setup.

## 4. Remaining P1 blockers

### P1-B1 — Connect the P0 D1 adapter to ControlGate permit verification

The existing `tests/p0/worker.ts` still uses its P0-only test permit issuer. It has not yet been changed to accept only `D1WritePermit` from the real ControlGate path, atomically consume that permit with the D1 marker, and persist the full governance/evidence context. The new verifier exists but is not yet wired into that adapter.

### P1-B2 — Real Durable Object + D1 integration test

The P1 workflow has been added, but the complete local test must still instantiate the actual `SafetyInterlock` SQLite Durable Object with Miniflare/workerd and a local D1 database, then exercise:
1. authenticated operator identity;
2. ControlGate `d1_write` policy decision;
3. SafetyInterlock pending approval;
4. Worker Access approver token signing;
5. SafetyInterlock cryptographic signature verification and approval persistence;
6. ControlGate verification of approved action and permit signing;
7. D1 adapter verification and atomic one-use consumption;
8. marker read-back and result digest;
9. trusted proof-source record, AUPC issuance and independent verification.

### P1-B3 — AUPC evidence path

The existing production AUPC route requires the configured trusted proof source, receipt store, signing key, trust registry and timestamp verifier. The new D1 permit and approval evidence are not yet wired into a trusted adapter evidence record consumed by that proof source. AUPC issuance and independent verification for the integrated P1 path have not been run.

## 5. Acceptance gate

P1 can be marked GREEN only after the complete local test demonstrates:
- exactly one committed synthetic marker and one permit consumption;
- sequential and concurrent replay rejection without duplicate side effects;
- unsigned/tampered/expired approver token rejection at the actual Durable Object;
- wrong tenant, actor, role, approval, action digest and payload rejection;
- expired/replayed permit rejection;
- AUPC binds the verified human approval, ControlGate permit, operation, trace, adapter result digest and trusted evidence;
- independent verifier returns VALID only with configured trust and trusted timestamp; otherwise INDETERMINATE;
- local-only database configuration and cleanup are proven.

## 6. Execution record

| Item | Result |
|---|---|
| PR #194 diagnostic | MERGED |
| P0 adapter baseline | PASS (see `P0_EXECUTION_RESULTS.md`) |
| Ed25519 approver token implementation | ADDED; CI execution pending |
| SafetyInterlock direct contract tests | ADDED; CI execution pending |
| ControlGate D1 permit implementation | ADDED; CI execution pending |
| D1 adapter wired to ControlGate permit | NOT DONE |
| Real DO + local D1 end-to-end test | NOT RUN |
| P1 AUPC issue + independent verification | NOT RUN |
| P1 status | **NOT GREEN** |
| Production deployment / Stripe / USDC | NOT PERFORMED |

**Decision:** Keep PR #195 in draft until focused CI passes, then complete the local Durable Object + D1 adapter + AUPC integration and record real hashes/logs. No payment rails may be connected before that complete P1 proof is green.
