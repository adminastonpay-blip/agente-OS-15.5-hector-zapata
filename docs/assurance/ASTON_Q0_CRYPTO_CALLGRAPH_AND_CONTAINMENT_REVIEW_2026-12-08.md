# ASTON Q0 — Cryptographic Call-Graph and Containment Review

**Review date:** 2026-12-08  
**Review mode:** Read-only source inspection  
**Baseline:** current `main` at branch creation  
**Status:** Findings mapped; remediation not yet authorized  
**Relationship:** Supplement to `ASTON_QUANTUM_READY_2030_Q0_CRYPTO_INVENTORY.md`

## 1. Executive result

This pass mapped the targeted call sites, central route authorization, rate-limit/body-limit ordering, Wrangler registrations, and existing tests for the previously identified cryptographic concerns.

**No runtime code, tests, dependencies, configuration, schemas, secrets, keys, or deployments were changed. No tests or live requests were run.**

The current Ed25519 AUPC assurance path remains separate from the experimental PQC helpers. The evidence reviewed does not justify enabling PQC or changing the existing cryptographic architecture.

## 2. Confirmed call graph and exposure

### 2.1 Experimental agent signing helpers

Source: `src/crypto/pq.ts`

- `generateAgentIdentity()` is called by:
  - `src/routes/sovereign.ts` — public crypto identity/sign demonstration route and crypto sign route;
  - `src/economy/reputation.ts` — passport issuance;
  - `src/provenance/certificate.ts` — decision certificate issuance.
- `signAction()` is called by:
  - `src/routes/sovereign.ts`;
  - `src/economy/reputation.ts`;
  - `src/provenance/certificate.ts`.
- `sealMessage()` has no other code reference in the targeted repository-wide code search. It is currently an unreferenced helper in the searched source tree; no production use was established.
- Key generation is request/issuance-scoped and extractable in `generateAgentIdentity()`. The observed consumers do not persist a corresponding stable key ID/public-key trust record with the produced signature.

**Important precision about fallback:** `generateAgentIdentity()` explicitly chooses ML-DSA-65 when key generation succeeds and ECDSA-P-256 otherwise. `signAction()` first attempts ML-DSA-65 and then attempts ECDSA-P-256 with the same supplied key. If that key is an ML-DSA key and the ML-DSA operation fails, the ECDSA operation is not a valid conversion of that key and is expected to fail too. If the supplied key is an ECDSA key from the explicit identity fallback, the ECDSA signing path can succeed. The defect is the implicit algorithm selection and lack of an enforced caller-selected profile—not proof that every ML-DSA signing failure silently produces a valid ECDSA signature.

### 2.2 Public crypto demonstration routes

Sources: `src/security/mvsp-access.ts`, `src/security/request-guard.ts`, `src/index.ts`, `src/routes/sovereign.ts`.

- `GET /v1/crypto/pq` is on the explicit public-read allowlist.
- `POST /v1/crypto/identity` and `POST /v1/crypto/sign` are on the explicit public-POST allowlist.
- Central request order is: staging-route gate → staging audit exception → identity resolution → rate limiting → streamed request-body limit → central API authorization → route handlers.
- Anonymous requests use the public rate-limit bucket (30 requests per 60 seconds) and the free-plan body limit (64 KiB). Rate limiting fails closed if the SAFETY Durable Object service is unavailable.
- Because these three paths are intentionally allowlisted, the central authorization function does not require a verified identity for them.
- The identity route returns algorithm labels and a note, not a public key or durable key reference.
- The sign route generates a fresh ephemeral key pair, signs caller-provided content, and returns the signature, algorithm, payload hash, and tenant label; it does not return the public key or a stable trust reference.

**Assessment:** These are bounded public demonstration surfaces, not a demonstrated authentication bypass into privileged ASTON actions. However, their signatures do not establish durable, independently verifiable ASTON identities. They must not be marketed or consumed as production identity, attestation, permit, or AUPC signing authority. Public availability also warrants resource-abuse monitoring despite existing rate/body controls.

### 2.3 Reputation passport

Source: `src/economy/reputation.ts`.

- `issuePassport()` generates an ephemeral identity and signs a passport payload.
- The persisted passport schema includes the algorithm and signature, but the observed schema does not include the public key, stable key ID, issuer trust reference, or a revocation record.
- The signature therefore lacks a complete, independently resolvable verification chain in this flow.

**Assessment:** Treat the passport signature as an experimental artifact, not a portable cryptographic identity, until key registration and independent verification exist.

### 2.4 Decision provenance certificate

Sources: `src/provenance/certificate.ts`, `src/provenance/replay.ts`, `src/routes/provenance.ts`, `src/routes/risk.ts`.

- `recordDecision()` calls `issueCertificate()`; callers include the authenticated provenance decision route and the risk-underwrite path.
- `issueCertificate()` creates a new identity for each certificate, signs a selected payload, and stores the certificate.
- The signing key/public key is not persisted or returned as a stable public-key reference.
- The catch block allows the certificate to be persisted without `signature` or `sig_alg` if key generation/signing fails. The interface makes these fields optional.
- The provenance retrieval route returns the stored certificate; the inspected route does not independently verify its signature before returning it.

**Assessment:** This is an evidence-quality issue on the decision-provenance path: a persisted certificate can be unsigned, and signed certificates lack a stable public trust reference. Do not equate this object with an AUPC receipt. Before treating it as authoritative evidence, require a separate explicit integrity/verification contract. Do not change the current AUPC path as part of this remediation.

### 2.5 Certified extraction certificate — dormant/unregistered in inspected Worker configs

Sources: `src/extraction/certificate.ts`, `src/workflows/certified-extraction.ts`, all tracked Wrangler TOML configurations.

- Repository code search found `buildAndSignCertificate()` called only by `CertifiedExtractionWorkflow`.
- The tracked `wrangler.toml` registers `RecoveryWorkflow`, not `CertifiedExtractionWorkflow`.
- The tracked `wrangler.staging.toml`, registry, and Miniflare configs inspected do not register `CertifiedExtractionWorkflow` either.
- No other source call site or event producer for `CertifiedExtractionWorkflow` was found in targeted code search. This is not proof that no external system could ever invoke it, but the reviewed Worker configurations do not activate it as a registered Workflow.
- If invoked, the extraction signer creates a fresh ML-DSA-44 key pair per certificate and does not expose/store its public key or key ID. If ML-DSA fails, it falls back to HMAC-SHA-256. When `PII_HMAC_SECRET` is absent, it uses the literal `default-dev-secret`.
- HMAC is a shared-secret MAC, not an independently verifiable public-key signature.
- The extraction canonicalizer uses a JSON replacer array made from only the top-level keys. Nested object properties not in that top-level allowlist can be omitted from the signed representation; nested extracted field objects therefore are not reliably bound by the current canonicalization.

**Assessment:** Serious dormant code debt, not confirmed active production exposure. Do not claim exploitation or production reachability. Before any future registration/use, replace the signing contract and canonicalization in a separately reviewed change; do not simply change the fallback in place without checking consumers and compatibility.

### 2.6 PII masking fallback — separate from digital signatures

Sources: `src/do/agent-node.ts`, `src/pii.ts`, `src/routes/v21.ts`, `tests/pii-secret-guard.test.mts`.

- The public/route PII masking handler has tests proving it fails closed if `PII_HMAC_SECRET` is absent or too short.
- Separately, `AgentNode.synthesize()` uses the hardcoded fallback `aston-edge-default-pii` when `PII_HMAC_SECRET` is absent, then masks and restores PII in the same in-memory flow.
- This is not a signing-key fallback and must not be conflated with certificate signatures.
- The targeted tests do not cover the AgentNode fallback path.

**Assessment:** Privacy/pseudonymization consistency issue, separate remediation item. Determine whether deterministic tokens can leave the isolate through model prompts, telemetry, errors, or logs before assigning final severity. Do not change it in this review.

## 3. Runtime and configuration evidence

The following tracked Wrangler configurations were inspected:

- `wrangler.toml`
- `wrangler.staging.toml`
- `wrangler.registry.toml`
- `wrangler.miniflare.toml`
- `wrangler.miniflare-aupc.toml`
- `wrangler.miniflare-key-registry.toml`

All inspected configs declare `compatibility_flags = ["nodejs_compat"]`. None declares `webcrypto_modern_algorithms`. The primary Worker config registers `RecoveryWorkflow`; the inspected configurations do not register `CertifiedExtractionWorkflow`.

This establishes only repository configuration state. It does not prove the runtime algorithm support state of a deployed Worker, nor whether another untracked external configuration exists. No production deployment or Cloudflare account state was inspected.

## 4. Existing tests and coverage gaps

Relevant existing tests/scripts located:

- `tests/route-authorization-boundary.test.mts` — central authorization ordering and explicit allowlist shape.
- `tests/request-guard.test.mts` — request guard/rate limit behavior.
- `tests/pii-secret-guard.test.mts` — route-level PII masking secret requirement.
- `tests/auth-sensor-key.test.mts` — dedicated sensor key and legacy compatibility.
- `tests/attestation.test.mts`, `tests/aupc-verifier.test.mts`, `tests/aupc-trust-bundle.test.mts`, `tests/sovereign-key-registry.test.mts` — existing Ed25519/AUPC assurance components.

The package script `test:security` includes the route boundary, request guard, sensor auth, and PII-related security suites. The targeted repository-wide search did not locate tests specifically covering `src/crypto/pq.ts`, ML-DSA/ML-KEM known-answer vectors, PQC downgrade policy, extraction certificate nested-field canonicalization, provenance unsigned-certificate behavior, or AgentNode's hardcoded PII fallback.

No tests were executed in this review. The list above is source inventory, not a test-pass claim.

## 5. Prioritized remediation backlog

| Priority | Finding | Safe next action (not yet implemented) |
|---|---|---|
| P0 candidate | Provenance certificate can be persisted unsigned | Map all consumers and define whether unsigned records are explicitly non-authoritative; add tests before changing issuance semantics |
| P0 candidate, dormant | Extraction certificate has known-default HMAC fallback and flawed canonicalization | Keep workflow unregistered; verify no external trigger; define new signed-envelope contract before any activation |
| P1 | Public crypto demonstration endpoints produce ephemeral, non-resolvable signatures | Decide whether they remain clearly labeled demos or become authenticated, registry-backed services; add tests for route semantics and abuse controls |
| P1 | Passport/provenance signatures lack stable public-key trust references | Design key ID, public-key registration, tenant/issuer binding, lifecycle, and independent verifier |
| P1 | PQ identity algorithm selection is implicit; no selected-profile policy | Introduce explicit versioned profile selection only in an isolated prototype after security review |
| P1 | ML-KEM helper has no in-repository decapsulation counterpart or reviewed protocol contract | Keep unused; do not use for production confidentiality |
| P2 | AgentNode PII masking has hardcoded HMAC fallback | Trace token exposure and test behavior; make any change with compatibility tests |
| P2 | PQC runtime support/conformance is unverified | Isolated runtime probe and vetted test vectors only; no production flag changes |

## 6. Required tests before any code remediation

1. Preserve current AUPC Ed25519 verification and historical receipt fixtures byte-for-byte.
2. Prove provenance certificate behavior when signer/provider is absent: it must never be represented as cryptographically verified.
3. Verify any replacement canonicalizer binds every nested extraction field, including mutations to nested values and arrays.
4. Verify key ID/public-key trust resolution, tenant binding, expiry, rotation, revocation, and unknown-key outcomes.
5. Verify explicit algorithm profile selection and reject unapproved downgrade/provider substitution.
6. Verify public demo endpoints cannot be mistaken for trusted identity or authorization artifacts.
7. Verify the certified extraction workflow remains unregistered until its complete contract is reviewed.
8. Verify AgentNode masking does not leak raw PII to model prompts or telemetry and fails safely without a configured secret.
9. Run existing targeted security and AUPC tests after each isolated patch; compare results against the unchanged baseline.

## 7. Strict scope boundary

This review did not read secret values or private keys, call production endpoints, inspect Cloudflare production deployments/bindings, run tests, change code/configuration, alter databases, or deploy.

**Decision:** Continue read-only mapping and remediation design. Do not implement PQC, do not change production cryptography, and do not modify Control Gate, SafetyInterlock, AUPC, Ed25519 historical verification, Durable Execution, or production configuration as part of this review.
