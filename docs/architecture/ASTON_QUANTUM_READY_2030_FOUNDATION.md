# ASTON Quantum-Ready 2030 — Foundation Architecture

**Document type:** Additive architecture and engineering specification  
**Status:** Initial foundation proposal; review required before runtime implementation  
**Baseline:** ASTON OS 15.5 on `main`; Sovereign Master Architecture 2030; P1 Local closure  
**Compatibility:** No migration, rewrite, replacement, production binding change, or alteration of existing Ed25519 receipt verification. Existing receipts remain verifiable.  
**Scope:** Post-quantum cryptographic readiness and future quantum-computing interoperability. This document does not claim quantum-computing capability or post-quantum protection is implemented.

## 1. Executive decision

Establish a versioned, provider-neutral cryptographic agility layer so ASTON can adopt standardized post-quantum algorithms without breaking existing tenants, receipts, integrations, offline packages, or ASTON OS 15.5 operations.

The target is **quantum-ready by design**, not a claim that ASTON is a quantum computer, quantum network, or already quantum-safe product.

Two separate workstreams must not be conflated:

1. **Post-quantum cryptography (PQC):** algorithms intended to resist attacks from cryptographically relevant quantum computers.
2. **Quantum-computing interoperability:** optional future adapters for authorized external quantum-computing services or hybrid classical/quantum research workflows. This is not required for ASTON's core governance or security operation.

## 2. Repository baseline observed

Read-only inspection found both a legacy Ed25519 assurance path and an existing, incomplete PQC prototype:

- `src/core/aupc-verifier.ts` defines `AupcPublicKeyRecord.algorithm` as `"Ed25519"` and accepts AUPC envelopes whose `algorithm` is `"Ed25519"`.
- `src/core/aupc-trust-bundle.ts`, `src/core/attestation.ts`, `src/core/signature-adapter.ts`, and the current AUPC/approver flows are Ed25519-specific.
- `src/crypto/pq.ts` contains WebCrypto calls for ML-DSA-65 and ML-KEM-768, but also silently falls back to ECDSA-P-256 when ML-DSA signing is unavailable. It creates agent keys in-memory and does not implement durable identity/key lifecycle or a corresponding ML-KEM decapsulation workflow.
- `src/extraction/certificate.ts` attempts ML-DSA-44 by generating a fresh extractable key pair per certificate, but returns only a signature and algorithm label, not a verifiable public-key/key identifier. If that attempt fails, it falls back to HMAC-SHA-256 and uses the static string `default-dev-secret` when `PII_HMAC_SECRET` is absent. HMAC is a shared-secret MAC, not a public-key digital signature. The current implementation therefore must not be represented as a durable, independently verifiable PQC certificate.
- `src/routes/sovereign.ts` exposes PQ probe, identity-generation, and signing endpoints. Their effective authorization and rate limits require a separate route-level verification; this audit does not assume those routes are public or protected.
- `wrangler.toml` currently declares `nodejs_compat` but not the `webcrypto_modern_algorithms` compatibility flag mentioned by `src/crypto/pq.ts`. The deployed runtime's actual algorithm support has not been probed in this audit.
- The inspected `package.json` does not declare a dedicated PQC provider dependency. The prototype relies on runtime WebCrypto algorithm identifiers and runtime extensions.
- No ML-DSA or ML-KEM conformance test suite, known-answer vectors, independent verifier path, or PQC-specific CI workflow was located in the targeted searches.

These findings are source-level observations, not a full SBOM, exhaustive code search, runtime probe, penetration test, or deployment inspection. See `ASTON_QUANTUM_READY_2030_Q0_CRYPTO_INVENTORY.md` for the initial gap register.

## 3. Standards baseline

Use the finalized NIST standards as the initial algorithm baseline:

| Standard | Algorithm | Intended function in ASTON |
|---|---|---|
| FIPS 203 | ML-KEM | Key establishment for future secure channels and protected key exchange; not a digital signature |
| FIPS 204 | ML-DSA | Primary candidate for post-quantum signatures on receipts, permits, trust bundles, and signed metadata |
| FIPS 205 | SLH-DSA | Alternative hash-based post-quantum signature profile for selected high-assurance use cases, subject to performance and size testing |

Parameter-set selection is a separate engineering and threat-model decision. Do not hard-code a universal parameter set in this architecture document.

NIST IR 8547 (October 2026) is a current transition reference and should be rechecked at each implementation gate, including errata and updates. The FIPS 203 publication carries a NIST planning note about an identified issue and a future correction; implementation must review current errata before selecting a production profile.

References:
- NIST FIPS 203: https://csrc.nist.gov/pubs/fips/203/final
- NIST FIPS 204: https://csrc.nist.gov/pubs/fips/204/final
- NIST FIPS 205: https://csrc.nist.gov/pubs/fips/205/final
- NIST IR 8547: https://csrc.nist.gov/pubs/ir/8547/final
- NIST PQC project: https://csrc.nist.gov/projects/post-quantum-cryptography

## 4. Target architecture

### 4.1 Cryptographic Agility Registry

Introduce a logical registry/contract (not a production service or database migration in this phase) that describes:

- algorithm identifier and exact standard/profile;
- key purpose: receipt signing, trust-bundle root, transport key establishment, software/firmware signing;
- key identifier, issuer, tenant/jurisdiction scope;
- public-key encoding and signature encoding;
- activation, validity, retirement, revocation, and compromise-effective timestamps;
- implementation/provider identifier and version;
- policy for accepted legacy algorithms and transition windows.

Algorithm identifiers must be explicit and versioned. Never infer an algorithm from key length or silently downgrade when an algorithm is unsupported.

### 4.2 Provider interface

Define a narrow provider-neutral contract for:
- `sign(algorithm, keyRef, canonicalMessage)`;
- `verify(algorithm, publicKeyRecord, canonicalMessage, signature)`;
- `encapsulate(algorithm, recipientPublicKey)`;
- `decapsulate(algorithm, privateKeyRef, ciphertext)`.

The contract must distinguish signing from key establishment. ML-KEM must never be treated as a signature algorithm. Private keys must remain behind an approved KMS/HSM or isolated signer boundary; they must not be exposed to Workers, browser clients, logs, receipts, or test artifacts.

The initial implementation must use a vetted, maintained cryptographic provider with published conformance evidence. No custom cryptographic primitives, hand-rolled lattice code, or unreviewed WebAssembly implementation.

### 4.3 AUPC versioned envelope

Preserve all existing Ed25519 AUPC envelopes and verification behavior.

For a future schema version, define an explicit algorithm suite and key metadata, including:
- signature algorithm/profile;
- key ID and issuer;
- canonicalization profile and domain separation;
- payload digest algorithm;
- signature encoding;
- trust-registry version and verification policy identifier.

A future hybrid signature profile may carry two independently verifiable signatures over the same canonical, domain-separated message: one legacy signature and one PQC signature. Acceptance policy must be explicit (e.g. both required during a migration phase); never silently treat either signature as sufficient. Hybrid composition must receive cryptographic review and interoperability testing before adoption.

Legacy Ed25519 verification remains available for historical receipts under the historical trust and timestamp rules. Do not re-sign old receipts or rewrite stored evidence.

### 4.4 Trust registry and offline verification

Extend trust records through versioned schemas rather than changing the existing `Ed25519` type in place. The verifier must:
- resolve public keys from independently governed trust roots;
- validate registry history, version, rollback protection, key status and validity at trusted time;
- reject unknown algorithms and malformed encodings safely;
- return `INDETERMINATE` when trust or timestamp dependencies are unavailable;
- support offline verification with pinned roots and anti-rollback state;
- preserve historical verification of existing Ed25519 receipts.

### 4.5 Transport and confidentiality

ML-KEM is for key establishment, not data encryption or signing. Use it only through a reviewed protocol/provider integration that derives symmetric session keys using an approved KDF and authenticated protocol context.

Inventory TLS, service bindings, external APIs, backup encryption, stored secrets, and any long-lived confidential data. Prioritize data with long confidentiality lifetimes (“harvest now, decrypt later”). Do not invent a bespoke network protocol.

### 4.6 Quantum-computing adapter boundary

Future quantum-computing providers, if ever integrated, must be external optional compute adapters. They must not:
- become a root of trust;
- issue ASTON identity, permissions, approvals, or signing keys;
- bypass Control Gate or SafetyInterlock;
- receive sensitive data without explicit data classification, minimization, legal basis, and tenant approval.

Classical policy evaluation, action authorization, audit, and safe fallback remain operational if every quantum service is unavailable.

## 5. Migration principles

1. Inventory cryptographic use before changing any code.
2. Classify by purpose, exposure, data lifetime, and consequence.
3. Preserve historical Ed25519 receipts and existing API contracts.
4. Add new versioned interfaces in isolated modules.
5. Test algorithm negotiation against downgrade and unknown-algorithm attacks.
6. Use hybrid modes only where justified by current standards guidance and interoperability needs.
7. Require key lifecycle, recovery, revocation, and compromise exercises before production.
8. No production key generation, import, rotation, or deployment in local test work.
9. No algorithm is declared quantum-safe solely because a library advertises support; verify implementation provenance and conformance.

## 6. Threat model and mandatory negative tests

The design and implementation must cover:
- algorithm downgrade or substitution;
- unknown, deprecated, or disallowed algorithm IDs;
- cross-tenant and cross-jurisdiction key resolution;
- key ID collision and issuer confusion;
- malformed, truncated, oversized, or non-canonical key/signature encodings;
- replay, duplicate receipt, and signature-context confusion;
- trust-bundle rollback, equivocation, and unpinned root;
- expired, retired, revoked, or compromised keys;
- missing/untrusted timestamps and stale trust data;
- provider outage, timeout, partial response, and recovery;
- legacy receipt compatibility;
- hybrid signature policy bypass (one signature missing or invalid);
- KEM decapsulation failure and session-key context mismatch;
- performance and denial-of-service risks from large PQC keys/signatures.

Fail closed for authorization and trust decisions. Return explicit `INVALID` or `INDETERMINATE`; do not translate missing PQC support into legacy acceptance.

## 7. Delivery gates

### Q0 — Cryptographic inventory (next)
Deliver:
- source-level inventory of signing, verification, hashing, KDF, TLS, key storage, key registry, trust roots, timestamp and offline package flows;
- dependency/SBOM inventory and runtime support review;
- data-lifetime and threat prioritization;
- map of all Ed25519 schemas and compatibility tests.

Exit: every cryptographic use has an owner, purpose, algorithm, key boundary, source path, tests, and status.

### Q1 — Agility contracts and schemas
Deliver versioned interfaces, algorithm registry metadata, AUPC envelope proposal, trust-record proposal, compatibility and downgrade tests. No production signing.

Exit: legacy tests remain unchanged and new schema tests pass in isolation.

### Q2 — PQC provider proof
Deliver an isolated local proof using a vetted implementation of ML-DSA and ML-KEM; evaluate SLH-DSA as a second signature profile. Test known-answer vectors, interoperability, malformed inputs, performance, memory, and provider failure.

Exit: reproducible local evidence; no production keys or bindings.

### Q3 — Hybrid AUPC prototype
Deliver test-only dual-signature envelope and independent verifier, legacy receipt compatibility, trust lifecycle, offline verification, and anti-rollback tests.

Exit: explicit policy, independent verification, and full negative matrix pass.

### Q4 — Staging readiness
Deliver KMS/HSM architecture, provider support confirmation for deployed runtime, key ceremonies, operational runbooks, incident recovery, SBOM, external cryptographic review, and isolated remote staging plan.

Exit: separate security approval and explicit deployment authorization.

### Q5 — Production migration
Separate project and approval only. Gradual tenant-by-tenant migration, monitoring, rollback, historical verification, and formal deprecation policy. No blanket cutover.

## 8. Compatibility and non-regression rules

- ASTON OS 15.5 remains the source of truth.
- No migration to `aston-sovereign-core`.
- No replacement of existing Ed25519 receipt or trust-bundle code in the foundation phase.
- No edits to production bindings, `wrangler.toml`, live D1/DO resources, secrets, payment paths, or Shopify themes.
- No Stripe, USDC, wallet, custody, blockchain transaction, or production side-effect integration in this workstream.
- Existing tests must continue to pass; new PQC tests run in isolated paths.
- Every PR must identify files changed, commands executed, exact results, and what was not tested.
- Documentation, local proof, CI, remote staging, and production status must be reported separately.

## 9. Definition of “ASTON Quantum-Ready”

ASTON may claim “Quantum-Ready Architecture” only after Q0 and Q1 are reviewed and the compatibility contracts exist. It may claim “PQC-enabled” only for a named component and algorithm profile after Q2/Q3 evidence. It may claim “PQC-protected in production” only after Q4/Q5, approved key custody, runtime support, independent review, and production evidence.

No claim of quantum supremacy, quantum computing, unbreakability, or immunity to all future attacks is permitted.

## 10. Immediate next action

Run Q0 as a read-only repository audit. Publish an evidence-backed inventory and gap register. Do not implement or modify runtime cryptography until Q0 is complete and reviewed.
