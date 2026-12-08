# ASTON Q2 — Isolated Post-Quantum Cryptography Laboratory

**Status:** Local prototype implementation; pending CI execution and security review  
**Baseline:** ASTON OS 15.5  
**Scope:** Test-only isolated Worker; no production integration

## Implemented in this change

- Separate Wrangler entrypoint: `wrangler.quantum-lab.toml`.
- Separate test Worker: `tests/quantum-lab/worker.ts`.
- Explicit ML-DSA-65 signature profile and ML-KEM-768 key-establishment profile.
- Actual local workerd operations: key generation, sign/verify, tampered-message rejection, altered-signature rejection, KEM encapsulation/decapsulation, and altered-ciphertext implicit-rejection check.
- No ECDSA, Ed25519, HMAC, or other fallback if a PQC profile is unavailable; the lab returns an explicit failure.
- Automated integration test starts the isolated Worker and checks the complete result.

## Important protocol boundary

ML-KEM is a key-encapsulation mechanism, not an encryption scheme. This prototype proves that both endpoints derive the same shared key material and that a modified ciphertext does not recover the original shared secret. It does not implement a complete authenticated channel, KDF/key schedule, transcript binding, peer authentication, key confirmation, replay defense, or application-data AEAD protocol.

The ML-DSA test proves primitive-level signing and verification only. It does not establish durable identity, key registration, issuer trust, revocation, timestamping, hybrid signatures, AUPC integration, or production authorization.

## Isolation guarantees

This change does not import the lab Worker into `src/index.ts`, does not modify production Wrangler configurations, does not add bindings/secrets/dependencies, and does not modify AUPC, Control Gate, SafetyInterlock, Ed25519 verification, D1/DO schemas, payments, Shopify, or production services.

The compatibility flag `webcrypto_modern_algorithms` is set only in the dedicated lab configuration. Cloudflare documents this flag as the opt-in for ML-DSA and ML-KEM in Workers; the API is still described as an evolving modern-algorithms surface.

## Acceptance criteria

- CI must execute the integration test under local workerd.
- Both explicit profiles must be available; unsupported profile means failure, not downgrade.
- Every positive and negative check must pass.
- Existing Cloudflare CI and regression suites must remain green.
- Security review must approve the next step before any provider, key registry, hybrid envelope, KMS/HSM, AUPC, or production integration is considered.

## Not claimed

This prototype is not quantum-computing hardware integration, not a quantum-safe production deployment, not a complete secure communications protocol, and not a certification.
