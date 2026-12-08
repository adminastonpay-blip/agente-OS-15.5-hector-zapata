# ASTON P0 — Proof-Carrying Execution Sandbox

**Status:** P0 design and acceptance contract  
**Scope:** isolated, non-production proof of one harmless, reversible action  
**Change class:** documentation only; no runtime code or infrastructure changed

## 1. Objective

Prove one end-to-end governed action in a disposable sandbox. ASTON must demonstrate that authorization is not execution, that the external side-effect boundary independently enforces the permit, and that a signed receipt is issued only from trusted outcome evidence.

This phase does not enable production actions, connect customer systems, or claim sector certification.

## 2. Current source findings

The inspected `src/agents/governed.ts` currently:

- creates tenant-scoped plans and stores proposed actions;
- requires a verified human approver for approval;
- persists approval with a 15-minute expiry and a digest of the plan;
- checks the digest and atomically consumes an unexpired approval before processing;
- re-evaluates risk and access for each proposed action;
- marks the result with `simulated: true`; it does not call an external side-effect adapter.

The inspected `src/routes/proof.ts` derives tenant and actor from authenticated identity, resolves a trusted proof-source record, rejects an executed record without adapter receipt evidence, and distinguishes simulated from executed outcomes before signing.

The inspected `src/core/control-gate.ts` has inference-oriented permits. It is not yet evidence of a general-purpose external-action permit enforced by an adapter. SafetyInterlock provides policy evaluation and approval storage, but this audit did not establish an end-to-end adapter boundary.

These findings are source inspection only. No tests were executed as part of this P0 design pass.

## 3. P0 safety boundary

The first action must be deliberately harmless and reversible, for example writing a unique marker to an ephemeral in-memory sandbox adapter. It must not touch production APIs, customer data, financial assets, cloud infrastructure, physical systems, or public networks.

The sandbox adapter must be the only component allowed to perform the test side effect. It must reject calls unless it receives a valid, unexpired, one-use permit bound to:

- authenticated tenant and actor;
- delegated authority reference and purpose;
- exact action type and target;
- canonical payload digest;
- policy decision digest;
- approval reference and approval digest, when approval is required;
- expiry and unique permit identifier.

The adapter must validate the permit immediately before the side effect, atomically claim the permit to prevent replay/concurrency, and return a receipt containing an adapter-generated operation ID, action digest, outcome, and evidence digest. The adapter must not trust a client-supplied result or a caller-provided `simulated: false` flag.

## 4. Required execution states

| State | Meaning | Receipt treatment |
|---|---|---|
| `DENIED` | Policy, identity, approval, or permit check failed before side effect | No success receipt |
| `EXECUTED` | Adapter confirms the side effect and returns authenticated evidence | Eligible for AUPC receipt |
| `FAILED` | Adapter confirms the side effect did not complete | Failure evidence only |
| `UNKNOWN` | Timeout or connection loss after the side effect may have occurred | Never report success; reconcile by adapter operation ID |
| `SIMULATED` | No external side effect was attempted | Explicitly simulation-only |

A timeout after a possible side effect must never trigger a blind retry. The operation remains `UNKNOWN` until reconciliation determines whether the adapter committed the action.

## 5. End-to-end proof sequence

1. Authenticate a sandbox workload identity and resolve tenant/actor from the trusted authentication boundary.
2. Create a single-action plan for the harmless sandbox marker.
3. Evaluate deterministic policy and SafetyInterlock; require a verified human approval for the P0 run.
4. Bind approval to the canonical action/plan digest and a short expiry.
5. Issue a short-lived, one-use, action-bound permit.
6. Revalidate and atomically consume the permit at the sandbox adapter boundary.
7. Perform the marker write once; return adapter-generated operation ID and authenticated outcome evidence.
8. Resolve the trusted execution record and issue AUPC only from that record.
9. Independently verify the receipt, tenant/actor binding, action digest, policy/approval references, adapter evidence, timestamp and trust material.
10. Preserve a trace/correlation ID across plan, permit, adapter operation, evidence and receipt.

## 6. Mandatory negative tests

- unauthenticated or public identity;
- tenant mismatch and actor mismatch;
- purpose/delegation mismatch;
- action, target, or payload changed after approval;
- invalid policy decision or unavailable policy service;
- missing, expired, revoked, or mismatched human approval;
- expired permit;
- permit replay;
- two concurrent attempts using the same permit;
- permit used against a different adapter/action/target;
- adapter unavailable before side effect;
- timeout before side effect;
- timeout after possible side effect, followed by reconciliation;
- adapter returns a mismatched operation/action digest;
- fabricated or caller-supplied outcome evidence;
- missing receipt evidence;
- trust bundle or trusted timestamp unavailable;
- cross-tenant receipt lookup or verification attempt.

## 7. Acceptance criteria

P0 is accepted only when automated tests and a reproducible sandbox run establish all of the following:

- exactly one intended sandbox side effect occurs for one valid permit;
- all invalid, expired, replayed, mismatched, or concurrently reused permits are rejected at the adapter boundary;
- a denied or unknown action cannot be represented as successful;
- timeout-after-possible-effect is reconciled without blind retry;
- AUPC is issued only from a trusted adapter outcome record;
- independent verification detects altered payload, identity, policy, approval, evidence, or receipt data;
- the same trace/correlation ID links the lifecycle without weakening tenant isolation;
- tests run and results are recorded against an exact commit SHA.

A source file or test file existing is not a pass. A local test pass is not a staging or production deployment claim.

## 8. Explicit non-goals and safeguards

- No production adapter, external customer integration, live payment, blockchain transaction, infrastructure mutation, or physical actuation.
- No migration, rewrite, schema migration, replacement of working ASTON OS 15.5 components, or change to the current Shopify theme.
- No secret values in code, documentation, test fixtures, or PR comments.
- No merge, deploy, or production configuration change in this phase.
- The sandbox adapter must be explicitly test-only and fail closed if invoked outside the isolated test environment.

## 9. Implementation order after design review

1. Inspect existing governed-plan, approval atomicity, proof-source, receipt-store and verifier tests.
2. Add the smallest additive test-only adapter contract and deterministic fake adapter.
3. Add permit enforcement and concurrency/replay tests at the adapter boundary.
4. Add a trusted sandbox outcome record and bind the AUPC proof source to it in tests.
5. Run focused tests, then the repository's applicable typecheck/test suite.
6. Record exact commit, test commands, results and remaining gaps. Keep the work in a draft PR for review.

**P0 exit:** a reproducible, independently verifiable sandbox proof—not a claim of production readiness.
