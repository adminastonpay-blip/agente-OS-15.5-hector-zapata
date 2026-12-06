# ASTON OS 15.5 — Assurance Evidence Pipeline & Independent Proof Verifier

**Status:** design contract only; no runtime implementation.
**Baseline:** existing `main`; additive documentation, no migration.
**Scope:** connect AUPC receipts, operation traces, bounded telemetry, health observations, and independently verifiable evidence; define a future `POST /v1/proof/verify` contract.
**Safety:** no production bindings, secrets, key material, D1/DO schema changes, migrations, Worker configuration, deployment, or external service calls.

## 1. Executive summary

ASTON already contains separate building blocks:

- AUPC proof issuance in `src/routes/proof.ts`, backed by a trusted proof-source binding and a receipt-store binding.
- Ed25519 attestation signing and canonicalization in `src/core/attestation.ts`.
- A read-only verification engine in `src/core/aupc-verifier.ts`, with `VALID`, `INVALID`, and `INDETERMINATE` outcomes.
- Request/operation trace context and operation telemetry in `src/observability/`.
- A private D1 health probe in `src/routes/engineering-health.ts`.
- Existing engineering audit-chain and external-anchor verification surfaces.

These components are not yet one end-to-end evidence chain. In particular, the current proof-source record and signed AUPC payload do not bind the operation `trace_id`; the health probe returns an ephemeral SHA-256 fingerprint that is explicitly not persisted, signed, or externally anchored; and the existing AUPC verifier depends on injected receipt, key-registry, and trusted-timestamp resolvers. The repository documentation also records that a production trust registry and production source/binding configuration are not established.

This design connects those pieces without representing telemetry as proof of execution or a server-side verification response as independent trust.

## 2. Evidence graph and identifiers

The canonical relationship is:

```text
authenticated tenant + actor
          |
          v
trusted proof-source record
  tenant_id, actor_id, operation_id
  trace_id, policy/action/evidence digests
          |
          +--------------------+
          |                    |
          v                    v
operation trace           health/telemetry observations
trace_id                  trace_id + operation_id
parent_span_id            bounded operation + outcome
span_id                   latency + observed_at
          |                    |
          +----------+---------+
                     |
                     v
             AUPC signed receipt
             receipt_id
             operation_id
             trace_id (additive schema version)
             evidence references + digests
             policy/authority/approval state
             execution state + outcome
                     |
                     v
             independent evidence package
             receipt + public trust bundle
             timestamp/transparency proof
             referenced evidence/checkpoints
                     |
          +----------+-----------+
          |                      |
          v                      v
  ASTON convenience API    regulator-controlled verifier
  POST /v1/proof/verify    offline SDK / independent process
```

Identifier semantics:

| Field | Meaning | Authority |
|---|---|---|
| `receipt_id` | Immutable AUPC receipt identifier | Receipt issuer/store |
| `operation_id` | Stable governed-operation identifier | Trusted proof source |
| `trace_id` | Distributed trace correlation identifier | Request tracing layer |
| `request_operation_id` | Request span identifier | Request tracing layer |
| `span_id` | Individual operation span | Operation tracing layer |
| `evidence_digest` | Digest of canonical evidence content | Trusted evidence producer |
| `policy_digest` | Digest of the policy version used | Trusted policy source |

The `operation_id` is the durable business/governance join key. The `trace_id` is a diagnostic correlation key and may be sampled, expired, or unavailable in a long-lived evidence archive. Never use a trace identifier as authorization, tenant identity, or a substitute for a durable operation identifier.

## 3. Assurance Evidence Pipeline

### 3.1 Capture at the operation boundary

At the point where a governed operation is authorized and executed/observed, the trusted proof source must record:

- authenticated tenant and actor references;
- stable `operation_id` and, when available, `trace_id`;
- request/parent span and child operation span references;
- action, target, and policy digests;
- Control Gate and SafetyInterlock decisions;
- whether approval was required and the independently attributable approval result;
- execution state (`simulated` or `executed`) and outcome (`simulated`, `succeeded`, `failed`, or `unknown`);
- adapter receipt digest when an external adapter reports a result;
- evidence references and content digests.

Client-supplied tenant, actor, policy, execution, or outcome claims must never override the trusted source record. A missing source record, mismatched tenant/actor/operation, missing required approval, or incomplete execution evidence fails closed.

### 3.2 Trace and telemetry correlation

The operation-span event should carry only bounded, privacy-safe fields:

- schema/event version;
- `trace_id`, `parent_span_id`, `span_id` / `operation_id`;
- closed-vocabulary operation name and outcome;
- start/end or duration;
- deployment profile from a bounded allow-list.

Do not emit tenant IDs, actor IDs, prompts, request bodies, credentials, raw exception messages, or arbitrary caller-controlled labels. A telemetry sink failure must not change the governed operation's authorization result; it must be observable as a redacted telemetry-delivery failure and must never turn an unavailable trust dependency into success.

Metrics are operational signals, not authoritative execution evidence. They can support anomaly detection, SLO evaluation, and incident triage, but a metric count or latency point does not prove that a particular external action happened. Per-operation claims must refer to a trusted evidence record with a digest and provenance.

### 3.3 Health observations

A health observation is a time-bounded statement about a named dependency and scope. It should include:

- dependency and probe version;
- status (`healthy`, `unhealthy`, or `unknown`);
- observation timestamp and measured latency;
- `trace_id`, request span, and operation span references;
- canonical evidence digest;
- source identity and collection method.

The current D1 health probe is read-only and D1-only. Its response explicitly describes the fingerprint as ephemeral and not persisted, signed, or externally anchored. Therefore it may be correlated diagnostically today, but it must not be represented as a durable signed health attestation or regulator-grade historical proof. A future durable health-evidence producer requires a separately reviewed trust and retention design.

### 3.4 Receipt binding and versioning

The current AUPC issuance path signs a payload containing tenant, principal, operation, governance, execution, and evidence fields. The current inspected payload does not include `trace_id`.

Do not silently mutate the meaning of the existing `1.0.0` schema. Define an additive receipt schema revision (proposed `1.1.0`) that adds a correlation object:

```json
{
  "correlation": {
    "trace_id": "32-lowercase-hex-characters",
    "request_span_id": "16-lowercase-hex-characters",
    "operation_span_id": "16-lowercase-hex-characters"
  }
}
```

The correlation object is optional only when the operation genuinely has no trace context; omission must be explicit and must not be backfilled from untrusted client input. The trusted proof source supplies it. The canonical signed envelope binds the correlation object, so later substitution is detected by signature verification.

The receipt must distinguish authorization, attempt, execution, observation, and verification. A signed statement that ASTON authorized an action is not a claim that an external system completed it. For `execution.state=executed`, retain the adapter receipt digest and evidence references required by the existing issuance contract. Simulated operations remain visibly simulated.

### 3.5 Evidence package

A portable evidence package should contain:

1. the complete signed AUPC envelope;
2. the applicable public-key trust bundle or an independently resolvable trust-bundle identifier/version;
3. independently validated timestamp/transparency proof binding the digest of the complete canonical envelope, including its signature;
4. referenced evidence objects or independently retrievable references and their expected digests;
5. audit checkpoint/anchor material where the claim depends on audit history;
6. verifier version, policy profile, and verification limitations.

Never include signing private keys, secret bindings, unrelated tenant data, raw prompts, credentials, or unrestricted audit payloads. Tenant-specific evidence access must be scoped and authorized; a verifier must not use a caller-supplied tenant override to cross a tenant boundary.

## 4. Independent verifier contract — `POST /v1/proof/verify`

### 4.1 Trust model

The verifier must be reproducible outside ASTON's production Worker. A regulator must be able to run an independently obtained verifier implementation and validate the evidence package using trust roots, key status, timestamp/transparency sources, and policy rules obtained independently of the receipt issuer.

The ASTON-hosted endpoint is a convenience interface only. Its response is not, by itself, independent verification. It must disclose the verifier version, trust-bundle version/source, timestamp source, checked evidence, and limitations. The regulator's offline verifier remains authoritative for independent review.

The endpoint must not accept a caller-provided public key as a new trust anchor. A caller may supply an evidence package, but trust roots must come from the verifier's preconfigured trust policy or an independently authenticated registry. If those sources are unavailable or ambiguous, return `INDETERMINATE`, never `VALID`.

### 4.2 Proposed request

Method: `POST`

Path: `/v1/proof/verify`

Content type: `application/json`

Proposed request envelope:

```json
{
  "schema_version": "1.0.0",
  "evidence_package": {
    "receipt": { "schema_version": "1.1.0" },
    "timestamp_proof": {},
    "trust_bundle_ref": "registry-id:version",
    "evidence": []
  },
  "verification_profile": "aston-regulator-baseline-v1"
}
```

This is a contract sketch, not the current runtime request schema. Exact receipt envelope fields and maximum package sizes must be validated against the canonical attestation implementation before coding.

The endpoint must be read-only: no receipt issuance, key lifecycle changes, storage writes, migrations, external action, or execution side effects.

### 4.3 Proposed response

```json
{
  "ok": true,
  "verification": "VALID",
  "receipt_id": "receipt-id",
  "verifier": {
    "name": "ASTON AUPC verifier",
    "version": "1",
    "profile": "aston-regulator-baseline-v1"
  },
  "checks": {
    "schema": "valid",
    "canonicalization": "valid",
    "signature": "valid",
    "key_status": "valid_at_trusted_time",
    "trusted_timestamp": "valid",
    "tenant_binding": "valid",
    "evidence_digests": "valid",
    "audit_anchor": "not_checked"
  },
  "limitations": [
    "A valid signature proves signing-key possession and envelope integrity, not external-world truth."
  ]
}
```

The actual response must use only checks that were performed. Omitted or unsupported checks must be labelled `not_checked` or `indeterminate`, never silently treated as valid.

### 4.4 Verification outcomes

- `VALID`: canonical schema and envelope, signature, key authorization at independently trusted time, complete-envelope timestamp binding, required tenant/operation bindings, and every evidence item required by the selected profile are verified.
- `INVALID`: cryptographic or structural evidence is demonstrably invalid, or a trusted policy proves the key was unauthorized at the relevant time.
- `INDETERMINATE`: a required trust dependency, registry history, timestamp proof, evidence object, checkpoint, or policy input is missing, unavailable, stale, conflicting, or ambiguous.

HTTP status is transport-level only; clients must use the explicit `verification` field. Suggested mapping: malformed request `400`; unsupported method `405`; rate limit `429`; unavailable verifier dependency `503`; completed verification decision `200` with one of the three outcomes. Never map infrastructure failure to `VALID`.

### 4.5 Required checks

1. Strict schema/version and size validation; reject unknown critical fields.
2. Canonicalize the complete envelope deterministically.
3. Recompute the envelope digest including signature bytes.
4. Verify Ed25519 signature against a key obtained from the configured trusted registry, not from caller input.
5. Validate key lifecycle and historical status at independently trusted signing time.
6. Validate independent timestamp/transparency proof binds the complete canonical envelope digest.
7. Validate receipt ID, operation ID, tenant binding, issuer, and policy profile.
8. Validate evidence references and content digests; report inaccessible evidence as indeterminate.
9. Validate audit checkpoint/anchor only when the profile requires it; distinguish local hash-chain verification from an independently retained external anchor.
10. Return a machine-readable decision, verifier/trust versions, checked components, and limitations.

The existing verifier's resolver interface is a useful pure core. The route adapter must inject read-only receipt, public-key registry, and timestamp resolvers. The current repository does not establish a production trust registry or production timestamp binding; those dependencies must remain unavailable/fail-closed until separately reviewed and configured.

## 5. Security, privacy, and operational requirements

- Default deny: missing identity, trust roots, registry history, timestamp proof, or required evidence cannot produce `VALID`.
- Tenant isolation: resolve receipt and evidence using the verified tenant context or a portable package whose signed tenant binding is validated; never trust a query/body tenant override.
- Least privilege: public verification reads only the submitted or specifically authorized receipt/evidence; no access to internal dashboards or unrelated tenant records.
- Human approval: all key registration, activation, retirement, revocation, compromise, and trust-policy changes remain privileged, audited, and approval-gated. Verification itself is read-only.
- Key hygiene: public key material only in verifier output; private keys remain isolated and never enter logs, packages, or responses.
- Replay: validate receipt/operation uniqueness, nonce and time-window rules where defined by the signed schema and profile.
- Privacy: bounded response; no actor/tenant details beyond what the signed receipt and caller authorization permit; redact dependency errors.
- Availability: dependency failure returns `INDETERMINATE`/503 and does not weaken policy.
- Auditability: record verifier version, profile, trust-bundle version, evidence digests, outcome, and request correlation without storing sensitive package contents by default.
- Rate/size limits: enforce body-size and request-rate limits before parsing expensive cryptographic material.

## 6. Anomaly detection and outcome evaluation

Anomaly detection consumes bounded operational features, not raw tenant payloads. Candidate signals include:

- unexpected growth in `error` or `unavailable` operation outcomes;
- sustained latency deviation by operation name and deployment profile;
- missing expected operation spans for a governed operation;
- a receipt with no matching trusted operation record;
- receipt/operation/trace correlation mismatch;
- repeated verification failures, unknown keys, stale trust bundles, or timestamp-source outages;
- mismatch between declared execution state and adapter evidence;
- a health observation that is stale or outside its accepted dependency scope.

Each alert should identify the rule/version, observation window, severity, confidence, affected scope, evidence digests, and recommended human review. An anomaly is a signal for investigation, not an automatic finding of malicious activity. Automated protective action remains subject to existing Control Gate/SafetyInterlock policy and human approval for sensitive actions.

Outcome evaluation should separately report: authorized, denied, attempted, executed, externally observed, and independently verified. Never collapse these into a single “success” boolean.

## 7. Implementation sequence and acceptance gates

### Phase A — documentation (this change)

- Establish identifier semantics and the evidence graph.
- Record the current gaps: receipt lacks trace correlation; current health fingerprint is ephemeral; production trust registry/timestamp bindings are unverified; hosted verification is not independent by itself.

### Phase B — local verifier contract and tests

- Add a route adapter around the existing pure verifier, without changing signing or storage semantics.
- Use synthetic Ed25519 keys and deterministic test resolvers only.
- Add tests for valid, invalid, indeterminate, tampered envelope, unknown/revoked key, invalid/missing timestamp, timestamp digest mismatch, tenant substitution, unavailable evidence, oversized/malformed input, rate limiting, and read-only behavior.
- Add a separate-process/offline SDK test proving verification does not call ASTON's issuance endpoint or require ASTON credentials.
- Add compatibility tests for existing `1.0.0` receipts before introducing the additive correlation schema.
- Add adversarial tests for trace/operation/receipt cross-link substitution and replay.

### Phase C — trusted evidence adapters

- Design and independently review append-only key-registry history, key rotation/revocation/compromise semantics, and public trust-bundle distribution.
- Define a timestamp/transparency adapter that cryptographically binds the complete signed envelope.
- Define evidence retention and external checkpoint/anchor policy.
- Add local Miniflare tests for persistence, restart, concurrency, append-only constraints, and tenant/authority isolation where Durable Objects are involved.

### Phase D — controlled operational readiness

- Independently verify the private Health Check / SAFETY gate with authorized credentials.
- Confirm exact production bindings and trust configuration using read-only evidence.
- Conduct security review and threat-model update.
- Require explicit approval for any binding, secret, infrastructure, migration, or deployment change. None is authorized by this document.

## 8. Non-claims

This design does not claim that the public verifier route exists, that a production key registry or independent timestamp source is configured, that the current ephemeral health fingerprint is durable proof, that every operation already has a receipt/trace join, or that any regulator has independently certified ASTON. A green local test or GitHub workflow is not proof of production deployment or external execution.

## 9. Source files inspected

- `src/routes/proof.ts`
- `src/core/aupc-verifier.ts`
- `src/core/attestation.ts`
- `src/observability/operation-span.ts`
- `src/observability/request-span.ts`
- `src/routes/engineering-health.ts`
- `src/index.ts`
- `tests/proof-issue.test.mts`
- `tests/aupc-verifier.test.mts`
- `docs/ASTON-AUPC-PHASE-3-VERIFIER-CONTRACT-RECONCILIATION.md`
- `docs/sovereign-assurance-layer/ARCHITECTURE.md`
- `docs/global-trust-infrastructure/PROOF-TECHNICAL-GAP-AUDIT.md`
