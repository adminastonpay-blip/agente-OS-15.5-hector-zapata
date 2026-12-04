# ASTON Verified · Sovereign · Certified — Certification Protocol

**Status:** proposed architecture only; not implemented, deployed, accredited, or independently assessed  
**Release gate:** implementation is HOLD until the production Health Check in `DEPLOYMENT_GUIDE.md` returns HTTP 200 and satisfies every documented acceptance criterion.  
**Scope:** documentation only. This protocol does not authorize code changes, production access, key generation/rotation, endpoint exposure, external anchoring, or changes to the existing ASTON OS 15.5 deployment.

## 1. Purpose and visual identity

The owner-provided circular ASTON seal is the proposed visual identity for the ASTON Verified program. It uses the ASTON monogram, the ASTON OS name, an iridescent security-seal treatment, and the words “VERIFIED · SOVEREIGN · CERTIFIED”.

The image is a presentation asset, not cryptographic evidence. A displayed seal must always resolve to a machine-verifiable certificate record and its current status. A copied image, screenshot, QR code, or certificate PDF is not proof by itself.

The protocol separates four distinct assertions:

1. **Signature validity:** a trusted Ed25519 key signed the exact certificate payload.
2. **Control assessment:** identified controls were tested for a defined system, version, scope, and assessment window.
3. **Current status:** the certificate has not expired, been suspended, or been revoked according to the authoritative status source.
4. **Timestamp anchoring:** a digest was submitted to an external timestamping system and, if a proof is returned and independently validated, can be shown to have existed no later than the corresponding Bitcoin timestamp commitment.

None of these assertions alone proves that a system is universally safe, legally compliant, immune to attack, or that every real-world event described actually occurred.

## 2. Protocol components

### 2.1 Certificate payload and envelope

The proposed certificate uses the native ASTON attestation primitives in `src/core/attestation.ts`:

- canonical JSON serialization with recursively sorted object keys;
- SHA-256 digest of canonical payload bytes;
- Ed25519 signature over the canonical signing statement;
- `schema_version: "1.0.0"`, `algorithm: "Ed25519"`, `key_id`, `attestation_id`, `payload_digest`, `payload`, `signature`, and `signed_at`;
- current implementation's transparency placeholder: `{ "anchor_status": "not_submitted" }`.

The certification protocol should define a versioned payload schema (proposed filename: `certificate.schema.json`, JSON Schema 2020-12) without changing the existing native envelope contract until compatibility tests and a separately approved implementation plan exist.

### 2.2 Proposed certificate payload fields

The following is a conceptual schema inventory, not a committed schema file:

| Field | Type / meaning | Requirement |
|---|---|---|
| `certificate_id` | UUID or collision-resistant identifier | Required |
| `certificate_type` | Fixed program identifier, e.g. `aston-verified` | Required |
| `certificate_version` | Payload schema version | Required |
| `tenant_id` | ASTON tenant subject | Required; avoid public disclosure unless tenant opts in |
| `subject` | System/product name and immutable version or deployment reference | Required |
| `sovereignty` | Declared control boundary: operator, hosting/control domains, data-residency claims, key custody model | Required; each claim scoped and evidenced |
| `assessment` | Assessment profile/version, assessor identity/type, method, result, limitations | Required |
| `controls` | Array of control identifiers, status, test reference, evidence digest, observed time, assessor | Required |
| `scope` | Included components, excluded components, environments and dependencies | Required |
| `validity` | `not_before`, `not_after`, and issuance time | Required |
| `issuer` | ASTON issuer identity and program version | Required |
| `evidence_manifest` | Evidence IDs, SHA-256 digests, media types, access classification and retention reference | Required; no secrets or raw sensitive evidence |
| `limitations` | Explicit exclusions, untested dependencies, residual risks and claim boundaries | Required |
| `status_reference` | URL or stable identifier for status/revocation lookup | Required |
| `renewal_policy` | Reassessment cadence and event-triggered review rules | Required |

Recommended control statuses: `pass`, `fail`, `not_tested`, `not_applicable`, and `exception_accepted`. An exception must include an approver, rationale, expiry, and risk reference. Missing evidence must never be silently interpreted as `pass`.

The `sovereignty` section must distinguish verified facts from tenant declarations. For example, a tenant's statement about data residency is not independently verified merely because ASTON signs the certificate. Each sovereignty claim should include a claim type, assertion source, evidence reference, assessment status, and scope.

### 2.3 Envelope example (illustrative only)

```json
{
  "schema_version": "1.0.0",
  "attestation_id": "example-certificate-id",
  "algorithm": "Ed25519",
  "key_id": "aston-certification-key-2026-01",
  "payload_digest": {
    "algorithm": "sha-256",
    "value": "<64-character-lowercase-hex-digest>"
  },
  "payload": {
    "certificate_id": "example-certificate-id",
    "certificate_type": "aston-verified",
    "certificate_version": "0.1.0-draft",
    "tenant_id": "tenant-reference",
    "subject": {
      "name": "Example system",
      "version": "1.2.3"
    },
    "sovereignty": {
      "claims": [],
      "verification_status": "assessment_required"
    },
    "controls": [],
    "validity": {
      "not_before": "2026-12-04T00:00:00.000Z",
      "not_after": "2027-12-04T00:00:00.000Z"
    },
    "issuer": {
      "id": "aston-verified-program",
      "program_version": "draft"
    },
    "evidence_manifest": [],
    "limitations": [],
    "status_reference": "https://<approved-aston-domain>/v1/certify/status/example-certificate-id"
  },
  "signature": "<base64url-ed25519-signature>",
  "signed_at": "2026-12-04T00:00:00.000Z",
  "transparency": {
    "anchor_status": "not_submitted"
  }
}
```

All values above are placeholders. This example is not a live certificate, public key, issuer identity, or claim that the certification program is operational. Production schema must set strict types, formats, enumerations, length limits, unknown-field policy, and validation rules. The signing input must remain exactly aligned with the canonicalization and signing statement implemented by the native attestation module.

## 3. Proposed endpoint architecture

These routes are proposals only. They must not be added before the Health Check gate passes and a separate implementation approval is given.

### 3.1 Issuance — `POST /v1/certify/issue`

**Access:** private, authenticated issuer/operator role; tenant-scoped authorization and explicit certification permission required.

**Request (conceptual):** tenant reference, subject/version, requested assessment profile, and evidence references. The caller must not be allowed to self-assert a passing result or choose arbitrary controls as verified.

**Processing sequence:**

1. Authenticate issuer and authorize the requested tenant and subject.
2. Resolve tenant identity from trusted server-side context; do not trust a caller-supplied `tenant_id` as authorization.
3. Load the approved assessment profile and current control results.
4. Validate freshness and provenance of each evidence item.
5. Check dependencies required by the profile using approved read-only probes. The existing production Health Check currently proves D1 only; it does not establish R2, Durable Objects, Queues, AI, Vectorize, or whole-Worker health.
6. Fail issuance if mandatory controls fail, are stale, or are untested. Exceptions require explicit human approval and must be visible in the certificate.
7. Construct the payload, canonicalize it, compute SHA-256, and sign with the approved Ed25519 issuer key through the existing attestation envelope contract.
8. Persist the certificate record and status metadata in an approved durable store with tenant isolation, audit events, and retention controls.
9. Queue external timestamp anchoring as a separate asynchronous operation. Return an unanchored certificate honestly; do not delay or misrepresent issuance as anchored.
10. Return the signed envelope and a stable verification reference. Never return private key material or raw confidential evidence.

**Response:** signed envelope, certificate identifier, status URL, and explicit transparency state. Issuance is not equivalent to independent accreditation.

### 3.2 Public verification — `GET /v1/certify/verify/{certificate_id}`

**Access:** public, read-only, rate-limited. It must expose only the certificate fields intentionally designated public.

**Verification sequence:**

1. Retrieve the exact immutable envelope and public certificate representation.
2. Resolve `key_id` against a controlled issuer public-key registry.
3. Validate key purpose, validity period, activation/retirement state, and revocation status.
4. Recompute canonical payload bytes and SHA-256 digest.
5. Verify the Ed25519 signature over the exact canonical signing statement.
6. Check certificate `not_before` / `not_after`, suspension/revocation status, and current status record.
7. If an OpenTimestamps proof is present, independently validate the proof and report its state separately from signature validity.
8. Return structured results with separate booleans/statuses for signature, issuer trust, validity period, revocation, control assessment, and timestamp anchoring.

The verifier must not return a single ambiguous `valid: true` that conflates cryptographic validity with current certification status. A signature may remain mathematically valid after the certificate expires or is revoked.

**Public-key discovery:** provide a versioned public-key document or JWKS-like endpoint only after key-registry design and security review. Publish public keys, key IDs, algorithm, intended use, validity windows, and revocation/retirement metadata. Never publish private keys. A public key proves which key signed; it does not independently establish that the key was authorized to certify a tenant unless the verifier also trusts the issuer registry and its governance.

### 3.3 Status and revocation

A separately queryable status endpoint is recommended. Certificate status values should include `active`, `suspended`, `revoked`, `expired`, and `superseded`.

Revocation must be append-only/auditable and include reason code, effective time, actor/authority, and a reference to the decision record. Do not delete the original signed certificate to hide a revocation. Verification clients must fail safely when the status service is unavailable or stale according to the policy; they should report `status_unknown`, not claim active status.

## 4. Ed25519 key management

- Use a dedicated certification signing key, separate from application/session keys and any other attestation purpose.
- Keep private PKCS#8 key material only in an approved secret/key-management boundary; never in source control, logs, API responses, tenant data, or the certificate.
- Use key IDs and an explicit key lifecycle: generation, activation, rotation, retirement, compromise response, and revocation.
- Restrict signing to the issuer service after policy checks and human approval where required.
- Record key use in an audit trail; monitor unusual issuance volume and repeated failures.
- Define backup/recovery and compromise procedures before production use.
- Verifiers must pin trust to an approved issuer root or registry, not accept any arbitrary public key supplied alongside a certificate.

The current native module imports PKCS#8 private keys and raw 32-byte public keys via WebCrypto Ed25519. The proposed protocol reuses these primitives but does not assume production key custody, rotation, or a certification key already exists.

## 5. OpenTimestamps / Bitcoin anchoring

### 5.1 Purpose

OpenTimestamps (OTS) can provide an independently verifiable timestamp commitment for a digest. The proposed flow anchors the SHA-256 digest of the immutable signed certificate envelope (or a precisely specified canonical certificate artifact) rather than publishing tenant evidence or confidential payloads to Bitcoin.

The protocol must choose and freeze the exact bytes being hashed. Recommended target: SHA-256 of the exact canonical serialized signed envelope, excluding mutable anchor-status metadata to avoid circular hashing. Record the digest algorithm, canonicalization version, artifact version, and byte-level definition in the protocol.

### 5.2 Asynchronous workflow

1. Create and persist the signed certificate envelope with `anchor_status: "not_submitted"`.
2. Compute the defined certificate artifact digest.
3. Submit the digest to an OTS calendar/service from a background job, with retries and idempotency.
4. Store the returned pending proof and provider/calendar references.
5. Poll or upgrade the proof until a Bitcoin-backed timestamp proof is available.
6. Validate the proof independently before marking the certificate `anchored`.
7. Preserve the original signed certificate bytes; publish anchoring metadata as a separate append-only status event or detached proof object.
8. Make the proof downloadable and independently verifiable by third parties.

Suggested transparency states: `not_submitted`, `pending`, `anchored`, `failed`, and `verification_failed`. A pending OTS receipt is not a confirmed Bitcoin anchor. If OTS submission fails, certificate signature validity and anchor state remain separate.

### 5.3 Limits

Bitcoin anchoring can support a claim that a particular digest existed no later than a timestamp established by the validated proof. It does not prove who created the underlying data, that the controls were correctly tested, that the evidence is true, or that the system remained compliant after issuance. It does not replace Ed25519 signatures, key governance, certificate status, or independent assessment. External anchoring must not leak personal data, tenant secrets, or raw evidence.

## 6. Certificate lifecycle and renewal

- **Draft:** evidence and control evaluation in progress; no seal.
- **Issued:** signed certificate exists; current status lookup is available.
- **Anchoring pending:** OTS proof submitted but not yet Bitcoin-anchored.
- **Anchored:** proof independently validated; this is a timestamp attribute, not a higher certification grade.
- **Suspended:** temporarily not to be relied upon pending investigation or missing evidence.
- **Revoked:** no longer valid as a current ASTON Verified assertion.
- **Expired:** validity window ended.
- **Superseded:** replaced by a newer certificate.

Certificates should have bounded validity and event-triggered reassessment after material changes such as control-plane changes, key compromise, scope expansion, critical dependency changes, or a relevant security incident. Renewal requires fresh evidence; it must not silently extend the previous validity window.

## 7. Assessment governance and claim discipline

Before ASTON Verified is represented as a certification program, define:

- published control catalog and assessment profiles;
- objective pass/fail criteria and evidence quality requirements;
- assessor competence, independence, conflict-of-interest rules, and review process;
- appeals, exceptions, suspension, revocation, and incident notification;
- surveillance and renewal cadence;
- public certificate directory and status service;
- versioning, program governance, and change control.

Until these are established, use wording such as **“ASTON Verified — proposed assurance program”** or **“certificate issued under the ASTON assessment profile”** only when a real, scoped assessment exists. Do not imply accreditation, regulator recognition, NIST/INCIBE endorsement, insurer acceptance, legal compliance, or universal safety without independent evidence and formal authorization.

## 8. Privacy, tenant isolation, and disclosure

- Tenant identity and evidence are confidential by default.
- Public verification should disclose only the minimum certificate claims authorized for publication.
- Use opaque public certificate identifiers; do not expose internal tenant IDs, database keys, infrastructure addresses, secrets, or raw evidence.
- Evidence manifests should contain digests and controlled references, not embedded sensitive files.
- Enforce tenant-scoped reads/writes and test cross-tenant access denial.
- Define retention, deletion, legal hold, and data-subject handling before production issuance.
- Rate-limit public verification and protect status endpoints against enumeration and denial-of-service.
- Keep issuance, signing, status changes, key lifecycle, and OTS operations auditable.

## 9. Required conformance and security tests before implementation is considered complete

1. Canonicalization is deterministic across supported runtimes and rejects unsupported/non-JSON values.
2. Payload tampering, digest mismatch, signature mismatch, malformed base64url, wrong key, and unknown key ID are rejected.
3. Expired, not-yet-valid, suspended, revoked, and superseded certificates return distinct states.
4. Key rotation and compromised-key revocation are correctly reflected by independent verifiers.
5. A tenant cannot issue, read, or revoke another tenant's certificate.
6. Issuance fails closed on missing, stale, failed, or untested mandatory controls.
7. Human approval and separation of duties are enforced for exceptions and high-risk issuance.
8. OTS pending, successful, failed, malformed, and unverifiable proofs are handled without conflating anchor state with signature state.
9. Public endpoint returns no secrets, raw private evidence, internal identifiers, or signing material.
10. Immutable envelope bytes remain unchanged when detached status or OTS metadata is updated.
11. Replay, duplicate issuance, idempotency, rate limiting, and audit integrity are tested.
12. Independent verifier interoperability is demonstrated using published test vectors.

## 10. Rollout gates and explicit non-goals

**Gate 0 — current:** documentation only. Health Check remains the prerequisite. No code, routes, schema files, key material, OTS calls, or infrastructure changes are authorized by this document.

**Gate 1 — after Health Check HTTP 200:** review the complete dependency graph with approved read-only probes; finalize schema and threat model; obtain owner approval for implementation and key-management design.

**Gate 2 — isolated implementation and tests:** implement schema validation and signing/verification tests without changing production; validate tenant isolation, key lifecycle, status semantics, and OTS proof handling.

**Gate 3 — controlled pilot:** separate explicit approval for deployment, public endpoint exposure, issuance to real tenants, and external anchoring. Start with non-production test certificates and independent verifier review.

**Gate 4 — program launch:** only after assessment governance, legal review, privacy review, operational support, and independent assessment are ready.

This protocol does not authorize migration, new repositories/environments, production deployment, Cloudflare configuration changes, secret rotation, public release of proprietary source, or any modification to the existing ASTON OS 15.5 behavior.

## 11. Related documents and implementation references

- `DEPLOYMENT_GUIDE.md` — production Health Check and release gate.
- `docs/OBSERVABILITY-D1-RUNTIME-PROBE.md` — current D1-only probe contract and limitations.
- `docs/sovereign-assurance-layer/ARCHITECTURE.md` — target-state assurance architecture.
- `docs/sovereign-assurance-layer/THREAT_MODEL.md` — threats, mitigations, and residual risks.
- `docs/sovereign-assurance-layer/IP_STRATEGY.md` — proposed public/private IP boundary and ASTON Verified positioning.
- `src/core/attestation.ts` — current canonical JSON, SHA-256, and Ed25519 envelope primitives; not itself a deployed certification service.

