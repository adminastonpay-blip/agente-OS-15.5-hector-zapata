# ASTON Quantum-Ready 2030 — Q0 Cryptographic Inventory (Initial)

**Status:** Initial source-level audit; engineering/security review required  
**Audit mode:** Read-only repository inspection; no runtime tests, deployment inspection, secret access, or production changes  
**Baseline commit inspected:** `c79104b5fe48ed64d8beba9edb4a2fa997fd7e72` (main before the Quantum-Ready documentation branch)  
**Related architecture:** `ASTON_QUANTUM_READY_2030_FOUNDATION.md`

## 1. Executive summary

ASTON is **not starting from zero**: the repository already contains experimental ML-DSA/ML-KEM code. However, the existing prototype is not sufficient evidence of production-grade post-quantum protection.

The audit found two distinct cryptographic tracks:

1. **Core assurance path:** AUPC, trust bundles, approver tokens, mission tokens, and the current signature adapter are Ed25519-specific. Existing historical receipts must remain verifiable.
2. **PQC prototype path:** `src/crypto/pq.ts` and `src/extraction/certificate.ts` attempt ML-DSA/ML-KEM but contain fallback, key-lifecycle, verifiability, and runtime-compatibility gaps that must be resolved before any PQC capability claim.

**Current classification:** PQC prototype present; PQC production assurance not demonstrated; quantum-computing integration not demonstrated.

## 2. Inventory — source evidence

| Area | Source | Observed behavior | Initial status |
|---|---|---|---|
| AUPC receipt signing | `src/core/attestation.ts`, `src/routes/proof.ts` | Canonical JSON + SHA-256 + Ed25519; Worker secret supplies PKCS#8 key | Implemented legacy path; PQC extension absent |
| AUPC verification | `src/core/aupc-verifier.ts` | Envelope and public-key record require Ed25519; trusted timestamp and key resolver are injected | Ed25519-only |
| Trust bundle | `src/core/aupc-trust-bundle.ts` | Root signature schema requires Ed25519 | Ed25519-only |
| Safety approver JWT | `src/core/safety-approver-token.ts` | Ed25519 JWT signing and verification | Ed25519-only |
| Mission token | `src/core/mission-token.ts` | Ed25519 verification | Ed25519-only |
| Signature adapter | `src/core/signature-adapter.ts` | Local and remote KMS contracts explicitly require Ed25519 | Ed25519-only |
| Agent PQ identity | `src/crypto/pq.ts` | ML-DSA-65 and ML-KEM-768 runtime attempts; ECDSA-P-256 fallback | Prototype; unsafe downgrade behavior |
| Extraction certificate | `src/extraction/certificate.ts` | ML-DSA-44 attempted; HMAC fallback | High-priority correctness/security review |
| PQ status route | `src/routes/sovereign.ts`, `src/lib/sovereign.ts` | Exposes runtime probe and sovereign status | Runtime status not verified |
| Wrangler runtime config | `wrangler.toml` | `nodejs_compat` configured; `webcrypto_modern_algorithms` not present in inspected config | Runtime compatibility unproven |
| Dependencies | `package.json` | No dedicated PQC provider dependency in inspected manifest | Provider provenance/conformance unproven |
| Tests | package scripts and targeted repository search | Existing proof/security tests; no PQC known-answer or conformance suite located in targeted search | PQC test coverage not demonstrated |

## 3. Findings requiring action

### Q0-01 — Silent downgrade in agent signing

**Source:** `src/crypto/pq.ts`

- `signAction` attempts ML-DSA-65, catches any error, then signs with ECDSA-P-256.
- The caller receives a different `alg` value, but the function does not enforce a caller-selected minimum security policy or require explicit approval for downgrade.
- A transient provider error, malformed key, or implementation failure can be treated the same as algorithm unavailability.
- `generateAgentIdentity` also falls back to ECDSA-P-256 when ML-DSA key generation fails.

**Risk:** A consumer may assume post-quantum protection while receiving a classical signature, especially if it ignores or mishandles the returned algorithm field.

**Required disposition:** For any security-sensitive signature, unsupported ML-DSA must fail closed. If a classical compatibility profile is required, it must be explicitly selected and represented in a signed, versioned policy/context—not silently chosen by a catch block.

### Q0-02 — Ephemeral agent key lifecycle and incomplete identity proof

**Source:** `src/crypto/pq.ts`, `src/routes/sovereign.ts`, `src/economy/reputation.ts`

- Agent signing and KEM key pairs are generated in-memory at request time with extractable private keys.
- The identity endpoint returns algorithm labels but not a stable key ID, public key, trust binding, or lifecycle record.
- The signing endpoint creates a new key pair for each request, signs a payload, and returns a signature without a corresponding verifiable public-key/trust reference.
- The reputation registry stores a passport and signature but the observed flow does not persist a corresponding key record or trust chain.

**Risk:** The output is not a durable, independently verifiable agent identity. Key continuity, revocation, attribution, and auditability are not established.

**Required disposition:** Separate key generation, registration, signing, and verification. Use non-exportable KMS/HSM-backed keys for production; bind public keys to tenant, agent, issuer, algorithm profile, validity, and revocation history.

### Q0-03 — ML-KEM flow is incomplete

**Source:** `src/crypto/pq.ts`

- `sealMessage` performs ML-KEM encapsulation and uses the resulting shared key with AES-GCM.
- No matching decapsulation/decryption helper was found in the inspected file.
- No protocol-level transcript binding, sender/recipient identity binding, key confirmation, or explicit AAD context is shown in this helper.
- The returned object includes the KEM ciphertext, IV, and encrypted data, but the consuming protocol and authenticated context were not identified.

**Risk:** A primitive-level demo is not a complete authenticated secure-channel protocol.

**Required disposition:** Do not use this helper for production confidential data. Adopt a reviewed standard protocol/provider integration; define KDF, transcript binding, AAD, recipient identity, key confirmation, replay handling, and error behavior. Never build a bespoke network protocol around a KEM primitive.

### Q0-04 — Extraction certificate fallback is not a public verifiable signature

**Source:** `src/extraction/certificate.ts`

- The function attempts to generate a fresh ML-DSA-44 key pair for each certificate.
- The private key is not persisted through a controlled signer boundary and the public key/key ID is not included in the certificate.
- If ML-DSA generation/signing fails, the code falls back to HMAC-SHA-256.
- If `PII_HMAC_SECRET` is absent, it uses the literal fallback `default-dev-secret`.
- HMAC is a shared-secret message authentication code, not a public-key digital signature; an external verifier cannot validate it using a public key.

**Risk:** If the extraction path is reachable in a deployed environment with the secret absent and the ML-DSA branch unavailable/failing, certificates may be authenticated using a publicly known default secret. Even with a configured secret, the certificate is not independently publicly verifiable using HMAC.

**Severity:** High-priority security finding. Treat as a **P0 candidate** pending call-graph and route-reachability confirmation. Do not assume exploitability or production exposure until that confirmation is completed.

**Required disposition:** Block certificate trust decisions on this fallback. Require a configured signing provider and explicit algorithm/key ID; fail closed if unavailable. Remove the default secret fallback in a separately reviewed security change. Verify every certificate through a tenant-scoped trust resolver and authenticated public key.

### Q0-05 — Extraction canonicalization may not bind nested fields

**Source:** `src/extraction/certificate.ts`

- `canonical(obj)` calls `JSON.stringify(obj, Object.keys(obj as any).sort())`.
- The replacer array is derived only from top-level keys and is applied recursively by JSON.stringify. Nested properties whose names are not present in the top-level key list may be omitted from serialization.

**Risk:** The signed representation may fail to bind all nested certificate fields, creating ambiguity between the visible certificate and the bytes actually signed.

**Required disposition:** Do not use this canonicalizer for security signatures. Use a reviewed canonical JSON implementation/profile with test vectors, domain separation, nested-object mutation tests, and cross-language interoperability tests.

### Q0-06 — Runtime support is not established

**Source:** `wrangler.toml`, `src/crypto/pq.ts`

- The source advertises a `webcrypto_modern_algorithms` compatibility flag in a string hint.
- The inspected Worker configuration contains `nodejs_compat` but not `webcrypto_modern_algorithms`.
- No Cloudflare runtime probe result was captured as part of this audit.

**Risk:** Source code may take fallback paths or fail at runtime. Local Node support would not establish deployed Workers support.

**Required disposition:** Verify the current Cloudflare Workers compatibility documentation and run an isolated non-production probe in the exact intended runtime. Do not modify production flags as part of Q0.

### Q0-07 — PQC assurance and CI evidence missing

**Source:** `package.json`, targeted test/workflow searches

No dedicated PQC known-answer test vectors, interoperability suite, negative-test matrix, independent PQC verifier, or PQC-specific CI workflow was located in the targeted search.

**Required disposition:** Add isolated tests for algorithm identity, known-answer vectors, key serialization, signature verification, malformed inputs, downgrade rejection, provider outage, revocation, and cross-implementation interoperability before claiming PQC support.

## 4. Route and exposure questions still open

The following are not resolved by this source inspection:

- Whether `/v1/crypto/pq`, `/v1/crypto/identity`, and `/v1/crypto/sign` are protected by the expected authenticated route boundary and rate limits in every deployment profile.
- Whether `buildAndSignCertificate` is called by a production-reachable route/workflow and which trust decisions consume its result.
- Whether the Worker runtime actually supports the required ML-DSA/ML-KEM algorithms.
- Whether any deployed service, tenant, or customer relies on these experimental PQC helpers.
- Whether the full repository contains additional cryptographic call sites not surfaced by the targeted searches.

These must be answered by a full call-graph, router authorization, workflow, dependency/SBOM, and runtime evidence review.

## 5. Recommended remediation order

1. **Containment review:** trace extraction-certificate reachability and consumers; prohibit treating its output as authoritative until the fallback and canonicalization issues are resolved.
2. **Route review:** verify authentication, tenant binding, role requirements, rate limits, and audit for all `/v1/crypto/*` routes.
3. **PQC provider validation:** verify exact Workers runtime support and library/provider provenance; no production config changes.
4. **Agility contracts:** versioned algorithm IDs and explicit no-downgrade policy.
5. **Stable key lifecycle:** registry-backed key IDs, tenant/agent binding, validity, revocation, and KMS/HSM custody.
6. **AUPC evolution:** add a new envelope version and dual-verifier path while preserving all Ed25519 historical receipts.
7. **Isolated conformance proof:** ML-DSA primary signature profile, ML-KEM reviewed channel integration, SLH-DSA alternative profile; local CI only.

## 6. Scope and claim boundaries

This audit did not:
- read, export, or request any secret or private key;
- query Cloudflare production bindings or deployments;
- run cryptographic tests or exploit attempts;
- change runtime code, dependencies, configuration, database schemas, or resources;
- deploy, publish, merge, or perform external side effects.

It does not certify ASTON as quantum-safe, PQC-enabled in production, or independently audited. It identifies code paths and gaps that must be resolved before those claims are made.

## 7. Acceptance criteria for Q0 closure

Q0 is complete only when:
- every cryptographic source and call site is inventoried;
- the extraction certificate call graph and consumers are known;
- crypto routes' authentication and authorization are verified;
- runtime support is evidenced in an isolated environment;
- algorithm, key, provider, and trust dependencies are mapped;
- every finding has an owner, severity, disposition, test requirement, and compatibility plan.

**Decision:** Keep the existing Ed25519 production assurance path unchanged. Treat current PQC code as experimental until the above controls and evidence exist.

## 8. Follow-up call-graph and authorization findings

A second targeted source pass found:

- `buildAndSignCertificate` is called by `src/workflows/certified-extraction.ts` during the `certify-and-persist` workflow step. The workflow constructs an `Identity` object from the workflow payload actor and tenant, with method `apikey` and role `executor`; this source alone does not prove the workflow event producer authenticates or authorizes those fields. The workflow trigger and producer boundary must be traced.
- `/v1/crypto/identity` and `/v1/crypto/sign` are explicitly listed in `PUBLIC_POST_PATHS` in `src/security/mvsp-access.ts`. `/v1/crypto/pq` is explicitly listed in `PUBLIC_READ_PATHS`. Therefore, these crypto helper endpoints are intentionally available without a verified identity at the central API boundary. They currently generate ephemeral keys and signatures rather than durable trust credentials, but their public exposure still requires abuse/rate-limit and resource-consumption review.
- `tests/route-authorization-boundary.test.mts` checks central guard ordering and explicit allowlists, but does not establish cryptographic correctness or rate-limit coverage for these endpoints.
- `src/economy/reputation.ts` generates agent key pairs and stores a passport with a signature; the inspected passport schema does not carry a public-key reference or a trust-registry key ID.

These observations strengthen the need to separate a public cryptographic demonstration endpoint from any privileged identity/signing authority. Do not expose production signing authority through these routes.

## 9. Updated containment recommendation

Before Q0 can close, owners must determine whether the certified-extraction workflow is enabled in any deployed environment and trace its event producer, authorization, tenant provenance, consumers, and downstream trust decisions. Until that is established, do not treat extraction certificates as authoritative proof. The known default HMAC fallback and non-verifiable per-certificate key lifecycle are sufficient to require containment review; they are not by themselves proof of an externally exploitable production vulnerability.
