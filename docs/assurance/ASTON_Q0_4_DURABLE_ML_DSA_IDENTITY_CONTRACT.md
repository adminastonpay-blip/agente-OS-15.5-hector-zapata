# ASTON Q0.4 — Durable ML-DSA Identity and Key Lifecycle Contract

**Status:** Draft architecture gate — review required; no runtime implementation.
**Date:** 2026-12-09
**Scope:** Stable ML-DSA-65 issuer identity, public-key registration, signer custody, lifecycle, and independent verification.
**Profile candidate:** `aston.sig.ml-dsa-65.v1`
**Compatibility:** Existing Ed25519 AUPC/DC-1 and historical records remain unchanged.

> This document is a design gate. It does not create keys, provision a KMS/HSM, alter Worker bindings, change D1/DO schemas, migrate repositories, or enable production signing.

## 1. Current source facts

The current source review establishes:

- `src/crypto/pq.ts` creates a new extractable ML-DSA-65 key pair in memory each time `generateAgentIdentity()` is called. The returned identity has no durable `issuer_id` or `key_id`.
- `src/routes/sovereign.ts` uses this helper for the crypto identity and signing demonstration endpoints.
- `src/economy/reputation.ts` signs agent passports with a newly generated key and persists the passport without a durable public-key reference.
- `src/provenance/certificate.ts` also uses the ephemeral helper, while the independent DecisionCertificate verifier and existing durable signer contract currently support Ed25519 only.
- `src/do/sovereign-key-registry.ts` is an Ed25519-specific public-key lifecycle registry. It must not be treated as an ML-DSA registry without a separately reviewed schema, validation, and verifier change.
- The isolated Q2 workerd lab proves primitive ML-DSA-65 operations. It does not prove durable key custody, production signer availability, issuer continuity, registry trust, or production deployment.

Therefore Q0.4 is not complete. Existing ephemeral signatures cannot be upgraded retrospectively to durable identities.

## 2. Target identity contract

Every durable PQ signing identity has:

- `profile_id`: exactly `aston.sig.ml-dsa-65.v1`.
- `algorithm`: exactly `ML-DSA-65`.
- `issuer_id`: stable logical issuing authority, provisioned out of band.
- `key_id`: immutable identifier for one key generation; never reused.
- `public_key`: canonical, versioned public-key encoding and SHA-256 fingerprint.
- `status`: `pending`, `active`, `retired`, `revoked`, or `compromised`.
- `valid_from`, `valid_until`, `revoked_at`, and `compromise_effective_at` lifecycle timestamps where applicable.
- Optional, explicit tenant scope / allowed-tenant policy. Tenant authorization is not inferred from a key ID and tenant identity remains part of every signed payload.

The signed payload MUST bind the profile, algorithm, issuer, key ID, tenant, actor, purpose/domain, schema version, and all application-specific claims. No verifier may infer a profile from key length or silently reinterpret an algorithm.

## 3. Key custody and signer boundary

1. Private keys are generated and retained inside an approved ML-DSA-capable KMS/HSM or separately reviewed signing service.
2. The Worker receives a narrowly scoped signing capability, never raw private-key bytes or an exportable private `CryptoKey`.
3. The registry stores public material and lifecycle events only.
4. No private key, seed, PKCS#8 blob, secret, or signing handle is written to D1, R2, logs, source control, or certificates.
5. The selected provider must demonstrate support for the exact standardized ML-DSA-65 profile, stable key handles, signature byte format, public-key export/attestation, rotation, revocation, and recovery.
6. If no approved provider supports the exact profile, issuance remains disabled. Do not substitute Ed25519, ECDSA, HMAC, ML-DSA-44, or a locally generated ephemeral key.

A Cloudflare Worker secret containing raw private-key bytes is not considered equivalent to HSM/KMS custody. Any non-HSM rehearsal must be isolated, explicitly non-production, and separately approved.

## 4. Public-key registry and lifecycle

Do not extend the current Ed25519 registry in place as part of this gate. Implement a versioned PQ registry contract or a separately named registry after review.

The registry MUST:

- Resolve keys by the pair `(issuer_id, key_id)`, not key ID alone.
- Validate `profile_id`, `algorithm`, encoding version, public-key size/format, and fingerprint.
- Reject unknown fields and any private-material-shaped fields.
- Append lifecycle events with monotonic sequence, previous-event hash, actor, independent approver, approval reference, command digest, effective time, and reason code.
- Enforce separation of duties between actor and approver.
- Enforce valid state transitions and reject reactivation of retired/revoked/compromised key IDs.
- Preserve historical public keys for verification while applying revocation and compromise effective times.
- Bind registry queries to the requested issuer and any declared tenant scope.
- Return unavailable/unknown as an indeterminate trust result, never as a valid signature.

Required lifecycle: register -> activate -> rotate (new key ID) -> retire old key; revoke or compromise declaration must be separately approved and auditable.

## 5. Signature and verification contract

The issuer and independent verifier must share frozen test vectors for:

- Exact profile and algorithm identifiers.
- Canonical serialization and UTF-8 byte encoding.
- Domain separation and purpose/context binding.
- Public-key encoding and fingerprint calculation.
- Signature encoding, length, positive verification, and tamper rejection.

A verifier returns `VALID` only after all of the following succeed: schema validation; exact profile match; issuer/key lookup from an independently authenticated registry; active/historical lifecycle evaluation at independently trusted time; tenant and purpose binding; signature verification; and any required timestamp/evidence checks.

Unknown key, registry outage, unsupported profile, missing timestamp, malformed key, signature mismatch, tenant mismatch, or ambiguous revocation state must never return `VALID`.

## 6. Coexistence and compatibility

- Existing Ed25519 AUPC verification and DC-1 behavior remain unchanged.
- ML-DSA uses a distinct versioned profile and verifier path. It is not an Ed25519 extension or silent replacement.
- Existing ephemeral ML-DSA/ECDSA demonstration artifacts remain legacy/unverifiable unless their original public key and trust evidence genuinely exist; do not invent issuer or key IDs for them.
- No historical certificate is rewritten or retroactively marked trusted.
- DecisionCertificate's current DC-1 specification is Ed25519. Enabling ML-DSA for DecisionCertificate requires a separate DC-PQ schema, signer, verifier, registry integration, and test-vector review.

## 7. Required implementation sequence

**Gate A — provider feasibility:** select and test an ML-DSA-65-capable KMS/HSM/signing service. Confirm standards revision, algorithm identifier, key custody, public-key encoding, stable key handles, signature output, availability, and operational recovery.

**Gate B — registry contract:** approve issuer/tenant scope, key encoding, lifecycle event schema, authorization model, and trust resolution semantics.

**Gate C — isolated signer adapter:** implement a dependency-injected ML-DSA signer descriptor and signing interface. No global change to `generateAgentIdentity()` and no replacement of existing Ed25519 paths.

**Gate D — PQ registry implementation:** implement and test public-key registration, activation, rotation, retirement, revocation, compromise declaration, and issuer/key lookup.

**Gate E — independent verifier:** add exact-profile verification and immutable test vectors; prove invalid/unknown/unavailable states fail closed.

**Gate F — consumer-by-consumer migration:** separately assess the crypto demo route, agent passport issuance, and DecisionCertificate. No broad search-and-replace or shared helper migration. Each consumer needs a compatibility and rollout decision.

**Gate G — staging evidence:** run unit, integration, restart/recovery, multi-tenant isolation, rotation/revocation, malformed-input, adversarial, and full CI suites. No production rollout is implied.

## 8. Blocking decisions (must be resolved before runtime code)

1. Which ML-DSA-65-capable KMS/HSM/signing provider is approved, and what evidence proves its implementation conforms to the required standardized profile?
2. Is the issuer global with explicit tenant authorization, or does each tenant receive a distinct issuer/key namespace?
3. Which independent time/transparency source is authoritative for historical key validity and compromise evaluation?
4. What public-key encoding is supported by the chosen provider and independently verifiable by the Worker runtime?
5. What is the operator-approved key recovery, rotation, emergency revocation, and compromise-notification procedure?
6. Which consumers are in scope for the first staged rollout? The crypto demo, agent passports, and DecisionCertificate must not be coupled by default.

Until these decisions are approved, no runtime signer or registry is safe to wire.

## 9. Explicit non-goals

This gate does not implement a KMS/HSM, generate or register keys, add bindings or secrets, change schemas, alter AUPC/Control Gate/SafetyInterlock, modify production, deploy Workers, or claim PQC production readiness or QPU execution.

## 10. Evidence reviewed

- `src/crypto/pq.ts`
- `src/routes/sovereign.ts`
- `src/economy/reputation.ts`
- `src/provenance/certificate.ts`
- `src/provenance/decision-certificate-verifier.ts`
- `src/provenance/decision-certificate-signer-contract.ts`
- `src/do/sovereign-key-registry.ts`
- `tests/quantum-lab/worker.ts`
- `docs/assurance/DECISION_CERTIFICATE_TECH_SPEC.md`
- `docs/assurance/ASTON_DECISION_CERTIFICATE_DURABLE_SIGNER_ARCHITECTURE_GATE_2026-12-09.md`

**Validation:** read-only source inspection. No tests were run because this change is documentation-only.
