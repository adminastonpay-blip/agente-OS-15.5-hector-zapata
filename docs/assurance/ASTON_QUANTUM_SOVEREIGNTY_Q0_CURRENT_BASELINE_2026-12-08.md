# ASTON Quantum Sovereignty Program — Q0 Current Baseline

**Date:** 2026-12-08  
**Repository:** `adminastonpay-blip/agente-OS-15.5-hector-zapata`  
**Inspected ref:** `main` at `c7f79ab359125a8ae934005b4c2cc53404878fae`  
**Mode:** Read-only source/configuration inspection; documentation-only record on an isolated branch  
**Decision:** Q0 remains OPEN. No runtime change is authorized by this report.

## 1. Purpose and preservation rules

This report refreshes the earlier initial Q0 inventory against the current main branch. Its purpose is to establish a reliable baseline before any quantum, post-quantum, or hybrid-execution implementation.

Non-regression invariants:

1. Preserve ASTON OS 15.5 and its currently working behavior.
2. No repository migration, runtime rewrite, production crypto switch, or broad refactor.
3. Preserve historical Ed25519 AUPC receipts and their current verification path.
4. Treat the isolated PQC lab as test-only; do not connect it to production routes.
5. No silent algorithm fallback or downgrade for security-sensitive operations.
6. No production keys, secrets, live traffic, remote database writes, or deployments during Q0.
7. Every later implementation must be additive, isolated, independently disableable, tested, reviewed, and separately approved.

## 2. Repository snapshot

- Repository visibility: private.
- Default branch: `main`.
- Inspected Git tree: 627 entries; GitHub tree response was not truncated.
- Top-level technical areas include `src/crypto`, `src/core`, `src/security`, `src/provenance`, `src/workflows`, `tests/quantum-lab`, and multiple isolated Wrangler configurations.
- `package.json` includes `test:quantum-lab`, `test:proof`, `test:security`, `test:attestation`, and other targeted suites.
- Main branch protection API reported `protected: false`, with required status-check enforcement off. This is a verified repository governance gap; it does not mean CI itself is absent.

This is a source/tree snapshot, not a complete software bill of materials, production runtime attestation, or independent audit.

## 3. Current capability classification

| Capability | Current evidence | Classification |
|---|---|---|
| Ed25519 AUPC signing and verification | Existing source and tests; verifier and trust-bundle contracts specify Ed25519 | Existing legacy assurance path; preserve |
| ML-DSA-65 / ML-KEM-768 primitive lab | Isolated local workerd test Worker and CI integration; no production imports | Experimental primitive proof; not production PQC |
| Crypto-agility architecture | Versioned profiles and provider/key-reference contracts documented | Design only |
| Authenticated PQC session | Q3 protocol, threat model, readiness review and reviewer package documented | NO-GO pending independent review |
| Quantum hardware access | No QPU provider adapter or hardware execution path found in inspected source tree | Not implemented |
| Hybrid CPU/GPU/HPC/QPU orchestration | No governed quantum execution fabric found in inspected source tree | Not implemented |
| Production PQC key custody | No demonstrated PQC KMS/HSM-backed lifecycle and trust chain | Not established |

### 3.1 Existing PQC lab

The isolated lab at `tests/quantum-lab/worker.ts`, configured by `wrangler.quantum-lab.toml`, tests:

- ML-DSA-65 key generation, signing and verification;
- rejection of modified messages and signatures;
- ML-KEM-768 encapsulation/decapsulation roundtrip;
- altered-ciphertext implicit-rejection behavior;
- explicit no-classical-fallback behavior.

The lab is not imported by `src/index.ts`. Its dedicated Wrangler config opts into `webcrypto_modern_algorithms`; the primary `wrangler.toml` does not. The lab proves selected primitive operations in the isolated local runtime only. It does not prove authenticated sessions, durable identity, provider-independent key custody, AUPC integration, production runtime support, or quantum hardware execution.

## 4. Confirmed source findings requiring controlled disposition

### Q0-C01 — Experimental agent crypto helpers are not a production identity system

**Source:** `src/crypto/pq.ts`, with callers in `src/routes/sovereign.ts`, `src/economy/reputation.ts`, and `src/provenance/certificate.ts`.

- Agent key pairs are generated in memory and are extractable in the helper.
- No durable key ID, issuer trust record, tenant-scoped lifecycle, or revocation chain accompanies the demonstrated identity/signature flow.
- `generateAgentIdentity()` selects ML-DSA-65 when generation succeeds and explicitly constructs an ECDSA-P-256 fallback when it does not.
- `signAction()` attempts ML-DSA and catches errors before attempting ECDSA with the same supplied key. An ML-DSA private key is not converted into an ECDSA key; the actual concern is implicit profile selection and ambiguous caller expectations, not proof that every ML-DSA error yields a valid ECDSA signature.
- `sealMessage()` has no matching in-repository decapsulation/decryption call site in the targeted search. Do not use it as a production secure-channel implementation.

**Disposition:** Experimental/demo surface only. Any future security-sensitive signing must request an exact versioned profile and fail closed when that profile is unavailable.

### Q0-C02 — Public cryptographic demonstration endpoints need explicit product boundaries

**Sources:** `src/security/mvsp-access.ts`, `src/security/request-guard.ts`, `src/index.ts`, `src/routes/sovereign.ts`.

- `GET /v1/crypto/pq`, `POST /v1/crypto/identity`, and `POST /v1/crypto/sign` are explicitly allowlisted as public demonstration routes in the inspected source.
- The central request guard still applies its request controls, but these paths do not represent authenticated production signing authority.
- Their outputs lack a durable independently resolvable key/trust reference.

**Disposition:** Keep separate from privileged identity, permit, AUPC, and production signing authority. Review abuse/resource limits and public product claims independently.

### Q0-C03 — Decision provenance certificates can persist without a verifiable signature

**Source:** `src/provenance/certificate.ts`; characterized by `tests/provenance-certificate-characterization.test.mts`.

- The signer creates a fresh identity for a certificate.
- The certificate does not carry a stable public-key/key ID trust reference.
- Signer failure is caught; the certificate can still be persisted without `signature` or `sig_alg`.
- The inspected retrieval path returns the stored certificate; this flow is not the same object or contract as AUPC receipts.

**Disposition:** Do not treat this certificate type as authoritative cryptographic proof until its integrity and independent-verification contract is defined and enforced. Preserve the separate AUPC path.

### Q0-C04 — Certified extraction has a dormant/unregistered code path with unsafe signing semantics

**Sources:** `src/extraction/certificate.ts`, `src/workflows/certified-extraction.ts`, tracked Wrangler configurations.

- The signer generates a fresh extractable ML-DSA-44 key per certificate and does not publish a durable public-key/key ID reference.
- On failure, it falls back to HMAC-SHA-256; if `PII_HMAC_SECRET` is absent, the call site supplies the literal `default-dev-secret`.
- HMAC is a shared-secret MAC, not an independently verifiable public-key signature.
- The canonicalizer uses a JSON replacer array derived only from top-level keys; nested object properties can be omitted from the serialized representation.
- The workflow class is present in source, but the tracked Wrangler configurations inspected register `RecoveryWorkflow`, not `CertifiedExtractionWorkflow`. No tracked registration was found. This does not prove that no external/untracked invocation exists.

**Disposition:** High-priority containment and reachability review. Do not register or activate this workflow as a trusted certification path. Do not make an unreviewed compatibility change in this Q0 report.

### Q0-C05 — AUPC and trust roots remain Ed25519-specific

**Sources:** `src/core/attestation.ts`, `src/core/aupc-verifier.ts`, `src/core/aupc-trust-bundle.ts`, `src/core/signature-adapter.ts`, `src/core/safety-approver-token.ts`, `src/core/mission-token.ts`.

The current contracts are Ed25519-specific. This is not itself a defect: it is the compatibility baseline that must remain verifiable while a future versioned PQC envelope and verifier are designed. Do not change historical receipts or existing production verification in Q0.

### Q0-C06 — Runtime support must be tested at the actual boundary

- The isolated PQC lab enables `webcrypto_modern_algorithms`.
- The primary Worker config does not declare that flag.
- A compatibility flag for WebCrypto primitives does not establish PQC TLS negotiation, Cloudflare edge transport configuration, or support on every client-to-edge/origin hop.

**Disposition:** Use an isolated runtime probe and Cloudflare transport evidence before claiming any deployed PQC capability. No production compatibility flag change in Q0.

### Q0-C07 — Main branch governance is not protected

The GitHub branch endpoint for `main` returned `protected: false`; required status-check enforcement was off in the returned branch protection metadata.

**Disposition:** Treat this as a change-control risk. Before runtime crypto implementation, establish an approved protection policy requiring reviewed changes and the relevant CI checks. This is a separate repository-administration change and is not performed by this report.

## 5. Standards baseline and design implications

The current standards baseline should be the published NIST standards and current transition guidance, not bespoke algorithms:

- FIPS 203 — ML-KEM (key establishment).
- FIPS 204 — ML-DSA (digital signatures).
- FIPS 205 — SLH-DSA (stateless hash-based signatures).
- NIST IR 8547 (final, October 2026) — transition from quantum-vulnerable algorithms and migration planning.

NIST IR 8547 emphasizes cryptographic discovery, supply-chain visibility, interoperability, crypto agility, hybrid migration approaches, and early priority for quantum-resistant key establishment where long-lived confidentiality is at risk. PQC is classical software cryptography; it does not require a quantum computer.

ASTON should not invent a new KEM, signature algorithm, combiner, KDF, or bespoke secure-channel protocol. Prefer standardized, independently reviewed protocol constructions and exact profiles. The existing Q3 readiness package already records NO-GO for its candidate bespoke handshake pending independent review.

## 6. Work required to close Q0

1. Produce a complete source-level cryptographic inventory: algorithms, APIs, dependencies, routes, workflows, key material sources, storage, trust roots, and all call sites.
2. Reconcile all crypto-related documentation with the current source and mark stale baselines.
3. Complete route-to-consumer reachability for public crypto demos, provenance certificates, and certified extraction.
4. Map key lifecycle and trust for AUPC, approver tokens, mission tokens, trust bundles, provenance, and agent identities.
5. Produce a cryptographic dependency/SBOM view and provider/runtime compatibility matrix.
6. Record actual CI evidence for the isolated PQC lab and identify missing known-answer vectors, cross-implementation interoperability, malformed-input, downgrade, revocation, and lifecycle tests.
7. Document deployment transport boundaries separately from application WebCrypto primitives.
8. Establish branch protection and review gates before any runtime crypto change.
9. Assign each finding severity, owner, containment, acceptance criteria, and non-regression tests.

## 7. Explicitly out of scope for Q0

- No runtime code changes.
- No changes to `src/crypto/pq.ts`, AUPC, Control Gate, SafetyInterlock, provenance, extraction, or authentication.
- No schema or migration changes.
- No key generation, export, rotation, or secret access.
- No Worker binding, compatibility flag, route, or production setting changes.
- No QPU provider account creation, remote job submission, or data transfer.
- No staging or production deployment.
- No claim of quantum-safe production readiness, certification, or independent audit.

## 8. Exit decision

**Q0 remains OPEN.** The repository contains a meaningful isolated ML-DSA/ML-KEM primitive laboratory and a documented crypto-agility direction, but the production assurance path remains Ed25519-based and the quantum execution fabric does not yet exist.

The immediate next engineering gate is not to add a QPU adapter or enable PQC in production. It is to close the cryptographic inventory, establish trust/key lifecycle and branch controls, and define an independently reviewed, versioned integration boundary that preserves all existing ASTON OS 15.5 behavior.

**No runtime change is authorized by this document.**
