# AUPC Independent Verifier — Design Gate

**Status:** design only; implementation blocked on the operational release gate and storage decision.  
**Baseline:** ASTON OS 15.5, main after AUPC Proof v1 (PR #100).  
**Scope:** independent third-party verification of an already-issued AUPC receipt.  
**Non-goals:** production deployment, new Cloudflare resources, key activation, migration application, or claims that a signed receipt proves an external event occurred.

## 1. Verified baseline and current gaps

The current `POST /v1/proof/issue` path:
- requires a non-public authenticated identity with tenant and actor;
- resolves operation data from the private `AUPC_PROOF_SOURCE` service binding;
- rejects tenant/actor/operation mismatches and incomplete approval/execution evidence;
- signs a canonical Ed25519 envelope using the existing `src/core/attestation.ts` primitives;
- returns the envelope to the caller.

The current path does **not** establish:
- durable storage and retrieval by `receipt_id`;
- an authoritative public-key registry with validity intervals and revocation history;
- durable one-time issuance/idempotency for an operation;
- a verifier endpoint that can resolve the receipt and signing-key status independently.

A valid Ed25519 signature proves that the envelope has not changed since signing and that the corresponding private key signed it. It does not, by itself, prove that the represented external action happened or that the evidence source was truthful.

## 2. Verifier contract

Proposed read-only route:

`GET /v1/proof/verify/{receipt_id}`

The route must never issue, mutate, re-sign, or execute an operation. It must be rate-limited and return a minimal disclosure-safe result.

Normative outcomes:
- `VALID`: envelope structure, canonical payload digest, Ed25519 signature, receipt binding, and key status all pass; evidence limitations are still stated.
- `INVALID`: a known receipt fails cryptographic or structural validation, or has a demonstrably false binding.
- `INDETERMINATE`: receipt/key is missing, key status cannot be established, registry/storage is unavailable, or revocation timing cannot be resolved safely.

Do not convert storage/registry outages or unknown key status into `INVALID` or `VALID`.

Suggested response fields:
- `ok`, `verification`, `receipt_id`, `receipt_type`, `schema_version`;
- `signature_valid`, `key_status`, `signed_at`;
- `tenant_binding` only when the caller is authorized to see it;
- `evidence_status` and explicit `limitations[]`;
- `verifier_version`.

Never return private key material, internal service URLs, raw proof-source records, secrets, or cross-tenant payload data. The public route should return the same not-found behavior for absent and unauthorized receipt identifiers where disclosure could reveal existence.

## 3. Durable data model — proposal, not an applied migration

Use the existing D1 binding only after confirming the actual database/schema and the release gate. No new database, Durable Object, bucket, or service is proposed.

### `aupc_receipts`
- `receipt_id TEXT PRIMARY KEY`
- `tenant_id TEXT NOT NULL` (internal authorization partition; not automatically public)
- `operation_id TEXT NOT NULL`
- `key_id TEXT NOT NULL`
- `envelope_json TEXT NOT NULL`
- `payload_digest TEXT NOT NULL`
- `issued_at TEXT NOT NULL`
- `created_at TEXT NOT NULL`
- `UNIQUE(tenant_id, operation_id)` only if the business contract is one receipt per operation; otherwise define an explicit issuance idempotency key before implementation.

### `aupc_signing_keys`
- `key_id TEXT PRIMARY KEY`
- `algorithm TEXT NOT NULL CHECK (algorithm = 'Ed25519')`
- `public_key_raw_b64url TEXT NOT NULL`
- `valid_from TEXT NOT NULL`
- `valid_until TEXT`
- `status TEXT NOT NULL CHECK (status IN ('active','retired','revoked'))`
- `revoked_at TEXT`
- `compromise_effective_at TEXT`
- `registry_version INTEGER NOT NULL`
- `created_at TEXT NOT NULL`

Public keys only. Private PKCS#8 material must remain in the signing secret manager and must never enter D1, logs, receipts, or API responses.

Key lifecycle updates must be privileged, audited, versioned, and fail closed. A retired key may remain valid for receipts signed during its trusted interval. A compromised key must be treated according to the recorded compromise-effective time; if trusted time cannot establish whether a signature predates compromise, return `INDETERMINATE`, not `VALID`.

### Append-only key events
Prefer an append-only `aupc_key_events` history for activation, retirement, revocation, and compromise declarations. Do not rely solely on overwriting a mutable status field because historical verification needs the state as of signing time. Add update/delete prevention only after confirming the repository's existing D1 trigger conventions and local SQLite compatibility.

## 4. Replay and issuance semantics

Verification itself is read-only and may be repeated; a repeated GET is not a replay attack.

Issuance must be idempotent:
1. Resolve the authoritative operation under authenticated tenant and actor scope.
2. Derive a stable issuance idempotency key from tenant + operation + receipt purpose (or an explicit upstream operation key).
3. Enforce uniqueness transactionally before signing/persisting.
4. Return the same stored envelope for an exact retry; never mint a second receipt for the same idempotency identity.
5. Reject a conflicting request that attempts to bind the same identity to different operation/policy/evidence digests.

The existing proof-source record does not, by itself, prove that this durable uniqueness rule exists. Do not claim replay protection until the persistence transaction and concurrent duplicate tests pass.

## 5. Independent verification algorithm

1. Validate `receipt_id` syntax and apply rate limiting.
2. Load the envelope by identifier. Fail closed if storage is unavailable.
3. Parse with strict size/depth limits; reject malformed JSON and unsupported schema/algorithm.
4. Check that the payload's `receipt_id` equals the requested identifier.
5. Recompute canonical payload digest and compare with the envelope digest.
6. Load the public key by `key_id` and resolve its historical validity/revocation state.
7. Verify Ed25519 using the existing canonicalization contract, preferably by reusing a shared verifier module or the existing `verifyAttestation` primitive without importing any private key code.
8. Check timestamp semantics and key validity; never treat the envelope's self-reported `signed_at` as a trusted timestamp unless independently anchored.
9. Return `VALID`, `INVALID`, or `INDETERMINATE` with explicit limitations.

A verifier should be independently runnable in a separate process with only the receipt and public trust material. A public API endpoint alone is not sufficient evidence of independence if it depends on the issuer's own mutable key registry without a verifiable registry snapshot or transparency checkpoint.

## 6. Adversarial acceptance matrix

| Case | Expected result | Required assertion |
|---|---|---|
| Valid receipt + active key | VALID | Signature and digest pass; no private key is used |
| Payload field changed | INVALID | Digest/signature fail |
| Signature byte changed | INVALID | Ed25519 verification fails |
| Payload digest changed | INVALID | Recomputed digest mismatch |
| Receipt ID path differs from payload | INVALID | Identifier binding fails |
| Unknown receipt | INDETERMINATE | No data leakage |
| Unknown key ID | INDETERMINATE | Never trust caller-supplied public key |
| Registry unavailable | INDETERMINATE | Fail closed; no optimistic cache fallback |
| Key retired after signing | VALID only if trusted historical interval proves it | Retirement does not invalidate earlier valid signatures |
| Key revoked for compromise before signing | INVALID | Compromise-effective time precedes signed time |
| Revocation timing ambiguous | INDETERMINATE | Do not guess timestamp trust |
| Wrong tenant query | INDETERMINATE / non-disclosing not-found | No cross-tenant receipt or metadata leakage |
| Same receipt verified repeatedly | VALID each time if still valid | GET has no side effects |
| Concurrent duplicate issuance | One durable receipt | Unique constraint/transaction prevents double issue |
| Same operation with conflicting digest | INVALID/409 at issuance | No second envelope is minted |
| Simulated receipt represented as executed | INVALID | State and outcome consistency enforced |
| Executed receipt without adapter evidence | INVALID | Missing adapter evidence rejected |
| Storage timeout/corruption | INDETERMINATE | No false VALID |
| Oversized/deep/malformed envelope | INVALID or bounded 4xx | Resource limits prevent parser abuse |

## 7. Release gates and implementation sequence

The repository's proof gap audit records a Health Check prerequisite for operational implementation and explicitly forbids production mutations, new resources, migrations, binding changes, secret changes, and deployment under that audit. Therefore this design PR does not apply a migration or change runtime behavior.

Implementation sequence after the release gate is independently confirmed:
1. Read-only verify current D1 schema and migration history; confirm the Health Check and relevant SAFETY/rate-limit dependency are healthy.
2. Review and approve the minimal D1 schema and migration as a separate code review; do not apply it to production.
3. Implement local-only persistence adapter and migration tests against isolated SQLite/Miniflare.
4. Implement key registry with public keys only and historical key events.
5. Make issuance persist atomically and idempotently; add concurrent duplicate tests.
6. Implement read-only verifier endpoint and separate-process CLI/library verifier.
7. Run adversarial tests, TypeScript check, full relevant CI, and security review.
8. Prepare a separate deployment/configuration proposal. No production activation without explicit approval.

## 8. Explicit non-claims

Until all gates pass, ASTON must not claim:
- that AUPC receipts are publicly retrievable or independently verifiable end-to-end;
- that replay is prevented durably;
- that key revocation is operational;
- that `signed_at` is a trusted timestamp;
- that a valid signature proves an external action or outcome occurred;
- that ASTON has third-party certification or regulatory acceptance.
