# ASTON Proof — Read-only Technical Gap Audit

**Repository:** `adminastonpay-blip/agente-OS-15.5-hector-zapata`  
**Baseline:** `main`, after PR #93 merge  
**Audit mode:** source inspection only; no code execution, no production requests, no resource/configuration changes  
**Purpose:** assess the existing path toward ASTON Proof of Authority & Execution  
**Status:** preliminary static audit; not a penetration test, runtime verification, or certification

## Executive finding

ASTON already has meaningful building blocks for governed inference and agent workflows: authenticated identity types, ControlGate policy evaluation, SafetyInterlock decisions, one-use in-memory inference permits, a model execution boundary, tenant-scoped persistence patterns, human approval workflows, and append-only audit-chain code.

However, the current source does **not yet demonstrate the full ASTON Proof product contract**. In particular, the inspected inference permit expiry is recorded but not enforced when consumed; the governed-agent plan path records simulated actions rather than invoking an independently verifiable external side effect; and the audit records inspected do not yet constitute a signed, independently verifiable receipt binding authorization, enforcement, execution, and observed outcome.

No changes to runtime behavior are proposed by this audit.

## Findings

### F-01 — Inference permit expiry is stored but not checked at consumption
**Severity:** Medium  
**Evidence:** `src/core/control-gate.ts`; `src/core/model-runner.ts`

ControlGate issues permits with `expiresAt: Date.now() + INFERENCE_PERMIT_TTL_MS` (60 seconds). The `consumeInferencePermit` function checks permit existence, action, payload, and model, then deletes it; the inspected function does not compare `Date.now()` with `expiresAt`.

**Impact:** the documented one-minute lifetime is not currently an enforced property. A permit retained in the same runtime context may remain consumable after its intended expiry, provided it has not already been consumed.

**Required proof:** add a negative test advancing time beyond the TTL and confirm ModelRunner rejects without calling AI. Any eventual fix must preserve one-use semantics and exact action/payload/model binding.

### F-02 — Governed plan execution is currently simulated, not a real protected external effect
**Severity:** High for product-claim readiness; not a finding of unauthorized production execution  
**Evidence:** `src/agents/governed.ts`

The inspected `executePlan` path constructs a result containing `simulated: true`, records an action as `executed`, updates plan status, and emits lineage/audit events. The inspected path does not call an external action adapter for the proposed action.

**Impact:** these records demonstrate a governed simulation/workflow result, not proof that a real external operation occurred. The current evidence must not be marketed as end-to-end proof of external execution or outcome.

**Required proof:** define one narrowly scoped action adapter in an isolated test harness; bind the authorization decision and immutable action digest to the adapter call; record adapter acknowledgement separately from independently observed outcome; test retries, duplicate delivery, timeout/unknown outcome, and partial failure.

### F-03 — Audit-chain events are not yet equivalent to signed AUPC execution receipts
**Severity:** High for ASTON Proof product readiness  
**Evidence:** `src/agents/governed.ts`, `src/do/safety-interlock.ts`, `docs/sovereign-assurance-layer/ARCHITECTURE.md`, `docs/sovereign-assurance-layer/THREAT_MODEL.md`

The inspected governed-agent helper appends event data to SafetyInterlock. SafetyInterlock stores hash-linked audit records and can attempt external anchoring when configured. The source inspected here does not establish that every governed operation produces a signed, versioned receipt that binds: authenticated principal, tenant, authority/delegation, policy version/digest, decision, enforcement result, execution adapter result, independently sourced outcome evidence, key status, and verifier limitations.

**Impact:** hash-linked audit events and an optional external anchor are useful integrity controls, but they do not alone establish the ASTON Proof receipt contract or prove an external event occurred.

**Required proof:** define canonical receipt schema and signer/key lifecycle; include explicit state distinctions (`authorized`, `attempted`, `executed`, `observed`, `verified`); independently verify a receipt in a separate process; reject tampering, unknown/revoked keys, stale timestamps, replay, missing evidence, and tenant substitution.

### F-04 — Enforcement evidence is split across multiple paths; the protected-effect boundary is not yet demonstrated end-to-end
**Severity:** High for product readiness  
**Evidence:** `src/core/control-gate.ts`, `src/core/model-runner.ts`, `src/do/agent-node.ts`, `src/agents/governed.ts`

The inference path uses ControlGate and ModelRunner one-use permits. AgentNode evaluates SafetyInterlock before each planned tool and only invokes its tool runner after an `allowed` response. The governed plan path uses access and risk checks before marking its simulated action. These are distinct enforcement paths with different contracts.

**Impact:** we cannot yet claim a single universal enforcement boundary for all autonomous side effects. The audit has not established that every external tool, connector, or future adapter is impossible to invoke outside the relevant gate.

**Required proof:** inventory all side-effect adapters and call sites; map each to its identity source, policy decision, enforcement check immediately before effect, idempotency/fencing mechanism, and evidence output. Add tests for direct bypass attempts and race conditions.

### F-05 — SafetyInterlock approval transport relies on its caller to supply the operator identity
**Severity:** Review required; boundary-dependent  
**Evidence:** `src/do/safety-interlock.ts`, `src/routes/defense.ts`

The internal `/decide` handler accepts an `operator` string in its request body and records it. The inspected public Worker route `src/routes/defense.ts` derives that value from the authenticated `identity.actor`. This can be safe when the Durable Object endpoint is reachable only through trusted Worker bindings and all callers preserve that invariant, but the Durable Object method itself does not independently authenticate an operator.

**Impact:** assurance depends on the complete caller inventory and the non-public nature of the internal DO route. This audit did not find evidence of a direct public route to that internal endpoint, so this is not classified as a confirmed external exploit.

**Required proof:** enumerate every call site; test that no user-controlled route can supply arbitrary `operator`; document the internal trust boundary or pass a verifiable approval assertion rather than a free-form actor string.

## Existing strengths observed

- ControlGate rejects public/incomplete identities and fails closed when AI or SafetyInterlock bindings are unavailable.
- Safety decisions are required before the inspected model inference paths.
- ModelRunner checks one-use permits against action, exact payload, and model; regression tests cover payload alteration and replay.
- AgentNode checks the SafetyInterlock response contract and fails closed on missing, malformed, unsupported, or timed-out decisions.
- The inspected audit event table uses update/delete prevention triggers and a hash-linked chain.
- The governed plan workflow derives tenant scope from the authenticated identity in the inspected functions and requires a dedicated verified human approver role for approval.

These are source-level observations. They do not establish production configuration, deployed behavior, external anchoring, or independent assurance.

## Evidence and test coverage gap matrix

| Requirement | Source evidence | Current assessment | Next validation |
|---|---|---|---|
| Authenticated principal | ControlGate / route identity | Partial | Trace every entrypoint |
| Tenant binding | identity tenant, tenant-scoped DB/DO IDs | Partial | Cross-tenant negative tests across all adapters |
| Scoped authority / delegation | mission token and policy paths | Partial | General agent authority lease contract |
| Pre-effect enforcement | inference permit; AgentNode SafetyInterlock | Partial | Adapter-by-adapter boundary tests |
| Permit expiry | expiry timestamp issued | Gap: not checked on consume | TTL expiry test |
| Real external execution | governed plan result is simulated | Gap | Isolated adapter prototype |
| Observed outcome provenance | lineage/audit events | Gap for independent observation | Connector observation contract |
| Signed canonical receipt | design documents describe future AUPC | Not established in inspected runtime | Independent verifier prototype |
| Replay/idempotency | one-use in-memory inference permit; durable workflows in other paths | Partial | Side-effect idempotency/fencing tests |
| Independent verification | architecture/threat model design | Not established end-to-end | Separate-process verifier |
| Multi-party verification | target architecture only | Not established | Two isolated trust domains |

## Required acceptance suite for the first ASTON Proof prototype

1. Valid authority permits exactly one action.
2. Missing, public, wrong-tenant, expired, revoked, or insufficient authority is denied.
3. Payload, target, policy version, or action mutation invalidates the authorization.
4. A policy denial or SafetyInterlock outage causes no side effect.
5. The enforcement check is the last controllable step before the adapter side effect.
6. Duplicate/retried requests cannot duplicate a non-idempotent effect.
7. Timeouts produce an explicit `unknown` outcome, not a false success.
8. Adapter acknowledgement is distinct from independent outcome observation.
9. Receipt tampering, replay, wrong tenant, unknown key, and revoked key fail independent verification.
10. A human approval is bound to the exact plan digest, tenant, approver identity, expiry, and one-time decision.
11. Every evidence read is tenant-authorized; no secrets or raw sensitive payloads are embedded in receipts.
12. A verifier with no access to the policy engine can validate the receipt and clearly state its limitations.

## Release and safety gates

- The production Health Check remains a prerequisite for operational implementation. The documented pass condition is HTTP 200 with `ok: true`, `status: "healthy"`, and `dependencies.d1.status: "healthy"`. This is D1-only and does not prove other dependencies healthy.
- Miniflare/local tests must use isolated local persistence and no production bindings or credentials.
- No AUPC, new signing service, new Cloudflare resources, D1/DO migrations, binding changes, secret changes, deployment, or production mutations are authorized by this audit.
- ASTON OS 15.5 remains the baseline. No migration.
- Findings must be resolved in small, separately reviewed changes with regression tests.

## Conclusion

The current repository contains useful foundations for governed inference, policy enforcement, approval workflows, and tamper-evident audit. It does not yet demonstrate ASTON Proof of Authority & Execution as an end-to-end, externally verifiable product.

The next safe engineering step—after the documented Health Check gate—is a local, isolated prototype for one action adapter, followed by independent receipt verification. Do not expand to the Global Trust Exchange or insurance/dispute products until that narrow proof works and a real buyer validates the workflow.


## F-06 — The 503 diagnosis depends on the SAFETY Durable Object backend and runtime evidence
**Severity:** Operational availability; root cause not yet confirmed  
**Status:** Open — diagnostic validation required  
**Evidence required:** deployed Worker logs, deployed binding/migration configuration, Cloudflare account plan/resource state

The current Worker request path calls `checkRequestRateLimit` using `env.SAFETY` before dispatching the engineering Health Check route. If the rate-limit guard reports the binding unavailable, the request returns `503 rate_limit_service_unavailable` before the D1 probe executes. Therefore, a failed Health Check request does not by itself establish whether D1 is healthy or unhealthy.

The current read-only evidence does not establish the storage backend used by the deployed `SAFETY` Durable Object. The diagnosis must explicitly verify whether the relevant Durable Object class/namespace is SQLite-backed or KV-backed, using the actual class declaration, Wrangler migrations/binding configuration, and Cloudflare resource state. Do not infer the backend from the binding name alone.

Cloudflare plan compatibility is a hypothesis to test against the account's actual plan and the documented compatibility of the deployed Durable Object backend. A plan/billing issue is not confirmed merely because a request returns 503. Other possible causes include a missing or mismatched binding, an unavailable namespace, an exception during the DO request, a non-OK response, malformed response data, or a usage limit.

**Required proof:**
1. Capture the exact Worker log entry while invoking the Health Check.
2. Record the exact HTTP status and sanitized response body.
3. Inspect the deployed Worker binding and the corresponding Durable Object class/migration declaration to establish the backend.
4. Check Cloudflare Billing/plan and resource status independently.
5. Re-test after billing is regularized, without changing code or weakening Fail-Closed.
6. If the error persists, use the log exception and actual binding/migration metadata to narrow the cause. Persistence alone does not prove a KV-vs-SQLite incompatibility.

**Safety constraint:** no code, Rate Limiter, binding, namespace, migration, or production configuration changes are authorized by this diagnostic. If a backend incompatibility is demonstrated, any replacement SQLite-backed Durable Object and binding cutover must be separately designed, reviewed, tested, and explicitly approved. Do not perform an in-place or speculative migration.

### Operational capture procedure — read-only

Run from the repository root in a terminal authenticated to the correct Cloudflare account. Start the unfiltered tail first and leave it running. Do **not** add `--status error` for the first capture: a Worker-generated HTTP 503 can complete as a successful invocation (`outcome: ok`) and would be hidden by an error-only filter:

```bash
npx wrangler tail agente-os-15-5-hector-zapata --format pretty
```

In a second terminal, invoke the authenticated Health Check using the procedure in `DEPLOYMENT_GUIDE.md` (do not paste the API key into chat or commit it). Use `curl -i` (or `--include`) so response headers are captured, especially `cf-ray`, which helps correlate the request with Cloudflare logs. Provide the key through a protected local environment variable:

```text
curl --silent --show-error --include --fail-with-body \
  --request GET \
  --header "Authorization: Bearer ${API_KEY}" \
  "https://agente-os-15-5-hector-zapata.adminastonpay.workers.dev/v1/engineering/health"
```

Capture:
- timestamp (with timezone);
- HTTP status;
- `cf-ray` response header value (if present);
- sanitized response headers and JSON/body;
- matching `wrangler tail` exception/message and request metadata;
- whether the request reached the D1 probe (the existing Health Check response identifies its scope as D1-only).

Stop the tail with Ctrl+C after the single controlled test. Before sharing logs, redact Authorization headers, API keys, cookies, tenant/customer identifiers, request bodies, and any personal or commercially sensitive data. Do not enable verbose payload logging or change log levels/configuration solely for this test.

### Diagnostic hypotheses and decision matrix

The backend type and plan compatibility must be established from the actual deployed class/migration and Cloudflare account state. Keep these hypotheses separate until the evidence discriminates between them:

| Hypothesis | Evidence that would support it | Evidence that would weaken or reject it | Next safe action |
|---|---|---|---|
| **H1 — SAFETY uses a KV-backed Durable Object backend that is incompatible with the account's current Free plan** | The deployed `SAFETY` class/migration is confirmed KV-backed; Cloudflare plan is confirmed Free; tail shows a platform/backend compatibility or access error for that namespace. | The class is confirmed SQLite-backed, or the failure is a missing binding, handler exception, malformed response, or explicit quota error. | Keep Fail-Closed; after billing is regularized, repeat the controlled test. If incompatibility is still demonstrated, prepare a separately approved SQLite-backed replacement/cutover proposal. |
| **H2 — SAFETY is SQLite-backed, but a plan/usage limit or account/resource condition is blocking access** | Class/migration is SQLite-backed and tail/Cloudflare account telemetry identifies a specific quota, usage, billing, or resource-state rejection. | No matching limit/resource error; logs point to application-level exception or binding mismatch. | Record the exact limit/resource evidence and compare before/after billing; do not infer from generic HTTP 503. |
| **H3 — Another cause unrelated to backend type or billing** | Tail shows missing/mismatched binding, wrong environment/namespace, DO handler exception, non-OK response, invalid JSON/contract, or another application/runtime error. | A Cloudflare platform error explicitly ties the failure to plan/backend compatibility. | Diagnose the precise binding, handler, or response-contract issue without weakening Fail-Closed; changes require separate review and approval. |

A `cf-ray` value is a correlation aid, not a diagnosis by itself. Match it with the timestamp and Worker tail entry. A Worker-generated `503 rate_limit_service_unavailable` may still appear as a normally completed invocation; therefore, the first tail capture must remain unfiltered.

### Interpretation guide

| Observation | Interpretation | Next safe check |
|---|---|---|
| `503 rate_limit_service_unavailable` | The request was rejected by the pre-route rate-limit guard; D1 probe was not reached. | Match the request to the tail exception; verify `env.SAFETY` binding and DO call result. |
| Tail indicates missing/undefined `SAFETY` binding | Binding/configuration mismatch or missing binding in the deployed environment. | Compare deployed Worker settings with the checked-in Wrangler configuration; do not edit yet. |
| Tail indicates DO namespace/class/storage access failure | DO access or backend/plan compatibility may be involved, but the exact exception and resource metadata are needed. | Verify class, migration declaration, namespace, plan and Cloudflare resource state. |
| Tail indicates request/response parsing or non-OK response | The guard could not validate the DO response. | Inspect the sanitized status/response and corresponding DO handler contract. |
| `401` or `403` | Authentication/authorization rejected the request. | Verify the caller's authorized role locally; do not weaken authentication. |
| Health Check reaches D1 and returns its D1-only `200` | The D1 probe passed for that request. | Validate the Rate Limiter/SAFETY path independently; this does not prove all dependencies healthy. |
| `1027` or an explicit quota message | Possible platform usage/limit enforcement. | Preserve the exact message and verify usage/plan in Cloudflare; do not assume this from a generic 503. |

### Post-billing validation sequence

1. Confirm the account's actual Workers plan in Cloudflare Billing; record the displayed plan/status without sharing billing identifiers.
2. Repeat the same controlled tail + Health Check capture.
3. If the request still fails, inspect the exact `SAFETY` class and migration/backend declaration and compare it with the deployed namespace/binding.
4. Only if evidence demonstrates a backend/plan incompatibility, prepare a separate migration proposal for a new SQLite-backed Durable Object namespace/class and a carefully controlled binding cutover. This is a future plan only—not an instruction to execute a migration.
5. Keep Fail-Closed behavior intact throughout. Do not bypass the guard or treat a D1-only green result as proof that SAFETY is healthy.
