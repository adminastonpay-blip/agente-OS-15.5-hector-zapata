# ASTON Human Sovereign Authority — Source Audit

**Date:** 2026-12-08  
**Status:** Static source review; runtime tests not executed in this review  
**Scope:** Control Gate, SafetyInterlock, human approval paths, governed agent plans  
**Change class:** Documentation only. No runtime code, tests, configuration, secrets, bindings, or deployment changed.

## Executive result

The repository contains meaningful human-approval controls: Cloudflare Access identity and role checks on the defense approval route, short-lived Ed25519 approver assertions, exact approval/action/tenant binding, expiry checks, single-decision state transitions, and persisted plan approvals with digest and expiry checks.

However, the source review found a material gap against the new Human Sovereign Authority policy: **the reviewed approval paths do not consistently prevent the requester/creator from approving their own action.** A human role is not the same as separation of duties. The human sovereign administrator model is also not yet represented as a distinct, explicitly managed authority/root identity in the reviewed paths.

This is a source-level finding, not evidence of exploitation or of a production incident. No production endpoint was called.

## Evidence map

### 1. Control Gate — partially evidenced

Source: `src/core/control-gate.ts`

- Existing inference/recovery capabilities are in-memory WeakMap permits, bound to action/payload/model and a 60-second expiry; consumption deletes the capability.
- `authorizeD1Write` rejects public/incomplete identity, requires the SafetyInterlock binding, computes a canonical action digest, and requires a matching approval record when an approval ID is supplied.
- It fails closed when SafetyInterlock or signing dependencies are unavailable.
- The D1 write permit is a separate signed, action-bound permit path; it must not be conflated with the inference WeakMap capability.

**Not established by this review:** universal enforcement across every consequential side-effect adapter, administrator-only policy mutation, global revocation, or a system-wide emergency suspension mechanism.

### 2. SafetyInterlock — meaningful controls, boundary assumptions remain

Source: `src/do/safety-interlock.ts`

- `/decide` requires a signed approver token; unsigned/free-form operator input is rejected.
- The verifier checks signature, configured issuer/audience, short lifetime, subject syntax, approver role, approval ID, tenant, and exact action digest.
- The pending approval state is checked for pending status and expiry; the conditional update allows only one successful decision.
- Decision events are written to execution/audit records.

**Boundary assumption:** `/evaluate`, `/approval/context`, and related Durable Object handlers accept request data from their caller and rely on the Worker/DO binding boundary. The DO itself does not authenticate a Cloudflare Access session. All call sites and bindings must therefore preserve the trusted-caller invariant.

**Separation-of-duties gap:** the `decide` path verifies that the token subject is an approver, but the reviewed code does not compare that subject against the original requester/actor before accepting approval.

### 3. Defense approval route — role check present, self-approval check not evidenced

Source: `src/routes/defense.ts`

- `POST /v1/defense/approve` requires `identity.method === "access"` and the `approver` role.
- It retrieves the pending approval context from SafetyInterlock and issues a 90-second signed token bound to tenant, approval ID, and action digest.
- It sends the signed assertion to the DO decision handler.

**Gap:** the route does not compare `identity.actor` with the original requester identity returned by the approval context. The DO's `decide` path also does not enforce that distinction. Thus self-approval is not ruled out by the reviewed code.

### 4. Governed agent plans — dedicated human role and durable digest checks, but no requester/approver separation

Source: `src/agents/governed.ts`

- `approvePlan` requires an Access identity with `agent_approver` for positive approval.
- It stores approver actor, tenant, plan digest, expiry, and access decision reference.
- `executePlan` requires an unexpired, unconsumed approval and recomputes the plan digest before atomically consuming the approval.

**Gap:** the reviewed `approvePlan` path does not reject `id.actor === plan.created_by`. A plan creator who also has the dedicated approver role is not explicitly prevented from approving their own plan.

### 5. Existing tests — partial coverage

Relevant files discovered:
- `tests/safety-interlock-direct.test.mts`
- `tests/governed-human-approval.test.mts`
- `tests/agent-plan-tenant-isolation.test.mts`
- `tests/p1/worker.ts`

The direct SafetyInterlock tests cover signed-token acceptance, unsigned/tampered-token rejection, expiry, and replay. The governed approval tests cover Access method and dedicated role checks, plan digest/expiry/one-use source invariants, and tenant isolation.

The inspected tests do **not** demonstrate rejection of self-approval in either the SafetyInterlock defense approval flow or the governed-plan approval flow. Tests were not executed as part of this static review.

## Required remediation proposal — additive and isolated

Before claiming full Human Sovereign Authority enforcement:

1. Add requester/approver separation checks to every approval flow where policy requires independent approval. Compare immutable authenticated actor IDs, not caller-supplied labels.
2. For defense approvals, include the original requester actor in the trusted approval context and reject a matching approver subject before signing/accepting the decision.
3. For governed plans, reject positive approval when the approver actor equals the plan creator, unless a documented policy exception is explicitly authorized by the sovereign administrator.
4. Add negative tests for same-actor approval, same actor under a second credential, wrong tenant, wrong digest, expired approval, replay, and concurrent approval.
5. Inventory every caller of SafetyInterlock's internal endpoints and prove that no untrusted route can invoke them or supply arbitrary identity context.
6. Define the human sovereign administrator as an explicit, securely managed identity/role and document recovery, revocation, and emergency suspension. Do not equate generic `admin` or `approver` roles with the sovereign administrator without an explicit policy.
7. Preserve all current behavior outside the narrow approval boundary. No schema migration is proposed by this audit; if durable data changes are later required, they need a separate compatibility review.

## Non-regression and execution boundary

- No migrations, rewrites, or replacement of working ASTON OS 15.5 components.
- No production configuration, secrets, keys, routes, databases, or deployments changed.
- No production credentials or customer data used.
- No tests run in this static review.
- This document does not claim that a vulnerability was exploited or that all other approval paths are affected.
- Runtime remediation requires a separate reviewed PR, focused negative tests, regression tests, and explicit human approval before production rollout.

## Decision

**Human Sovereign Authority: policy proposed; several supporting controls exist; separation of duties and sovereign-administrator enforcement are not yet fully evidenced.**

The next implementation slice should be the narrow self-approval prevention and its negative tests, after human review of this finding.
