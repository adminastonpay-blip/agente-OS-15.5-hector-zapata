# AUPC Phase 3 — Cryptographic Authority and Key Lifecycle

**Status:** design proposal only. No runtime implementation, binding, secret, migration, resource, or deployment is included.
**Baseline:** ASTON OS 15.5 at main commit `2355dfda944d70f9b0ebbc3d0250adf0c55015a2`, including the tenant-partitioned `AupcReceiptStore`.
**Scope:** public-key trust registry, historical key lifecycle, and verifier-facing trust resolution.
**Non-goals:** private-key custody changes, key generation in production, secret rotation, D1 migrations, production activation, or deployment.

## 1. Baseline and gate

Phase 2 now has a dedicated SQLite-backed Durable Object receipt store. The Miniflare AUPC receipt test on the main push workflow has passed, including receipt reuse after Worker restart, tenant partitioning, cross-tenant non-disclosure, and changed-source conflict. The overall Cloudflare CI workflow remains in progress; the remaining jobs must finish successfully before Phase 2 is certified complete.

The existing independent-verifier design (PR #101) proposed D1 tables for receipts and signing keys. The repository's D1 schema/migration compatibility work remains a separate risk. This proposal does not apply or assume any D1 migration. It evaluates a key-registry boundary compatible with the current Durable Object approach, subject to review.

## 2. Proposed authority boundary

Introduce a dedicated `AupcKeyRegistry` SQLite Durable Object only after this design is reviewed and the operational release gate is confirmed.

Responsibilities:
- Store public Ed25519 key material only (raw public key, base64url encoded).
- Maintain immutable, append-only lifecycle events.
- Resolve a key's historical trust state for a receipt's independently established signing time.
- Expose read-only lookup to the verifier and narrowly authorized lifecycle commands to the control plane.
- Fail closed when registry state is unavailable, malformed, or historically ambiguous.

Explicitly prohibited:
- Private PKCS#8 key material in the registry, D1, R2, logs, receipts, or API responses.
- Caller-supplied public keys treated as trust anchors.
- Key activation/revocation based only on a public request or unsigned metadata.
- Treating envelope `signed_at` as trusted time without independent timestamp evidence.

## 3. Key record and append-only events

Proposed logical record:
- `key_id` — immutable unique identifier.
- `algorithm` — fixed to `Ed25519`.
- `public_key_raw_b64url` — public key only.
- `valid_from`, optional `valid_until` — trusted UTC instants.
- `registry_version` — monotonically increasing version.
- `created_at` — registry observation time.

Proposed event types:
- `KEY_REGISTERED`
- `KEY_ACTIVATED`
- `KEY_RETIRED`
- `KEY_REVOKED`
- `KEY_COMPROMISE_DECLARED`

Each event must contain a unique event ID, key ID, event type, effective time, recorded time, actor/authority reference, approval reference, reason code, and resulting registry version. Events are append-only; no update/delete path is exposed. Corrections are new events, never edits to historical events.

A key may be activated only after public-key fingerprint validation, proof-of-possession or equivalent controlled enrollment, and authorized approval. Rotation registers and activates the replacement before retiring the previous key, with an explicit overlap interval. Revocation and compromise declaration are distinct events.

## 4. Historical trust semantics

- `ACTIVE`: key is authorized at the evaluated trusted time.
- `RETIRED`: key is no longer used for new signatures; earlier signatures may remain valid if their time is independently established within the authorized interval.
- `REVOKED`: key is no longer trusted for new signatures. Historical validity depends on the reason and effective time.
- `COMPROMISED`: signatures at or after the compromise-effective time are invalid. If trusted time cannot establish whether signing preceded compromise, verification is `INDETERMINATE`.
- Unknown key, missing registry, conflicting events, version gaps, or unavailable history produce `INDETERMINATE`, never optimistic `VALID`.

The registry must not infer trusted signing time from the receipt itself. The verifier's independent timestamp evidence must cover the digest of the complete canonical envelope, including signature.

## 5. Authorization and audit

Lifecycle writes require:
1. authenticated non-public operator identity;
2. explicit privileged role and tenant/authority scope;
3. human approval for activation, retirement, revocation, and compromise declarations;
4. immutable audit event with actor, approval reference, reason, timestamp, and registry version;
5. idempotency key to prevent duplicate lifecycle commands.

Read-only public-key lookup may be exposed to the verifier, but lifecycle administration must remain internal. Responses disclose only public key material and the minimum status needed for verification.

## 6. Required tests before implementation acceptance

- Unknown key returns `INDETERMINATE`.
- Public key lookup never returns private material.
- Duplicate key ID and duplicate event ID are rejected.
- Concurrent activation/rotation produces one ordered registry version.
- Retired key verifies historical receipt only with trusted time in its valid interval.
- Compromise effective before signing returns `INVALID`.
- Ambiguous compromise timing returns `INDETERMINATE`.
- Missing registry, corrupted event history, version gaps, and storage outage fail closed.
- Unauthorized lifecycle writes and missing human approval are rejected.
- Append-only enforcement rejects update/delete attempts.
- Tenant/authority disclosure boundaries are tested.
- Restart persistence and concurrent mutation tests run against local Miniflare SQLite, not only an in-memory fake.

## 7. Release gates and sequence

1. Complete the current main Cloudflare CI run, including the AUPC Miniflare restart test and existing D1 local-only rehearsals.
2. Independently confirm the required Health Check / SAFETY operational gate before any runtime integration.
3. Review and approve this storage boundary against the existing AUPC verifier design in PR #101.
4. Implement the registry in an isolated branch with no production secrets or key material.
5. Add local Miniflare tests and verifier contract tests.
6. Review security, authorization, event immutability, and historical-time semantics.
7. Prepare deployment configuration separately. No binding, secret, Cloudflare resource, or production deployment changes without explicit approval.

## 8. Explicit non-claims

This design does not claim that key rotation or revocation is operational, that any production key is registered, that receipts are independently verifiable end-to-end, or that ASTON has third-party certification. A valid signature establishes integrity and key possession, not the truth of the represented external operation.
