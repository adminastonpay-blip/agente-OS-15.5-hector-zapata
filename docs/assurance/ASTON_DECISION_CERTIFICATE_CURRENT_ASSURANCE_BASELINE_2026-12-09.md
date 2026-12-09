# ASTON DecisionCertificate — Current Assurance Baseline

**Review date:** 2026-12-09  
**Scope:** Read-only reconciliation of the DecisionCertificate issuer, independent verifier, trust adapter, tests, and prior Q0 findings.  
**Change type:** Documentation only.  
**Runtime status:** No production signing or verification composition is enabled by this document.

## 1. Executive result

The current source is stronger than the earlier Q0 characterization in one important respect: new DecisionCertificate issuance now fails closed when signing fails. It no longer persists a newly issued certificate without a signature.

However, the current issuer still creates an ephemeral signing identity for each certificate. The certificate does not carry a durable issuer/key identity that can be resolved through the independent trust registry. The independent verifier and issuer-scoped trust adapter exist, but the reviewed source does not establish that the production issuer, durable key custody, trust registry, trusted timestamp provider, and verifier are composed into one operational issuance/verification path.

Therefore:

- New issuance rejects signer failure.
- A certificate signature is not, by itself, proof of a durable trusted issuer.
- Existing independent verification returns a trusted result only when the certificate is anchored to an issuer-scoped trusted key and independently verified timestamp evidence.
- The adapter is dependency-injected and does not itself provision keys, access a registry, call a timestamp service, or wire a Worker route.
- No claim of production-ready DecisionCertificate trust or end-to-end independent verification is made.

## 2. Current source behavior

### 2.1 Issuance — `src/provenance/certificate.ts`

The current `issueCertificate()` implementation:

1. Builds the decision record and hashes its evidence/context.
2. Calls `generateAgentIdentity()` to create a signing identity.
3. Sets `sig_alg`, canonicalizes the certificate fields, and signs the canonical payload.
4. Rejects an algorithm mismatch between the generated identity and returned signature.
5. Throws if signing fails or if signature/algorithm fields are absent.
6. Calls persistence only after those checks pass.

The catch path now throws `DecisionCertificate signing failed; unsigned issuance is denied`. The existing characterization test asserts that a signer failure rejects issuance and causes zero persistence writes.

**Remaining limitation:** the generated key pair is ephemeral. The current certificate issuance shape does not add `issuer_id` or `key_id` to the signed certificate, and does not persist a corresponding public key/trust record. The current issuer therefore cannot be assumed to produce certificates that the issuer-scoped independent verifier can resolve.

### 2.2 Independent verifier — `src/provenance/decision-certificate-verifier.ts`

The verifier is a separate, read-only trust decision component. Its contract supports issuer/key lookup and independently verified timestamp evidence. The tests cover, among other cases:

- Valid Ed25519 signature anchored to a trusted key and timestamp.
- Modified signed fields.
- Historical unsigned certificates.
- Missing key or issuer identity.
- Tenant mismatch.
- Unsupported algorithms.
- Missing timestamp evidence.
- Revoked keys and unavailable trust registry.

A valid signature alone is insufficient: the verifier also needs the correct tenant, issuer-scoped key record, key lifecycle validity, and timestamp evidence.

### 2.3 Trust adapter — `src/provenance/decision-certificate-trust-adapter.ts`

The adapter added in PR #238 forwards `issuer_id` and `key_id` together to the injected key resolver. It computes the digest of the exact canonical certificate and accepts timestamp evidence only when it is marked verified and matches that digest.

The adapter is deliberately dependency-injected. It does not create a concrete registry client, timestamp authority client, key store, Worker binding, or route composition. Missing, malformed, mismatched, or unavailable timestamp evidence fails closed.

## 3. Current assurance classification

| Area | Current evidence | Classification |
|---|---|---|
| New DecisionCertificate issuance | Signing failure rejects issuance before persistence | Fail-closed behavior implemented; test exists |
| Issuer key lifecycle | Current issuer creates ephemeral identity; no durable issuer/key reference is attached | Not established |
| Independent signature verifier | Separate verifier with issuer/key, tenant, validity, revocation, and timestamp checks | Implemented as a component; not proof of production wiring |
| Issuer-scoped trust adapter | Adapter and focused tests merged in PR #238 | Implemented as an injected adapter; concrete dependencies not established |
| Production issuance-to-verification composition | No reviewed runtime composition connecting durable signer, registry, timestamp provider, issuer, and verifier | Not established |
| Historical certificate compatibility | Legacy/missing trust data is classified as unverified or indeterminate rather than trusted | Preserve; do not rewrite history |
| AUPC Ed25519 assurance path | Separate existing assurance contract | Preserve unchanged |

## 4. Test evidence and limits

Located tests:

- `tests/provenance-certificate-characterization.test.mts`: rejects unsigned issuance on signer failure and checks tenant-scoped retrieval query parameters.
- `tests/decision-certificate-verifier.test.mts`: exercises independent verifier outcomes, including signature, tenant, issuer/key, revocation, and timestamp conditions.
- `tests/decision-certificate-trust-adapter.test.mts`: exercises issuer/key forwarding and fail-closed timestamp adaptation.

These are source-level test inventory statements. This documentation task did not execute the test suite, and no test-pass claim is made here. CI run evidence must be checked separately against the exact current PR/head commit.

## 5. Required next engineering gate

Before claiming durable DecisionCertificate assurance, a separately reviewed implementation must establish all of the following:

1. A durable signer identity with stable `issuer_id` and `key_id`.
2. A tenant- and issuer-scoped public-key registry with validity, rotation, revocation, and compromise handling.
3. A signing contract that binds the exact certificate fields and explicit algorithm profile.
4. An independent timestamp evidence provider bound to the exact canonical certificate digest and issuance time.
5. A runtime composition that connects issuer, key resolver, timestamp verifier, adapter, and independent verifier without trusting certificate self-claims.
6. Tests for key rotation, revocation, unknown issuer/key, tenant isolation, timestamp mismatch, signer outage, registry outage, and historical fixtures.
7. Explicit confirmation that no changes were made to historical AUPC Ed25519 verification or existing Control Gate/SafetyInterlock behavior.

Until that gate is met, the correct status is **component-level capability present; durable production trust chain not established**.

## 6. Preservation and scope

This review makes no changes to:

- ASTON OS 15.5 runtime behavior or architecture;
- AUPC, historical Ed25519 receipts, Control Gate, or SafetyInterlock;
- schemas, databases, keys, secrets, Cloudflare bindings, or Worker configuration;
- quantum/PQC lab behavior or production cryptography;
- staging or production deployments.

PR #235 remains separate and untouched. This document does not resolve, rebase, merge, or depend on it.

## 7. Decision

Keep the current fail-closed issuance behavior. Do not describe ephemeral signatures as independently trusted certificates. Keep the verifier and adapter isolated until durable issuer/key lifecycle and trusted timestamp dependencies are available and reviewed.

**Status: documentation baseline updated; runtime integration remains a separate gated task.**
