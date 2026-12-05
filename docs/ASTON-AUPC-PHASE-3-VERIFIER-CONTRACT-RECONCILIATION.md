# AUPC Phase 3 — Verifier Contract Reconciliation

**Status:** isolated preparation; contract review only. No runtime implementation is included.
**Base:** `main` at `671073c7f14b1a76f0109d3054fd94dfd4018342`.
**Scope:** reconcile the proposed append-only key lifecycle with the existing read-only AUPC verifier.
**Safety:** no production bindings, secrets, key material, migrations, D1/DO resources, Worker configuration, deployment, or production requests.

## 1. Verified baseline

- The AUPC receipt store is a SQLite Durable Object with tenant-scoped uniqueness and immutable receipt rows.
- The independent verifier accepts an injected read-only resolver and returns `VALID`, `INVALID`, or `INDETERMINATE`.
- The verifier currently consumes `AupcPublicKeyRecord` with `key_id`, `algorithm`, `public_key_raw_b64url`, `status` (`active | retired | revoked`), `valid_from`, `valid_until`, and `compromise_effective_at`.
- A trusted timestamp must be independently validated and bind the digest of the complete canonical envelope, including its signature.
- The verifier does not currently consume registry events or a registry version.
- The proposed Phase 3 registry is not implemented and no production key registry is configured.

## 2. Required boundary

The registry adapter must be the only component that converts an append-only event history into a verifier-facing public-key record.

```
append-only lifecycle events
          |
          v
deterministic history validation + projection
          |
          v
AupcPublicKeyRecord (public material only)
          |
          v
existing read-only verifyAupcReceipt resolver
```

The verifier must never accept a caller-supplied public key as a trust anchor. The adapter must not return private key material under any field, error, log, or response path.

## 3. Projection contract

For each `key_id`, the adapter must:

1. Load the complete authoritative event history for that key and its authority scope.
2. Validate unique event IDs, strictly ordered registry versions, valid event transitions, canonical timestamps, and required actor/approval references.
3. Reject duplicate, missing, conflicting, out-of-order, or malformed history as unavailable/ambiguous trust state.
4. Derive the public-key record deterministically from the event sequence; never trust a cached status without its corresponding registry version.
5. Return only the public Ed25519 key and the minimum lifecycle metadata required by the verifier.
6. Preserve the distinction between ordinary retirement/revocation and a cryptographic compromise declaration.

The projection is read-only. Lifecycle commands are a separate privileged boundary and are not part of this preparation.

## 4. Verifier compatibility gap to resolve before runtime work

The current verifier uses `compromise_effective_at` as the only time boundary for a key whose status is `revoked`. The lifecycle design distinguishes ordinary revocation from compromise, but the current verifier record has no independent `revoked_at` field and no registry version/history metadata.

Do not map every `KEY_REVOKED` event to `compromise_effective_at`. That would incorrectly treat routine revocation as a compromise event and erase the distinction needed for historical verification.

Before implementing the registry, agree on one of these explicit contracts:

- **Preferred additive contract:** extend the verifier record with `revoked_at` and `compromise_effective_at` as separate nullable timestamps, plus a registry version or equivalent integrity marker. Define ordinary revocation as disallowing signatures at/after its effective time while allowing independently timestamped signatures before it, unless a compromise event invalidates that interval.
- **Alternative contract:** keep the current verifier shape only if the registry projection can prove that `status=revoked` always means compromise semantics. This is not compatible with the current design's separate `KEY_REVOKED` and `KEY_COMPROMISE_DECLARED` events and is therefore not recommended.

Any interface extension must be additive and covered by regression tests for existing verifier callers.

## 5. Historical decision table

| Evidence at trusted signing time | Expected result |
|---|---|
| Unknown key or unavailable registry | `INDETERMINATE` |
| Active key inside its authorized interval | Continue signature verification |
| Retired key, trusted time before retirement boundary and within validity | Continue signature verification |
| Ordinary revocation effective at/before trusted signing time | `INVALID` |
| Ordinary revocation effective after trusted signing time | Continue historical signature verification, subject to all other checks |
| Compromise effective at/before trusted signing time | `INVALID` |
| Compromise timing missing, conflicting, or ambiguous | `INDETERMINATE` |
| Missing event, duplicate version, corrupt history, or authority-scope mismatch | `INDETERMINATE` |
| Trusted timestamp absent, invalid, or not bound to the complete envelope digest | `INDETERMINATE` |

A receipt's `signed_at` value is not trusted time. No path may return `VALID` when the registry or independent timestamp evidence is unavailable.

## 6. Acceptance tests required for implementation

### Projection and event history
- Registration followed by activation produces one deterministic public-key projection.
- Duplicate key IDs and event IDs are rejected.
- Registry versions are strictly ordered; concurrent writes cannot create two events at one version.
- Invalid transitions (activation before registration, repeated terminal transition, mutation of historical events) are rejected.
- Event history survives Miniflare SQLite Durable Object restart.
- Corrupt rows, missing versions, duplicate versions, or unavailable storage produce `INDETERMINATE`.

### Historical lifecycle
- Rotation activates the replacement and retires the prior key with an explicit overlap boundary.
- Retired key verifies a receipt only when independent trusted time falls within its historical validity interval.
- Ordinary revocation and compromise declaration produce different verifier decisions.
- A compromise effective before/at trusted signing time returns `INVALID`.
- Ambiguous compromise time returns `INDETERMINATE`.
- Caller-controlled `signed_at` cannot override trusted timestamp evidence.

### Authorization, privacy, and isolation
- Lifecycle writes reject anonymous, public, wrong-tenant, and insufficiently privileged callers.
- Activation, retirement, revocation, and compromise declaration require human approval tied to the exact command digest.
- Idempotency prevents duplicate lifecycle events.
- Public lookup never returns private material or unrelated tenant metadata.
- Append-only storage rejects update/delete attempts.
- Restart, concurrency, tenant/authority isolation, and fail-closed behavior run against local Miniflare SQLite, not only a fake SQL harness.

### Verifier regression
- Existing `VALID` / `INVALID` / `INDETERMINATE` behavior remains stable for unchanged records.
- New lifecycle fields are validated strictly.
- No unknown or malformed registry state can be coerced into `VALID`.
- The timestamp digest covers the entire canonical envelope including the signature.

## 7. Release gates and execution sequence

1. Cloudflare CI for PR #121 and the post-merge `main` push workflows must be successful.
2. The Health Check / SAFETY operational gate must be independently confirmed by an authorized, authenticated process. An unauthenticated `authentication_required` response is not proof of health or failure.
3. Review this contract against the existing verifier and the open PR #101 design. Do not merge the older D1 proposal or introduce D1 migrations by implication.
4. Implement only in an isolated branch, with synthetic test keys and local Miniflare SQLite.
5. Run focused verifier tests, registry tests, typecheck, and the repository's relevant CI workflows.
6. Conduct a security review of authorization, event ordering, historical-time semantics, tenant isolation, and append-only enforcement.
7. Treat bindings, secrets, production resources, and deployment as a separate future approval gate.

## 8. Explicit non-claims

This document does not implement a key registry, activate or revoke a key, establish production trust, prove Health Check / SAFETY readiness, or certify end-to-end production AUPC verification.
