# ASTON DecisionCertificate — Technical Specification 1.0

**Status:** Draft for human review — D2, no-code specification  
**Date:** 2026-12-09  
**Scope:** DecisionCertificate issuance, durable identity, persistence, and independent trust resolution  
**Initial profile:** `DC-1` / Ed25519  
**Future profile:** `DC-PQ` / ML-DSA-65, not enabled by this specification

> This document defines a target contract. It does not implement, provision, migrate, or deploy any component. Existing AUPC verification and unrelated cryptographic helpers remain unchanged.

## 1. Normative decisions

1. `issuer_id` identifies a logical issuing authority and remains stable across that issuer's key rotations.
2. `key_id` identifies one immutable key generation and changes whenever the signing key changes.
3. Private signing keys remain inside an approved KMS/HSM or separately reviewed signing boundary. They MUST NOT be stored in source control, D1, R2, certificate payloads, logs, or application-readable configuration.
4. DecisionCertificate profile `DC-1` uses Ed25519 only. The certificate MUST declare `crypto_profile: "DC-1"` and `sig_alg: "Ed25519"`. A mismatch is rejected.
5. No silent fallback is permitted. An unavailable Ed25519 signer MUST cause issuance denial; it MUST NOT switch to ECDSA or ML-DSA.
6. D1 is the authoritative state and issuance ledger. R2 is the required immutable evidence archive. D1 and R2 are not one atomic transaction.
7. A certificate is not released as successfully issued until D1 has durably recorded it and its outbox item, and R2 archival has been confirmed. An unavailable archive produces a pending internal state, never a success response. A terminal persistence failure produces `ISSUANCE_DENIED`.
8. The independent verifier obtains public-key trust from an independently authenticated registry using `(issuer_id, key_id)`. It never accepts a public key or trust assertion supplied by the certificate itself.

The scope is DecisionCertificate only. This is not a global Ed25519 migration and does not alter AUPC, Control Gate, SafetyInterlock, ML-DSA/ML-KEM laboratory work, or historical certificate handling.

## 2. Identifiers and key custody

### 2.1 `issuer_id`

- Created during operator-controlled issuer provisioning, not during a request.
- Opaque, globally unique within ASTON's trust domain, immutable, and non-secret.
- Example format: `aston.issuer.<environment>.<random-identifier>`.
- Must not encode a tenant secret, private-key material, or mutable infrastructure location.
- One logical issuer may serve multiple tenants only where the authorization model explicitly permits it. Tenant identity remains a separately signed certificate field and is checked by the verifier.

### 2.2 `key_id`

- Created for each key generation and unique within its `issuer_id`.
- Immutable after publication; never reused, even after revocation.
- Example format: `key-<random-identifier>-v1`.
- Rotation creates a new `key_id`; it does not change `issuer_id`.
- Old public keys remain available for historical verification according to their lifecycle and compromise metadata.

Identifiers should be generated from a cryptographically secure random source and validated against the existing identifier grammar (1–128 characters; letters, digits, dot, underscore, colon, hyphen; first character alphanumeric). They are identifiers, not credentials.

### 2.3 Provisioning sequence

1. An authorized operator creates or selects the logical issuer record.
2. The KMS/HSM generates a non-exportable Ed25519 private key, or imports it through an approved secure ceremony where generation is unavailable.
3. The provisioning workflow assigns a fresh `key_id`, obtains the public key, and registers the public metadata.
4. A separate approval activates the key with explicit `valid_from`.
5. The signer service receives only the KMS/HSM key handle and narrowly scoped signing permission.
6. The private key is never returned to the Worker or written to D1/R2.

A Worker secret containing raw private-key bytes is not equivalent to KMS/HSM custody and is not the default design. Any fallback requires a separate threat-model review and explicit approval.

## 3. DecisionCertificate wire format

### 3.1 DC-1 example

The following is an illustrative certificate. Values are examples, not provisioned identities or keys.

```json
{
  "certificate_version": "1.0",
  "crypto_profile": "DC-1",
  "decision_id": "decision-01JEXAMPLE8R4",
  "issuer_id": "aston.issuer.prod.7f2a9c1d",
  "key_id": "key-4d83b6a1-v1",
  "sig_alg": "Ed25519",
  "tenant": "tenant-example",
  "actor": "control-gate",
  "issued_at": 1796774400000,
  "policy_version": "policy-1",
  "ontology_version": "ontology-1",
  "model": "aston-decision-engine",
  "input_hash": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "context_hash": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "evidence_hashes": [
    "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
  ],
  "replay_key": "tenant-example:decision-01JEXAMPLE8R4",
  "signature": "<base64-encoded 64-byte Ed25519 signature>"
}
```

### 3.2 JSON Schema — DC-1

This schema describes the target DC-1 envelope. Implementers must reconcile optional legacy fields against the source model before any code change.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://aston.invalid/schemas/decision-certificate-dc1.schema.json",
  "title": "ASTON DecisionCertificate DC-1",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "certificate_version",
    "crypto_profile",
    "decision_id",
    "issuer_id",
    "key_id",
    "sig_alg",
    "tenant",
    "actor",
    "issued_at",
    "signature"
  ],
  "properties": {
    "certificate_version": { "const": "1.0" },
    "crypto_profile": { "const": "DC-1" },
    "decision_id": { "type": "string", "minLength": 1, "maxLength": 128 },
    "issuer_id": {
      "type": "string",
      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$"
    },
    "key_id": {
      "type": "string",
      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$"
    },
    "sig_alg": { "const": "Ed25519" },
    "tenant": { "type": "string", "minLength": 1, "maxLength": 256 },
    "actor": { "type": "string", "minLength": 1, "maxLength": 256 },
    "issued_at": { "type": "integer", "minimum": 0 },
    "policy_version": { "type": "string", "minLength": 1 },
    "ontology_version": { "type": "string", "minLength": 1 },
    "model": { "type": "string", "minLength": 1 },
    "input_hash": { "type": "string", "pattern": "^[a-f0-9]{64}$" },
    "context_hash": { "type": "string", "pattern": "^[a-f0-9]{64}$" },
    "evidence_hashes": {
      "type": "array",
      "items": { "type": "string", "pattern": "^[a-f0-9]{64}$" }
    },
    "replay_key": { "type": "string", "minLength": 1, "maxLength": 256 },
    "signature": {
      "type": "string",
      "contentEncoding": "base64",
      "description": "Base64 encoding of exactly 64 Ed25519 signature bytes."
    }
  }
}
```

**Compatibility note:** `additionalProperties: false` is the target DC-1 profile, not permission to silently discard fields in the current production model. Before implementation, compare the full current `DecisionCertificate` shape and either include every required signed field in a reviewed schema revision or define a separately versioned profile.

### 3.3 Signature and canonicalization rules

- The signed object is the complete certificate object with the `signature` property omitted.
- Canonicalization uses the repository's canonical JSON routine only after its exact behavior is frozen by test vectors (UTF-8, deterministic property ordering, deterministic number/string serialization, no insignificant whitespace).
- The canonical bytes MUST include `certificate_version`, `crypto_profile`, `issuer_id`, `key_id`, `sig_alg`, tenant, actor, issue time, decision metadata, and all evidence hashes.
- Apply domain separation before signing, for example the fixed UTF-8 context `ASTON:DecisionCertificate:DC-1\0` followed by canonical bytes. The exact byte framing must be frozen in test vectors and used identically by issuer and verifier.
- **Current-source compatibility gate:** the reviewed independent verifier currently verifies `canonicalJson(signedFields)` directly and does not prepend a domain-separation context. Therefore the framing above is a target-contract change, not a description of current runtime behavior. D3 must update signer and verifier together behind the DC-1 profile and prove matching vectors before any issuance is enabled; until then, no runtime compatibility or successful verification is implied. If preserving the current byte framing is selected instead, domain separation must be deferred to a separately versioned profile rather than introduced silently.
- The Ed25519 signature is exactly 64 bytes, encoded as standard Base64 in the JSON `signature` field.
- The signature itself is excluded from signed bytes. No other field is excluded.
- An independent timestamp proof is bound to the SHA-256 digest of the final canonical certificate including its signature. It is obtained out of band; it is not trusted merely because a certificate contains a timestamp string.
- The timestamp verifier must agree with the current implementation's digest definition or a separately versioned digest profile. This must be tested before wiring.

### 3.4 Future ML-DSA profile

`DC-PQ` is reserved for a separately versioned profile using ML-DSA-65, with its own schema, algorithm identifiers, key encoding, signer contract, verifier support, test vectors, and trust-registry policy. It is not enabled by DC-1.

A DC-1 verifier MUST reject/return an unsupported or indeterminate result for `DC-PQ`; it must never reinterpret it as Ed25519. A future rollout must support coexistence and historical verification, not rewrite old certificates.

## 4. D1 authoritative persistence and R2 outbox

### 4.1 State model

D1 is the system of record for certificate state, idempotency, and archival work. Suggested states:

- `PREPARED`: canonical payload and signer response exist only in the issuance process; not externally releasable.
- `ARCHIVE_PENDING`: D1 transaction committed the certificate record and outbox item; R2 archive is not yet confirmed.
- `ISSUED`: R2 object has been confirmed and D1 has recorded archive completion. Only this state may be returned as successful issuance.
- `ISSUANCE_DENIED`: mandatory signing or persistence requirements failed terminally; certificate is not released.
- `QUARANTINED`: integrity conflict or irreconcilable partial state requires operator review.

The public issuance response must not disclose a certificate while its D1/R2 persistence state is pending or quarantined.

### 4.2 Write sequence

1. Validate tenant, actor, decision inputs, idempotency key, and configured DC-1 signer descriptor.
2. Build the canonical unsigned payload and obtain the signature from the KMS/HSM-backed signer.
3. Verify signer descriptor, `issuer_id`, `key_id`, `crypto_profile`, and `sig_alg` agree exactly. Reject unsigned, malformed, or mismatched output.
4. Construct the final immutable certificate and compute its canonical full-certificate digest.
5. Execute one D1 atomic batch/transaction containing:
   - insert certificate row with status `ARCHIVE_PENDING`;
   - insert outbox row containing certificate ID, tenant, deterministic R2 object key, digest, attempt count, and creation time.
   D1 constraints must enforce uniqueness for the tenant-scoped idempotency key and certificate identity.
6. If the D1 transaction fails or its commit cannot be confirmed, return `ISSUANCE_DENIED`. Do not enqueue only in memory and do not return the certificate.
7. An outbox worker claims pending work using a lease/claim token and bounded retry policy.
8. The worker writes the exact immutable certificate bytes to R2 at a deterministic key, for example:
   `decision-certificates/{tenant_id}/{decision_id}/{certificate_sha256}.json`.
9. The worker verifies the stored object's digest/checksum (via trustworthy upload response metadata and, where required, a read-back/HEAD integrity check).
10. In a second D1 transaction, mark the certificate `ISSUED` and the outbox row `DELIVERED`. This transaction does not pretend to be atomic with the prior R2 write.
11. Only after step 10 is confirmed may the issuer return the certificate as successfully issued.

### 4.3 Retry and reconciliation

The outbox is the durable retry source; no process-local queue is authoritative.

- **R2 write failed:** leave the D1 row `ARCHIVE_PENDING`; record a sanitized error code, increment attempts, schedule retry with bounded exponential backoff and jitter.
- **R2 write succeeded but D1 completion update failed:** retry by checking the deterministic object key and its digest. If the existing object matches the expected digest, complete the D1 state transition without uploading a different object.
- **Object exists with a different digest:** never overwrite it. Move the record to `QUARANTINED`, raise an auditable integrity incident, and deny issuance.
- **Duplicate request:** same tenant + idempotency key + same request digest returns the existing state/result; a different request digest under the same key is a conflict and is denied.
- **Worker crash/expired lease:** another worker may reclaim the outbox item after lease expiry. Reprocessing is safe because object naming and content are deterministic.
- **Retry exhaustion:** keep the evidence and outbox history; transition to `ISSUANCE_DENIED` or `QUARANTINED` according to whether the failure is operational or an integrity conflict. Never silently drop the outbox item.
- **Reconciliation job:** periodically compare D1 pending/delivered states with R2 object existence and digest. Repair only deterministic, verifiable gaps; emit an audit event for every repair or quarantine.

D1 batch atomicity applies only to the D1 statements in that batch. It does not include R2. The protocol is an outbox/saga with idempotent retries and explicit states, not a distributed transaction.

### 4.4 Required failure behavior

| Failure | Issuer behavior | Durable state |
|---|---|---|
| KMS/HSM unavailable or signer mismatch | Deny; no certificate release | No issued record |
| D1 certificate/outbox transaction fails | `ISSUANCE_DENIED` | No successful issuance |
| R2 unavailable after D1 commit | No success response; keep pending and retry | `ARCHIVE_PENDING` |
| R2 integrity mismatch | Deny and alert | `QUARANTINED` |
| R2 confirmed, D1 finalization unavailable | No success response; reconcile | `ARCHIVE_PENDING` |
| Retries exhausted | `ISSUANCE_DENIED`; operator review if inconsistent | Denied/quarantined, never silently discarded |

This policy intentionally treats an R2 outage as non-success even though D1 remains authoritative. D1 preserves the signed artifact and retry intent; the caller does not receive an issued certificate until the required archive condition is met.

## 5. Independent issuer/key trust registry

### 5.1 Trust boundary

The certificate is untrusted input at verification time. Its `issuer_id` and `key_id` are lookup selectors only; they are not proof that the issuer or key is trusted.

The verifier MUST:
1. Validate the syntax and profile of the certificate.
2. Read `issuer_id` and `key_id` as untrusted selectors.
3. Query a separately configured trust registry over an authenticated channel.
4. Validate the registry response against a trust anchor configured independently of the certificate (for example, a pinned registry signing key, authenticated service identity/mTLS, or a signed registry snapshot rooted in operator-controlled trust).
5. Require the returned record's `issuer_id` and `key_id` to exactly match the requested pair.
6. Require algorithm/profile agreement and validate key lifecycle at the independently trusted timestamp.
7. Verify the certificate signature using only the registry-returned public key.

The verifier must never accept `public_key`, `public_key_raw_b64url`, `trusted: true`, or an issuer assertion embedded in the certificate as trust material.

### 5.2 Registry records

Illustrative issuer record:

```json
{
  "issuer_id": "aston.issuer.prod.7f2a9c1d",
  "display_name": "ASTON Production Decision Issuer",
  "status": "active",
  "created_at": "2026-12-09T00:00:00Z",
  "registry_version": 12
}
```

Illustrative key record:

```json
{
  "issuer_id": "aston.issuer.prod.7f2a9c1d",
  "key_id": "key-4d83b6a1-v1",
  "crypto_profile": "DC-1",
  "algorithm": "Ed25519",
  "public_key_raw_b64url": "<32-byte public key, base64url without padding>",
  "status": "active",
  "valid_from": "2026-12-09T00:00:00Z",
  "valid_until": null,
  "revoked_at": null,
  "compromise_effective_at": null,
  "registry_version": 12
}
```

The registry stores public material and lifecycle metadata only. It never stores private keys. The key record is immutable in identity and public-key material; lifecycle changes are append-only/audited registry events or versioned updates with tamper-evident history.

### 5.3 Lifecycle semantics

- `active`: key may verify certificates whose trusted timestamp falls within its validity interval.
- `retired`: no new issuance; historical signatures may remain valid if timestamped within the valid interval and no compromise/revocation rule invalidates them.
- `revoked`: reject signatures at or after `revoked_at`; earlier signatures require independently trusted time and policy evaluation.
- `compromise_effective_at`: signatures at or after this time are invalid. If compromise is known to predate the recorded time, policy may invalidate a wider interval; this requires explicit incident policy.
- Missing or contradictory lifecycle timestamps produce `INDETERMINATE`, never an optimistic valid result.
- Unknown issuer/key, unavailable registry, invalid registry authentication, stale registry beyond policy, or malformed key record produces `INDETERMINATE` (or `INVALID` for proven tampering), not `VALID`.

### 5.4 Rotation and revocation

1. Provision new key under the same stable `issuer_id`, with a new `key_id`.
2. Publish its public record and validity start.
3. Activate only after independent review and signer/verifier test vectors pass.
4. Sign new certificates with the new key; do not rewrite old certificates.
5. Retire the old key with a defined `valid_until`; retain its public key for historical verification.
6. On compromise, revoke the key, set `compromise_effective_at` under incident authority, preserve immutable audit evidence, and apply the verifier's historical policy.

### 5.5 Independent time evidence

The `issued_at` field is a claim signed by the issuer, not an independent clock. The verifier must obtain timestamp evidence from an independent timestamp authority/service and require its digest to match the exact final certificate bytes under the agreed canonicalization. No `VALID` verdict is possible without that proof.

## 6. Verifier decision rules

- `VALID`: schema/profile valid; issuer/key resolved from authenticated registry; exact algorithm agreement; key valid at independently trusted time; timestamp digest matches; signature verifies; expected tenant matches where tenant-facing.
- `INVALID`: malformed/tampered certificate, signature mismatch, proven key invalidity at trusted time, or tenant mismatch according to the calling API's policy.
- `INDETERMINATE`: registry/time dependency unavailable, unknown key, unsupported profile, ambiguous revocation, or insufficient evidence.

Tenant-facing verification MUST supply an expected tenant and compare it to the signed certificate tenant. Offline tooling may omit it only under an explicitly documented read-only context.

## 7. Audit, observability, and privacy

Record append-only events for provisioning, activation, rotation, retirement, revocation, signing attempts, persistence transitions, retries, reconciliation, quarantine, and denial. Include issuer/key IDs, tenant scope where authorized, certificate digest, correlation/idempotency ID, timestamps, actor, and outcome.

Never log private keys, KMS/HSM secret material, raw sensitive decision inputs, bearer credentials, or full certificate bodies unless a separately approved evidence policy requires it. Errors exposed to callers must be sanitized; internal audit retains actionable reason codes.

## 8. Required test gates before implementation

1. DC-1 canonicalization and Ed25519 positive/negative test vectors shared by signer and verifier.
2. Signature tampering and mutation of each signed field, including `issuer_id`, `key_id`, tenant, profile, and algorithm.
3. No fallback when KMS/HSM or Ed25519 is unavailable.
4. Registry spoofing, unknown issuer/key, wrong pair, wrong algorithm, stale registry, and registry outage.
5. Key activation, retirement, rotation, revocation, and compromise-effective-time boundaries.
6. Timestamp absent, malformed, wrong digest, future/contradictory time, and timestamp authority outage.
7. D1 transaction failure, R2 outage, R2 checksum mismatch, D1 finalization outage after R2 success, worker crash, expired lease, retry exhaustion, and reconciliation.
8. Idempotent replay with same request digest; conflicting reuse of idempotency key; tenant isolation.
9. Historical ECDSA/ML-DSA certificates remain explicitly classified and are not falsely marked valid by DC-1.
10. AUPC historical Ed25519 verification remains unchanged.

No implementation gate passes solely because documentation exists. Required CI, tests, security review, staging evidence, and explicit human approval remain mandatory.

## 9. Explicit non-goals and release boundary

This D2 specification does not:
- Modify runtime code, database schemas, migrations, Worker Env bindings, routes, secrets, or key material.
- Provision KMS/HSM resources or trust-registry infrastructure.
- Change or replace `src/crypto/pq.ts` globally.
- Enable ML-DSA or claim production post-quantum signing.
- Change AUPC, Control Gate, SafetyInterlock, tenant architecture, or historical certificates.
- Deploy or authorize production changes.

**Review status:** proposed technical contract for human review. Any implementation must be a separate, narrowly scoped D3 proposal with tests and explicit approval.
