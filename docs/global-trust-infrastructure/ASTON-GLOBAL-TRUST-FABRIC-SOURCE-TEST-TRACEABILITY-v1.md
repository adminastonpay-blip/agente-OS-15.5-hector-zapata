# ASTON Global Trust Fabric — Source & Test Traceability v1

**Status:** read-only source/test review; documentation only  
**Baseline inspected:** `main` at `1dff330f058fa2926466af936933658569c5c082` (PR #122 merge)  
**Related proposal:** PR #123, AGTF interoperability and conformance contract  
**Scope:** map AGTF-01 through AGTF-18 to existing source, tests, and evidence limits  
**No-change statement:** no runtime code, tests, dependencies, configuration, bindings, secrets, D1/DO resources, migrations, production requests, deployments, or Shopify changes were made.

## 1. Executive finding

ASTON OS 15.5 already contains valuable building blocks: authenticated identity resolution, ControlGate, SafetyInterlock, digest-bound human approval in the governed-plan path, AUPC signing and durable receipt storage, and a read-only AUPC verifier with `VALID`, `INVALID`, and `INDETERMINATE` outcomes.

Those components do **not** yet constitute the AGTF federation contract. The largest gaps are a general cross-organization authority/delegation model, issuer and relying-party trust policy, production key-status resolution, a real protected external action adapter with independently sourced outcome evidence, and a separate offline verifier profile.

This review is a source-and-test traceability assessment, not a penetration test, production verification, independent assessment, or certification.

## 2. Evidence labels

- **Source present:** implementation code exists at the inspected path.
- **Test present:** a named test or CI job covers a related behavior.
- **CI-tested:** the named test/job passed on the inspected baseline commit.
- **Partial:** an adjacent capability exists, but it does not satisfy the full AGTF requirement.
- **Designed:** architecture or contract is documented, not implemented.
- **Gap:** no adequate implementation/test evidence was located in this read-only review.
- **Production-unverified:** no claim is made about the active Worker, production bindings, secrets, or live behavior.

A test that inspects source text is not equivalent to an end-to-end behavioral test. A fake namespace/SQL harness is not equivalent to a production Durable Object. Receipt persistence idempotency is not proof that an external side effect is idempotent.

## 3. Component inventory

| Component | Source and tests | What the evidence supports | Limit |
|---|---|---|---|
| Identity/authentication | `src/auth.ts`, `src/lib/identity.ts`; `tests/auth-tenant.test.mts` and security suite | Access JWT signature/issuer/audience/expiry checks; tenant is derived from verified claims or isolated unassigned identity; public identity fallback | No general issuer-to-relying-organization federation or authoritative tenant lifecycle registry |
| ControlGate | `src/core/control-gate.ts`; `tests/control-gate.test.mts` | Rejects public/incomplete identity, requires SAFETY/AI, policy decision, rate limit, and one-use action/payload/model-bound permit | Inference permit is not a general delegated authority passport for arbitrary external actions |
| Permit expiry | `src/core/control-gate.ts`; test 13 in `tests/control-gate.test.mts` | Current source checks `Date.now() >= expiresAt`; test rejects an expired permit without invoking AI | This supersedes the older F-01 statement in `PROOF-TECHNICAL-GAP-AUDIT.md`, which described expiry as unchecked. The current source/test evidence is stronger; the audit finding should be treated as stale for this specific path |
| SafetyInterlock | `src/do/safety-interlock.ts`; `tests/safety-interlock-direct.test.mts`; Miniflare SAFETY job | Policy allow/deny/pending approval; approval expiry and audit events; Miniflare CI exercises SQLite-backed rate-window persistence | Direct test uses a fake SQL harness; CI's SAFETY job is a separate persistence test. Not proof of every external adapter boundary |
| Approval route | `src/routes/defense.ts`; `tests/defense-approval-attribution.test.mts` | Validates approval request shape and derives operator from authenticated identity, not caller body | Does not by itself establish the full federation approval contract |
| Governed-plan approval | `src/agents/governed.ts`; `tests/governed-human-approval.test.mts` | Source binds approval to a plan digest, expiry, tenant and single-use consumption; test checks key source invariants | Governed execution path still marks the action `simulated: true`; not a real external action adapter |
| AUPC issuance | `src/routes/proof.ts`; `tests/proof-issue.test.mts` | Uses authenticated identity, trusted proof-source record, source digest, Ed25519 signing, and fail-closed checks | Depends on `AUPC_PROOF_SOURCE`, `AUPC_RECEIPTS`, and signing configuration; production activation not verified |
| AUPC receipt storage | `src/do/aupc-receipt-store.ts`; `tests/miniflare/aupc-receipt-worker.ts`; `wrangler.miniflare-aupc.toml`; Cloudflare CI job “Miniflare AUPC receipt SQLite Durable Object test” | Tenant/operation uniqueness, immutable-row triggers, same-operation receipt reuse/conflict semantics; Miniflare job passed on baseline main workflow | Receipt idempotency is not idempotency of the downstream action; live Worker binding and production persistence are unverified |
| AUPC verifier | `src/core/aupc-verifier.ts`; `tests/aupc-verifier.test.mts` | Read-only core with resolver injection; checks receipt/tenant, Ed25519 signature, key validity/revocation semantics and independent timestamp evidence; returns VALID/INVALID/INDETERMINATE | No production trust registry, timestamp/transparency service, or independent offline distribution/operations profile |
| Key authority | `docs/ASTON-AUPC-PHASE-3-KEY-AUTHORITY-DESIGN.md`; `docs/ASTON-AUPC-PHASE-3-VERIFIER-CONTRACT-RECONCILIATION.md` | Lifecycle and temporal semantics are designed, including separation of revocation from compromise | Registry implementation and lifecycle write controls are not present |
| Global trust exchange | `docs/global-trust-infrastructure/STRATEGY.md`; PR #123 contract | Target architecture and proposed conformance contract | No participant registry, bilateral trust negotiation, cross-org protocol endpoint, or live federation |

## 4. AGTF acceptance traceability

| Test | Existing evidence | Assessment | Missing proof before conformance |
|---|---|---|---|
| AGTF-01 Valid issuer, tenant, audience, scope and time | Access identity checks; ControlGate; SafetyInterlock | **Partial** | General signed authority claim, issuer trust, relying-party audience and scope validation |
| AGTF-02 Action outside delegated scope | SafetyInterlock policy and action-specific gates; mission-token scope is narrow | **Partial** | Reusable delegation-scope validator and negative tests at each external adapter |
| AGTF-03 Cross-tenant claim | Auth tenant derivation; AUPC receipt tenant partition; verifier tenant check; verifier tests include cross-tenant non-disclosure | **CI-tested in covered paths** | Cross-organization claim binding and per-adapter tenant isolation |
| AGTF-04 Audience mismatch | Cloudflare Access JWT audience validation in `src/auth.ts` | **Partial** | Explicit issuer/audience organization binding in an AGTF authority claim and receipt |
| AGTF-05 Expired/not-yet-valid authority | JWT `exp`/`nbf`; AUPC key validity window; ControlGate permit expiry test | **Partial** | General delegation `not_before`/`expires_at` enforcement and claim-level tests |
| AGTF-06 Unknown/unavailable issuer key | AUPC verifier unknown-key and resolver-unavailable semantics; tests cover unknown key | **Partial / CI-tested verifier core** | Authoritative key registry, issuer trust policy, lifecycle writes and production resolver |
| AGTF-07 Required approval missing | SafetyInterlock pending approval; proof route checks `human_approval`; governed-plan approval flow | **Partial** | Cross-org approval authority, approver role/separation-of-duties, and end-to-end effect gating |
| AGTF-08 Approval digest mismatch | `src/agents/governed.ts` compares `plan_digest`; `tests/governed-human-approval.test.mts` checks source invariants | **Source present; test evidence limited** | Behavioral integration test proving mismatch prevents a real adapter side effect |
| AGTF-09 Same idempotency key and same digest | AUPC receipt store uses tenant+operation uniqueness; Miniflare AUPC receipt job | **CI-tested for receipt persistence** | Idempotency/fencing at the protected action adapter itself |
| AGTF-10 Same operation key with different digest | AUPC receipt store conflict path; Miniflare AUPC receipt job | **CI-tested for receipt persistence** | Side-effect conflict test at a real isolated adapter boundary |
| AGTF-11 Revoked authority | AUPC verifier tests key revocation/ambiguous timing; Phase 3 key lifecycle design | **Partial** | Revocable delegated-authority registry, issuer status resolution, and federation revocation propagation |
| AGTF-12 Receipt tampering | AUPC verifier modified-payload/signature test | **CI-tested verifier core** | Same test against a separately packaged verifier and exchange receipt |
| AGTF-13 Trusted timestamp unavailable | AUPC verifier requires independent timestamp evidence; tests cover unavailable/incomplete proof | **CI-tested verifier core** | Trusted timestamp/transparency adapter and operational trust configuration |
| AGTF-14 Adapter timeout after possible effect | No external AGTF action adapter located; governed plan path is simulated | **Gap** | Isolated adapter with explicit UNKNOWN state, retry/fencing, and no false rollback claim |
| AGTF-15 Outcome observation unavailable | Proof record supports outcome labels; no independent observation adapter located | **Gap** | Separately sourced observation with provenance, integrity, and UNKNOWN behavior |
| AGTF-16 Independent verifier without decision engine | AUPC verifier core is read-only and resolver-injected; unit tests exercise deterministic results | **Partial** | Standalone offline verifier process, independently configured trust material, packaging and conformance tests |
| AGTF-17 Unauthorized evidence export | Proof issuance requires authenticated tenant identity; verifier checks tenant | **Partial** | Federated evidence-export API, recipient authorization, purpose/retention policy and denial tests |
| AGTF-18 Network partition blocks trust/status validation | ControlGate fails closed when SAFETY is missing; AgentNode validates SAFETY response and has a deadline | **Partial** | Cross-org issuer/key-status partition tests and explicit post-effect UNKNOWN handling |

## 5. CI evidence on the inspected baseline

For main commit `1dff330f058fa2926466af936933658569c5c082` (PR #122 merge), the recorded Cloudflare CI run `47495104875` completed successfully. The relevant successful jobs included:

- Miniflare direct SAFETY SQLite Durable Object test.
- Miniflare AUPC receipt SQLite Durable Object test.
- Miniflare-backed local Worker + SAFETY Durable Object.
- TypeScript check, security regression tests, Control Gate and AUPC adversarial tests, and Wrangler dry runs in the aggregate Cloudflare CI job.

Other post-merge assurance workflows on that commit also completed successfully. These results support the covered local/CI paths only; they do not establish production Health Check, live AUPC bindings, production key trust, or AGTF federation conformance.

PR #123's own CI is a separate run and must finish independently. A Cloudflare preview comment for PR #123 reported a failed preview build and explicitly stated “Not deployed.” This is not evidence that the active production Worker changed or failed. The preview build failure should be investigated from its Cloudflare build log before any preview retry or configuration change.

## 6. Production and operational boundary

The inspected repository configuration and CI tests do not prove that the active production Worker has the AUPC bindings or that the authenticated Health Check / SAFETY operational gate passes.

The Health Check previously returned an authentication-required response without an authenticated privileged request. That response does not prove D1 or SAFETY health. Do not weaken authentication to obtain a green result.

No production requests, deployment, binding/secret edits, D1/DO changes, migrations, or Cloudflare resource changes are part of this traceability review.

## 7. Priority gaps and recommended order

### P0 — Operational release gate
- Obtain the authenticated Health Check result through the existing private procedure.
- Confirm SAFETY behavior independently and preserve sanitized evidence.
- Until confirmed, runtime implementation remains on HOLD.

### P1 — One-action local proof boundary
- Choose one existing action path and define its protected side effect in a mock adapter.
- Inventory the exact call site and prove that the gate is the final controllable step before effect.
- Add timeout-after-possible-effect and idempotency/fencing behavior.
- Keep the harness local/Miniflare and synthetic.

### P1 — Approval and delegation semantics
- Define the general authority claim and issuer/audience/tenant/scope/time/revocation contract.
- Reuse the existing digest-bound approval pattern where appropriate, but do not assume it is already a general federation mechanism.
- Add behavioral tests proving a digest mismatch, expiry, revoked authority, or wrong tenant produces no adapter call.

### P1 — Independent verification
- Reconcile the Phase 3 key lifecycle design with the current verifier record shape.
- Implement no registry until the operational gate is met and the exact temporal semantics are reviewed.
- Package a separate offline verifier profile with explicit trust configuration and limitations.

### P2 — Cross-organization exchange
- Only after local proof and independent verification pass, simulate two separately administered trust domains.
- Add bilateral trust, recipient authorization, privacy minimization, partition behavior, and evidence export tests.
- Validate the workflow with one design partner before expanding verticals.

## 8. Decision

**Current AGTF status: DESIGNED.**  
**Existing ASTON building blocks: IMPLEMENTED and CI-TESTED in the specific paths listed above.**  
**AGTF conformance: NOT ESTABLISHED.**  
**Production verification: NOT ESTABLISHED.**

The next safe engineering target is not a new network service. It is a local, synthetic, single-action proof boundary plus an independently packaged verifier—after the authenticated operational gate is confirmed.

ASTON OS 15.5 remains the sole baseline. No migration, Worker replacement, production modification, or Shopify publication is authorized by this document.
