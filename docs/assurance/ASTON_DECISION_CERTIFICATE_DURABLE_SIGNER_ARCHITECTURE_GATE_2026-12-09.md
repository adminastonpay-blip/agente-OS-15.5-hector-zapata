# ASTON DecisionCertificate — Durable Signer Architecture Gate

**Date:** 2026-12-09  
**Scope:** Read-only source review and implementation gate.  
**Change type:** Documentation only; no runtime changes.

## 1. Decision

Do not wire a production signer or verifier yet. The current issuer, signer contract, and independent verifier do not share one compatible algorithm and trust-identity contract. The next implementation must be a separately reviewed, narrowly scoped change after the requirements below are accepted.

Preserve AUPC's existing Ed25519 verification and all historical verification behavior. Do not migrate repositories, replace the existing crypto helpers globally, or change Control Gate / SafetyInterlock.

## 2. Source-level blockers

### 2.1 Algorithm mismatch

The current `src/provenance/certificate.ts` calls `generateAgentIdentity()` and `signAction()` from `src/crypto/pq.ts`.

The current `src/crypto/pq.ts`:
- Prefers ML-DSA-65 when available.
- Falls back to ECDSA P-256 when ML-DSA signing is unavailable.
- Returns algorithm labels `ML-DSA-65` or `ECDSA-P-256`.

The independent verifier in `src/provenance/decision-certificate-verifier.ts` currently accepts only Ed25519 trust keys. The durable signer contract in `src/provenance/decision-certificate-signer-contract.ts` also defines Ed25519 only.

**Consequence:** newly issued ML-DSA-65/ECDSA certificates cannot be assumed to verify through the current Ed25519-only independent trust path. The existing algorithm mismatch check only ensures the returned signature label matches the generated identity label; it does not establish verifier compatibility.

### 2.2 Missing durable issuer/key identity in issuance

The current DecisionCertificate shape does not include `issuer_id` or `key_id`. The current issuer creates a signing identity during issuance rather than resolving a stable, operator-provisioned signer descriptor. A certificate therefore cannot be reliably anchored to the issuer-scoped trust resolver as currently designed.

### 2.3 Persistence result is not fail-closed

The current `persistCertificate()` catches D1 create/insert errors and continues. R2/JOURNAL persistence is also optional and catches errors. Consequently, `issueCertificate()` can return a signed certificate even when no durable persistence operation succeeded.

This is distinct from the existing fail-closed signing behavior: signer failure is rejected before persistence, but persistence failure is not propagated to the caller.

### 2.4 Runtime trust composition is absent

The signer contract and trust adapter are dependency-injected components. The reviewed `Env` does not define a DecisionCertificate signer binding, issuer-scoped key registry binding, or DecisionCertificate timestamp-verifier binding. No production route composition is established by these interfaces alone.

## 3. Required target contract

A future implementation should satisfy all of the following:

1. **Stable identity:** signer descriptor is provisioned out of band and includes validated `issuer_id`, `key_id`, and an explicitly supported algorithm.
2. **Algorithm agreement:** issuer, signer, certificate metadata, independent verifier, trust registry, and test vectors agree on the same algorithm profile. No implicit fallback between algorithms.
3. **Signed identity binding:** `issuer_id`, `key_id`, algorithm, tenant, issue time, and all decision/evidence fields are included in the exact canonical bytes that are signed.
4. **Key custody:** private keys are never generated per request, exported into logs, returned to callers, or stored in D1/R2. Use a separately reviewed protected signing boundary and operator-controlled provisioning/rotation.
5. **Trust registry:** public keys are resolved by the pair `(issuer_id, key_id)`; lifecycle metadata includes activation, retirement, revocation, and compromise-effective time.
6. **Trusted time:** verifier accepts only independently verified timestamp evidence bound to the digest of the exact canonical certificate.
7. **Persistence semantics:** issuance must not report durable success unless the required persistence policy has been satisfied. Define atomicity/retry/idempotency behavior before changing the implementation.
8. **Tenant isolation:** every retrieval and verification API serving a tenant supplies and enforces the expected tenant.
9. **Historical compatibility:** legacy certificates remain explicitly classified; AUPC Ed25519 verification is unchanged.
10. **Fail closed:** missing signer, key record, timestamp proof, persistence, or verifier dependency cannot produce a trusted/issued-success result.

## 4. Recommended staged implementation

- **Gate A — contract review:** approve one initial algorithm profile and define the key custody / registry / timestamp service boundaries.
- **Gate B — isolated signer adapter:** implement only the DecisionCertificate signer adapter behind dependency injection; no global changes to `src/crypto/pq.ts`.
- **Gate C — issuer integration:** add stable issuer/key metadata to the signed certificate and enforce exact algorithm compatibility.
- **Gate D — persistence guarantees:** make persistence outcome explicit and test failure, partial-write, retry, and duplicate issuance behavior.
- **Gate E — independent verification composition:** wire concrete registry and timestamp dependencies only after their contracts and security controls are reviewed.
- **Gate F — staging evidence:** run focused tests, full available CI, tenant-isolation tests, rotation/revocation tests, and negative-path tests. No production rollout is implied.

## 5. Explicit non-goals

This document does not:
- Implement or provision a signing key.
- Add Worker bindings, secrets, routes, database migrations, or registry clients.
- Change ML-DSA / ML-KEM lab work or claim quantum-computer execution.
- Change AUPC, Control Gate, SafetyInterlock, or historical Ed25519 verification.
- Deploy anything or authorize production changes.
- Resume or modify PR #235.

## 6. Evidence reviewed

- `src/provenance/certificate.ts`
- `src/provenance/decision-certificate-verifier.ts`
- `src/provenance/decision-certificate-trust-adapter.ts`
- `src/provenance/decision-certificate-signer-contract.ts`
- `src/crypto/pq.ts`
- `src/types.ts`
- `tests/provenance-certificate-characterization.test.mts`
- `docs/assurance/ASTON_DECISION_CERTIFICATE_CURRENT_ASSURANCE_BASELINE_2026-12-09.md`

**Validation note:** source inspection only. Tests were not run as part of this documentation change. No CI pass or deployment is claimed.
