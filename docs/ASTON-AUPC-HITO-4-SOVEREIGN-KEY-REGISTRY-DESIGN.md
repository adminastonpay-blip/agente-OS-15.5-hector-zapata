# Hito 4 — Sovereign Key Registry Design

**Status:** design-only proposal; no runtime code, storage schema, binding, secret, key operation, migration, Cloudflare resource, or deployment is included.
**Baseline:** ASTON OS 15.5 `main` after the merge of PR #128. The independent verifier SDK adapter and `POST /v1/proof/verify` route exist in source; the trust-service bindings are optional and no production registry is configured.
**Compatibility:** build on the existing `AUPC_TRUST_REGISTRY` service-binding contract and SQLite Durable Object approach. Do not introduce a D1 migration or alter the currently working receipt store.
**Purpose:** define the authoritative public-key lifecycle, historical trust projection, and independently verifiable trust-bundle distribution required by AUPC regulators.

## 1. Executive decision

Implement the registry as a dedicated, isolated authority boundary behind the existing `AUPC_TRUST_REGISTRY` binding. The registry owns public key enrollment and lifecycle history; it does not generate, import, store, or use AUPC private signing keys.

The registry must make three distinct things verifiable:

1. **Key identity:** which public key belongs to which issuer/authority scope.
2. **Lifecycle history:** when that key was registered, activated, retired, ordinarily revoked, or declared compromised, including both effective time and recorded time.
3. **Registry integrity:** that a regulator's trust snapshot is authentic, versioned, complete, and linked to a separately pinned trust root.

No registry lookup may return `VALID` from a missing, conflicting, stale, or incomplete history. The only safe outcomes are a deterministic public-key projection or an explicit unavailable/ambiguous result that the verifier maps to `INDETERMINATE`.

## 2. Existing baseline and compatibility gaps

Verified repository interfaces:

- `src/core/attestation.ts` signs canonical Ed25519 envelopes and uses `key_id`; private PKCS#8 material is passed to the signing function at runtime.
- `src/routes/proof.ts` currently reads `AUPC_SIGNING_KEY_PKCS8_B64URL` and `AUPC_KEY_ID` to issue receipts.
- `src/core/aupc-verifier.ts` consumes `AupcPublicKeyRecord` and validates the signature against an injected public-key resolver and independently trusted timestamp.
- `src/types.ts` already declares optional `AUPC_TRUST_REGISTRY?: Fetcher`; PR #128's verifier route calls the private `/v1/keys/resolve` contract through that binding.
- `docs/ASTON-AUPC-PHASE-3-KEY-AUTHORITY-DESIGN.md` and `docs/ASTON-AUPC-PHASE-3-VERIFIER-CONTRACT-RECONCILIATION.md` already define append-only events and historical projection. This Hito 4 document consolidates those decisions against the post-PR-128 implementation rather than creating a second registry architecture.

**Required verifier contract correction before runtime implementation:** the current `AupcPublicKeyRecord` has `revoked_at` and `compromise_effective_at`, but the current verifier's historical decision logic uses `compromise_effective_at` for a revoked key and does not yet enforce ordinary `revoked_at` as a separate historical boundary. Do not map routine revocation into compromise. Extend the verifier contract additively and add regression tests before connecting a real registry.

## 3. Authority and component boundaries

```text
Private ASTON issuer / signing service
  - Control Gate + SafetyInterlock + private policy/orchestration
  - protected private-key custody (PKCS#8 / approved KMS or HSM boundary)
  - emits signed AUPC envelope with immutable key_id
                  |
                  | public envelope only
                  v
Sovereign Key Registry (separate authority service)
  - public-key enrollment and lifecycle events
  - append-only SQLite-backed event journal
  - deterministic historical projection
  - signed/versioned trust-bundle snapshots
                  |
          +-------+---------+
          |                 |
          v                 v
AUPC_TRUST_REGISTRY    regulator's offline
service binding        trust-bundle verifier
          |                 |
          +--------+--------+
                   v
          Independent Regulator SDK
          - verifies signature
          - checks key state at trusted time
          - checks envelope timestamp proof
```

The hosted ASTON verifier remains a convenience adapter. A regulator's independent verifier must be able to validate a published trust bundle using a root pinned out-of-band, without authenticating to the ASTON issuer or obtaining its credentials.

### Explicit separation

- Registry stores **public** Ed25519 key bytes and metadata only.
- Signing private keys never enter the registry, its SQLite database, backups, logs, bundles, route payloads, or tests except synthetic ephemeral test keys.
- Registry cannot sign AUPC receipts and cannot invoke Control Gate or SafetyInterlock.
- Issuer cannot rewrite registry history or self-approve its own key lifecycle events.
- Public lookup is read-only. Lifecycle administration is a separate authenticated, approval-gated interface.
- Registry trust-root signing is separate from AUPC receipt signing. Never trust a registry bundle merely because it is signed by the same mutable AUPC key whose status is being resolved.

## 4. Data model — logical, not yet a migration

### 4.1 Key identity

Each key identity is scoped by `registry_id` and `issuer_id`; `key_id` is immutable and unique within that scope. The initial supported algorithm remains Ed25519. Algorithm agility is a future versioned extension, not an implicit algorithm downgrade.

Logical fields:

| Field | Purpose |
|---|---|
| `registry_id` | Registry authority namespace |
| `issuer_id` | Issuer identity authorized to sign AUPC receipts |
| `key_id` | Immutable key identifier embedded in the receipt |
| `algorithm` | `Ed25519` for the initial profile |
| `public_key_raw_b64url` | Raw 32-byte public key only |
| `fingerprint_sha256` | Fingerprint of canonical public-key bytes and algorithm |
| `registered_version` | Registry sequence at enrollment |
| `current_projection_version` | Version from which the read projection was derived |

Never use a key ID alone as proof of authority. The receipt issuer identity and registry scope must match the authority pinned by the verifier.

### 4.2 Append-only lifecycle events

Required event types:

- `KEY_REGISTERED`
- `KEY_ACTIVATED`
- `KEY_ROTATED_IN` / `KEY_RETIRED`
- `KEY_REVOKED` (ordinary revocation)
- `KEY_COMPROMISE_DECLARED` (security compromise)
- `KEY_SUSPENDED` / `KEY_REINSTATED` only if a future policy explicitly supports reversible suspension; do not add by default.

Each event contains:

- unique `event_id`, `registry_id`, `issuer_id`, `key_id`, event type and schema version;
- strictly increasing registry version and previous-event hash;
- effective UTC time and recorded UTC time (both retained; never conflated);
- authenticated actor/authority identity and role reference;
- approval record reference and digest of the exact approved command;
- reason code, bounded metadata, and optional incident reference;
- event hash over canonical event content.

No update/delete endpoint exists. Corrections are new superseding events with explicit reason and authority. The event chain is append-only and hash-linked; periodic checkpoints are signed by the separately governed registry root. Hash chaining detects alteration but does not by itself prevent a privileged storage operator from rewriting the entire chain; external checkpoint retention and root-signature verification are required for stronger tamper evidence.

### 4.3 Derived public-key projection

The registry is the only component allowed to convert lifecycle history into the verifier's public-key record. Projection must replay and validate the complete relevant history, not trust a mutable cached status by itself.

The projection includes public key bytes, algorithm, status, `valid_from`, `valid_until`, `revoked_at`, `compromise_effective_at`, and a registry version/checkpoint reference. If the existing verifier interface cannot carry the registry version, return it as separately authenticated metadata in a versioned adapter contract; do not silently drop it.

Missing event versions, duplicate IDs, broken hash links, invalid transitions, clock ambiguity, mismatched issuer scope, or missing approval evidence must yield an unavailable/ambiguous projection, never an optimistic active key.

## 5. Lifecycle state machine and historical semantics

| Event / state | New signatures | Historical receipts |
|---|---|---|
| Registered, not activated | Denied | Not valid; key not yet authorized |
| Active | Allowed within validity interval | Verify normally |
| Rotated / retired | Denied after retirement boundary | May verify before boundary with trusted timestamp |
| Ordinary revoked | Denied at/after revocation effective time | May verify before effective time if registry history and trusted timestamp prove it |
| Compromise declared | Denied immediately | Receipts at/after compromise effective time are invalid; earlier receipts may be verified only if trusted timestamp and incident policy establish the boundary |
| Ambiguous / conflicting history | Denied | `INDETERMINATE` |

**Decision rules:**

1. A receipt's `signed_at` is issuer-supplied and is not trusted time.
2. The timestamp proof must bind the SHA-256 digest of the complete canonical envelope including signature bytes.
3. Ordinary revocation and compromise are separate facts with separate effective times.
4. If `trusted_timestamp >= revoked_at`, an ordinarily revoked key is `INVALID` for that receipt.
5. If `trusted_timestamp < revoked_at`, historical signature verification may continue, subject to validity interval, signature, issuer, and timestamp checks.
6. If `trusted_timestamp >= compromise_effective_at`, the receipt is `INVALID`.
7. If compromise timing is absent or disputed and the result depends on it, return `INDETERMINATE`.
8. A retired key may verify only inside its historical authorized interval.
9. Registry outage, stale bundle beyond policy, unknown key, or incomplete history returns `INDETERMINATE`.
10. A valid signature never proves that the represented external action actually occurred.

## 6. Enrollment, rotation, and revocation workflows

### Enrollment

1. An authenticated issuer administrator submits a public key, issuer scope, intended activation time, and a controlled proof-of-possession challenge.
2. The registry validates algorithm, key length, canonical base64url encoding, fingerprint, and proof-of-possession.
3. A separate approver reviews the exact command digest; the requester cannot approve their own action.
4. Registry appends `KEY_REGISTERED`, then a separately approved `KEY_ACTIVATED` event.
5. A signed trust-bundle version is published. Only then may the issuer be configured to use that `key_id` through a separately approved secret-management procedure.

The registry does not generate or receive private key material. Proof-of-possession is a challenge signature verified with the submitted public key; it proves possession at enrollment, not identity by itself. Issuer identity must be established through the independently approved enrollment channel.

### Rotation

1. Generate the replacement key inside the approved private key-custody boundary.
2. Register and validate the replacement public key.
3. Approve activation and define an explicit overlap window.
4. Publish a trust bundle containing both keys and their validity boundaries.
5. Change the issuer's active `key_id` and secret binding only through a separately approved operational change.
6. Verify new receipts against the new key; preserve old public keys and lifecycle history for historical receipts.
7. Retire the old key at the approved boundary and publish the resulting bundle.

No automatic secret rotation or production key change is part of this design. A failed rotation must leave the previously active key unchanged and must not partially activate the replacement.

### Ordinary revocation and compromise

- Ordinary revocation: an administrative lifecycle decision that prevents future signatures after its effective time, without automatically invalidating earlier signatures.
- Compromise declaration: incident response states that private-key confidentiality may have been lost; record an independently reviewed effective time or uncertainty interval and apply conservative historical semantics.
- Emergency suspension may deny new issuance immediately while investigation proceeds, but must not be silently represented as a proven compromise.
- Every action is attributable, approved, idempotent, and externally checkpointed. Emergency authority must be explicitly defined and audited; no unauthenticated public endpoint can trigger it.

## 7. Trust bundles and regulator distribution

A trust bundle is a portable, versioned snapshot. Minimum fields:

- schema version, registry ID, issuer scope, monotonically increasing registry version;
- issue time, previous bundle digest, event-log/checkpoint digest;
- public key records and lifecycle state as of that version;
- root key ID, signature algorithm, and root signature;
- validity/freshness policy and a machine-readable revocation/compromise delta reference.

The regulator pins the registry root fingerprint through an out-of-band channel. Bundle verification checks root signature, registry/issuer scope, version monotonicity, previous-bundle linkage, event/checkpoint digest, and freshness. Rollback to an older bundle must be detected. Root rotation requires a dual-signed transition or another pre-established recovery ceremony; a bundle cannot unilaterally replace its own trust root.

Distribution may use a public read-only endpoint or static export, but each regulator should retain snapshots and checkpoints independently. Bundle distribution is not a source of trust unless the regulator has pinned the root independently.

## 8. API contracts

### Read-only lookup — existing PR #128 contract

`POST /v1/keys/resolve` remains a private service-binding request:

```json
{ "key_id": "key-id", "trust_bundle_ref": "registry-id:version" }
```

The adapter returns only public material and lifecycle projection, plus authenticated registry version/checkpoint metadata under a versioned response schema. Unknown key returns not-found/unknown; dependency failure, invalid history, or stale/conflicting projection returns unavailable so the verifier cannot return `VALID`.

### Lifecycle commands — future, privileged contract

Proposed command names: `register`, `activate`, `rotate`, `retire`, `revoke`, `declare-compromise`. These are not public routes and are not implemented by this design.

Every command requires authenticated operator identity, issuer/authority scope, role authorization, exact command digest, separate human approval, idempotency key, reason code, and audit reference. No public POST allow-list entry is permitted for lifecycle writes. Use default-deny authorization and enforce separation of duties.

## 9. Storage and consistency

Preferred first implementation: a dedicated SQLite-backed Durable Object for the registry, isolated from the existing AUPC receipt-store Durable Object. This aligns with the repository's existing DO/SQLite persistence pattern and avoids a D1 migration.

Required invariants:

- one serialized append path per registry authority;
- unique event IDs and strictly increasing registry versions;
- atomic append of event, version increment, and checkpoint metadata;
- no update/delete mutation path for lifecycle events;
- deterministic replay and projection after restart;
- idempotent command handling;
- explicit authority/issuer scoping on every read and write;
- bounded history pagination and response size;
- storage failure and history corruption fail closed.

Do not implement until the current Worker Health Check / SAFETY operational gate is independently verified and the registry design receives security review. No change to existing receipt storage is required.

## 10. Threat model and mitigations

| Threat | Required mitigation |
|---|---|
| Issuer self-registers arbitrary key | Independent identity proof, proof-of-possession, approval by separate authority |
| Private key leaks into registry | Public-key-only schema, strict allow-list serialization, secret scanning and tests |
| Event tampering or deletion | Append-only API, hash chain, signed external checkpoints, retained regulator snapshots |
| Registry rollback | Monotonic versions, previous-bundle digest, pinned root, freshness policy |
| Concurrent rotations | Serialized DO transaction, unique version, idempotency |
| Revocation/compromise conflation | Separate event types and timestamps; explicit verifier semantics |
| Cross-issuer / cross-tenant lookup | Authority-scoped keys, authenticated scope, negative isolation tests |
| Approval replay or substitution | Approval bound to exact command digest, expiry, nonce/idempotency, separation of duties |
| Registry unavailable | `INDETERMINATE`; no fallback to caller-provided key or stale untrusted cache |
| Root compromise | Offline root custody, dual control, rollover/recovery ceremony, independent checkpoint retention |

## 11. Acceptance matrix before implementation

### Data and event integrity
- registration and activation require valid transitions;
- duplicate key IDs/event IDs and version collisions are rejected;
- broken previous-event hash, missing version, malformed timestamp, or invalid actor/approval reference returns `INDETERMINATE`;
- event history survives Miniflare SQLite DO restart;
- no update/delete path exists;
- concurrent writes produce one deterministic total order.

### Lifecycle and historical verification
- rotation overlap allows both keys only inside their explicit validity windows;
- retired key verifies only historical receipts before retirement;
- ordinary revocation invalidates at/after `revoked_at`, but preserves eligible pre-revocation history;
- compromise invalidates at/after `compromise_effective_at`;
- uncertain compromise time returns `INDETERMINATE`;
- issuer-controlled `signed_at` cannot override independent timestamp proof;
- existing AUPC verifier tests remain green after additive interface changes.

### Authority, privacy, and operations
- anonymous/public and wrong-scope lifecycle writes are denied;
- requester cannot approve own lifecycle command;
- approval is tied to the exact command digest and expires;
- public lookup reveals no private key, secrets, unrelated issuer metadata, or customer evidence;
- unknown key and registry outage never return `VALID`;
- bundle signature, pinned-root validation, rollback detection, root rollover, and checkpoint verification have independent tests.

## 12. Implementation sequence and release gates

1. Review this design and the existing Phase 3 design/reconciliation documents; resolve the additive verifier record contract for `revoked_at`, `compromise_effective_at`, and registry version.
2. Implement verifier semantics and regression tests in isolation, without a live registry.
3. Implement the registry's append-only SQLite DO and deterministic projection with synthetic keys only.
4. Add lifecycle authorization, approval binding, idempotency, and adversarial tests.
5. Implement trust-bundle signing/export with an independently pinned root and checkpoint validation.
6. Run focused tests, TypeScript check, Miniflare restart/concurrency tests, security tests, and full relevant CI.
7. Conduct independent review of root custody, history integrity, historical-time semantics, and issuer/tenant isolation.
8. Only after explicit approval, plan bindings/secrets/resources and any deployment as a separate change.

No production signing key rotation, registry activation, service binding configuration, migration, Cloudflare resource change, or deployment is authorized by this design.

## 13. Non-claims

This document does not implement a Sovereign Key Registry, prove any production key is enrolled, prove private key custody is HSM-backed, establish regulator trust, or certify ASTON. It does not publish the verifier SDK or change repository visibility/licensing. A successful design review or local test is not production readiness.
