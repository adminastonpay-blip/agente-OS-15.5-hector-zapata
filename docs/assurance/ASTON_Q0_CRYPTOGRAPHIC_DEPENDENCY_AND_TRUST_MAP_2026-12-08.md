# ASTON Q0 — Cryptographic Dependency and Trust Map

**Date:** 2026-12-08  
**Baseline commit:** `8ea3a48da0f281b19de08bf4f1be9a2393d923c1`  
**Scope:** Source-level inventory and dependency mapping; documentation only  
**Status:** Q0 OPEN — this document does not approve runtime changes

## 1. Executive finding

The repository does not have one unified cryptographic profile today. It has multiple distinct cryptographic domains with different trust purposes:

1. Ed25519-based AUPC attestations, trust bundles, mission tokens, and approver tokens.
2. RS256 verification of Cloudflare Access JWTs in the authentication boundary.
3. HMAC-SHA-256 for PII pseudonymization and a separate dormant extraction-certificate fallback.
4. An experimental ML-DSA / ML-KEM helper surface in `src/crypto/pq.ts`.
5. An isolated ML-DSA-65 / ML-KEM-768 laboratory under `tests/quantum-lab`.

These domains must not be collapsed into a single migration. The safe direction is a versioned algorithm/profile registry and explicit per-domain transition contracts, while preserving historical Ed25519 verification.

## 2. Source-level inventory

| Domain | Source locations | Current cryptographic behavior | Trust / lifecycle observation |
|---|---|---|---|
| AUPC attestation | `src/core/attestation.ts` | Canonical JSON, SHA-256 digest, Ed25519 signature | Envelope carries key_id; private PKCS#8 supplied via Worker secret binding; external transparency anchoring is explicitly separate |
| AUPC verifier | `src/core/aupc-verifier.ts` | Accepts schema 1.0.0 and Ed25519 envelope; checks signature, key state, tenant and trusted timestamp | Resolver supplies receipt, public key and independently validated timestamp; returns VALID / INVALID / INDETERMINATE |
| AUPC trust bundle | `src/core/aupc-trust-bundle.ts` | SHA-256 digest and Ed25519 root signature | Root pinning is delegated to caller and intended to be out-of-band; version, expiry and previous-bundle linkage are checked |
| Sovereign key registry | `src/do/sovereign-key-registry.ts` | Stores Ed25519 public keys and append-only lifecycle events | Public-only registry; private material rejected; administrative caller must authenticate and enforce separation of duties |
| Signature adapter | `src/core/signature-adapter.ts` | Cryptographic signing abstraction | Production implementation is intended to delegate to protected key custody; inspect concrete binding/implementation before treating as HSM-backed |
| Safety approver token | `src/core/safety-approver-token.ts` | Ed25519-signed approval token | Exact issuer/audience/claims/lifetime and private-key source must remain bound to the deployed issuer configuration |
| Mission token | `src/core/mission-token.ts` | Ed25519 JWT-like token with strict header, issuer, audience, action, claims and expiry validation | Verifier imports a configured raw public key; issuer key custody/rotation and trust distribution require end-to-end lifecycle evidence |
| Cloudflare Access identity | `src/auth.ts` | RS256 JWT verification using Access JWKS and WebCrypto RSA PKCS#1 v1.5 SHA-256 | Trust depends on configured Access issuer/audience and fetched JWKS; do not assume this is a PQC transport or end-to-end identity signature |
| PII pseudonymization | `src/pii.ts` | HMAC-SHA-256 tokens keyed by secret | Key separation, secret rotation and token-linkability/retention policy are privacy controls, not public-key attestation |
| Experimental agent identity | `src/crypto/pq.ts` | Attempts ML-DSA-65 and ML-KEM-768; ECDSA P-256 fallback for key generation | Ephemeral/extractable keypairs; no durable identity registry or revocation chain in this helper |
| Extraction certificate | `src/extraction/certificate.ts` | Attempts ML-DSA-44 then HMAC-SHA-256 fallback | Per-certificate key is not retained with stable public-key reference; HMAC is not a public-verifiable signature; unsafe fallback/canonicalization require containment |
| Isolated PQC lab | `tests/quantum-lab/worker.ts`, `wrangler.quantum-lab.toml` | ML-DSA-65 signing and ML-KEM-768 encapsulation/decapsulation tests | Test-only Worker; dedicated WebCrypto modern algorithms flag; no production route import |
| P0 local execution sandbox | `tests/p0` | Ed25519 action-bound local test permit and local AUPC-like test receipt | Isolated test signer/issuer; does not prove production key custody or live side-effect governance |

## 3. Key observations and risk classification

### Q0-M01 — AUPC is a separate, stronger trust contract than generic provenance certificates

AUPC verifier requires a trusted timestamp and resolves a public key by key ID. It explicitly warns that a valid signature proves integrity and signing-key possession, not that an external action occurred; outcome truth depends on independent evidence.

**Priority:** Preserve this distinction. Do not relabel provenance certificates or experimental agent signatures as AUPC evidence.

### Q0-M02 — Algorithm agility is not yet implemented end-to-end

The AUPC envelope, verifier, trust bundle and registry currently constrain the algorithm to Ed25519. That is a valid version-1 compatibility contract, not a reason to mutate it in place.

**Required future design:** a new versioned envelope/profile and verifier, with an explicit algorithm identifier, key type, issuer policy, validity/revocation semantics, canonicalization profile and timestamp/evidence binding. Historical v1 remains verifiable.

### Q0-M03 — Experimental helper fallback is ambiguous for callers

`generateAgentIdentity()` selects ML-DSA-65 if key generation succeeds and otherwise generates ECDSA P-256. `signAction()` tries ML-DSA and catches failures before attempting ECDSA with the same supplied key. A key generated as ML-DSA is not thereby an ECDSA key.

**Priority:** Treat this helper as experimental/demo only. A future production API must take an exact caller-selected profile and fail closed; it must not silently change algorithms.

### Q0-M04 — Extraction certificate is not an acceptable independent signature contract

`src/extraction/certificate.ts` generates an ephemeral ML-DSA-44 key and discards the key reference, then falls back to HMAC-SHA-256. The call site supplies `default-dev-secret` when `PII_HMAC_SECRET` is absent. Its canonicalizer uses a replacer array built from top-level keys, which can omit nested object fields.

**Priority:** High containment/reachability review. Keep this path out of authoritative trust decisions and do not register/activate the workflow until its contract is redesigned and independently reviewed. This report does not modify or activate it.

### Q0-M05 — Cloudflare Access RS256 verification is not PQC readiness

`src/auth.ts` validates Access JWTs using RS256 and Access JWKS. Replacing or supplementing that algorithm is dependent on the upstream identity provider and the supported transport/protocol boundary. Application WebCrypto PQC support does not change the TLS or JWT algorithm used by Cloudflare Access.

**Priority:** Document this as an external trust boundary. Do not claim end-to-end PQC identity until the issuer, JWKS delivery, TLS hops, token format and verifier all support a defined profile.

### Q0-M06 — PII HMAC is a separate key-management problem

HMAC-SHA-256 pseudonymization is not directly broken by Shor's algorithm in the same way as RSA/ECC public-key cryptography. Its security depends on secret entropy, HMAC/hash strength, access control and lifecycle. However, stable tokens can enable correlation and need privacy governance.

**Priority:** Review secret generation, tenant/domain separation, rotation, log exposure and token retention. Do not replace HMAC with PQC merely for marketing.

### Q0-M07 — Test-only PQC success does not establish deployed PQC capability

The lab exercises selected ML-DSA/ML-KEM primitives on local workerd with `webcrypto_modern_algorithms`. The production Worker configuration and Cloudflare edge/origin transport are separate boundaries.

**Priority:** Maintain separate evidence for primitive support, protocol interoperability, runtime deployment, TLS transport, and production key custody.

## 4. Search coverage and limitations

Repository-wide GitHub code search on the default branch was performed for:
- `crypto.subtle.generateKey`
- `crypto.subtle.importKey`
- `crypto.subtle.sign`
- `crypto.subtle.verify`
- `Ed25519`
- `HMAC SHA-256`
- `ML-KEM-768`
- `ML-DSA-65`
- `RSA-PSS`
- `ECDSA P-256`
- `HKDF`
- `AES-GCM`

Search results identified the production and test files listed above. GitHub code search is not a formal proof of absence: generated code, dynamic algorithm names, vendored dependencies, remote services, runtime configuration and external consumers may not be discoverable through these queries.

No complete dependency SBOM, package lock audit, deployed secret inspection, Cloudflare account read, runtime trace, or external client inventory was performed as part of this source-map step.

## 5. Required next evidence

1. Read the complete implementation of `signature-adapter.ts` and trace every concrete signer call to its Worker binding, key source and rotation process.
2. Trace AUPC issuance from signing call through storage, registry event, trust-bundle export, timestamp validation and independent verifier.
3. Trace approver-token and mission-token issuance, including exact issuer, audience, key custody, rotation, revocation and replay protection.
4. Trace Access JWT issuer/JWKS retrieval, cache behavior, rotation and failure behavior; keep upstream transport separate from application algorithm.
5. Identify all routes and workflows that can invoke the experimental `src/crypto/pq.ts` and extraction signer, including deployment registrations and external triggers.
6. Inspect dependency lockfiles and cryptographic package transitive dependencies; produce an SBOM and algorithm inventory.
7. Build a profile-by-runtime matrix for local Node, workerd/Miniflare, deployed Workers, clients, Access, origin TLS and external providers.
8. Define new PQC envelope/profile requirements without changing the existing v1 Ed25519 contracts.
9. Obtain independent cryptographic review before any bespoke handshake or cryptographic combiner is implemented.
10. Add known-answer tests, cross-implementation interoperability, negative/downgrade tests, key lifecycle, revocation, malformed input, size/performance and long-term verification tests.

## 6. Standards alignment

Use NIST FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA), SP 800-227 for KEM guidance, and NIST IR 8547 for transition planning. Treat other candidate algorithms as experimental until standardized and supported by reviewed implementations.

Do not invent new cryptographic primitives or protocol combiners. For secure channels, evaluate established standardized protocols and deployed hybrid TLS profiles before considering a bespoke protocol.

## 7. Q0 decision

**Q0 remains OPEN.** This inventory identifies distinct cryptographic trust domains and concrete work required to make them auditable and crypto-agile. It does not establish quantum-safe production readiness.

No runtime code, tests, dependencies, keys, secrets, schemas, bindings, routes, Wrangler settings, branch protection, deployments or production configuration were changed by this report.

The next safe implementation step remains a separately reviewed design for versioned crypto profiles and key lifecycle, followed by isolated tests. No production algorithm switch is approved.
