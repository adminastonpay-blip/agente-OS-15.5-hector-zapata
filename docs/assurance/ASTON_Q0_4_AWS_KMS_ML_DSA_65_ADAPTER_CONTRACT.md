# ASTON Q0.4 — AWS KMS ML-DSA-65 Adapter Contract

**Status:** Isolated contract and unit-test gate; no provider connection or runtime wiring.
**Profile:** `aston.sig.ml-dsa-65.v1`
**Provider candidate:** AWS KMS, subject to operator approval and account/region feasibility.
**Compatibility:** Existing Ed25519 AUPC/DC-1 and all current consumers remain unchanged.

## 1. Decision boundary

AWS KMS is a technically viable candidate because its current documentation lists `ML_DSA_65`, `ML_DSA_SHAKE_256`, HSM protection at FIPS 140-3 Security Level 3, and public-key export for external verification. This establishes documented algorithm availability, not ASTON production approval.

The adapter contract is deliberately provider-facing but consumer-neutral. ASTON consumers depend on `DurableMlDsa65Signer`; only a separately reviewed composition layer may provide an AWS implementation. No AWS SDK dependency is added here.

## 2. Exact AWS KMS mapping

| ASTON contract | AWS KMS value |
|---|---|
| Algorithm | `ML-DSA-65` |
| KeySpec | `ML_DSA_65` |
| SigningAlgorithm | `ML_DSA_SHAKE_256` |
| MessageType | `RAW` |
| Public-key format returned by GetPublicKey | DER SubjectPublicKeyInfo (SPKI) |
| ML-DSA-65 public key | 1,952 bytes raw, represented by provider SPKI envelope |
| ML-DSA-65 signature | 3,309 bytes |
| RAW message limit | 4,096 bytes |

The first adapter contract permits only RAW messages of 1–4,096 bytes. Larger payloads are rejected. AWS documents `EXTERNAL_MU` for larger messages, but ASTON will not implement that pre-processing path until a separate FIPS 204 conformance review and independent test vectors exist. It must not substitute ordinary SHA-256 prehashing or HashML-DSA.

## 3. Trust and identity separation

- `issuer_id` is a stable, operator-provisioned logical authority; never derive it from request data.
- `key_id` is an immutable ASTON key-generation identifier; never reuse it.
- `provider_key_ref` identifies the AWS KMS key but is not itself an ASTON trust decision.
- Public key SPKI bytes and SHA-256 fingerprint are public registry material only.
- Private key bytes, seeds, PKCS#8, credentials, and signing secrets must never enter Worker variables, D1, Durable Object storage, R2, logs, certificates, or source control.
- Tenant, actor, purpose/domain, profile, issuer, and key ID must be bound into the canonical signed payload.
- The signer capability must be narrowly authorized for the exact key and operation. The signer must not expose arbitrary key selection to request callers.
- Registry activation, rotation, retirement, revocation, and compromise declaration remain separate audited lifecycle operations with actor/approver separation.

## 4. Cloudflare integration boundary

Proposed call path:

1. An ASTON Worker validates authorization, tenant scope, purpose, and canonical payload.
2. A private signer service receives a narrowly scoped request over an authenticated service-to-service channel.
3. The signer service calls AWS KMS `Sign` with the configured key ARN, `ML_DSA_SHAKE_256`, and `RAW`.
4. The service returns signature bytes and immutable key metadata; it never returns private key material.
5. ASTON independently resolves the issuer/key pair from its authenticated public-key registry and verifies the signature.
6. Any timeout, unknown key, wrong algorithm, wrong profile, malformed SPKI, invalid signature, tenant mismatch, or registry outage fails closed.

Do not expose AWS credentials to public Worker request handlers. Do not add production Worker bindings, secrets, service bindings, or IAM policies in this change. The exact transport (private signer service, service binding, or mutually authenticated API) remains a deployment decision after security review.

## 5. Compatibility gate still required

Before any live provider implementation can be approved, a non-production test account must prove:

- Create an asymmetric `SIGN_VERIFY` key with `ML_DSA_65` in an approved region.
- `DescribeKey` and `GetPublicKey` return the expected key spec and `ML_DSA_SHAKE_256`.
- Public key is DER SPKI and can be imported/verified by the exact Cloudflare Workers runtime compatibility date and `webcrypto_modern_algorithms` flag, or by a separately approved independent verifier.
- A 1–4,096-byte canonical payload signed with KMS verifies independently; tampering, wrong key, wrong profile, and wrong tenant fail.
- The 3,309-byte signature and public-key fingerprint are stable across signer service restart.
- KMS key policy permits only the signer workload's `kms:Sign` and controlled metadata retrieval; no broad account-wide grants.
- CloudTrail/audit evidence records signing activity without logging payload secrets.
- Rotation, disablement, revocation, recovery, outage, throttling, and eventual-consistency behavior are tested.
- Region availability, latency, quotas, service pricing, data residency, and cross-cloud egress are reviewed.

A KMS-generated public key is not automatically trusted by ASTON. It must be registered and activated through ASTON's separately approved lifecycle process.

## 6. Implemented in this change

- Provider-independent signing capability type, with an AWS KMS ML-DSA-65 descriptor.
- Strict descriptor validation: exact profile, algorithm, key spec, signing algorithm, RAW mode, issuer/key IDs, provider key reference, public-key encoding field, and fingerprint.
- RAW payload size guard; no implicit EXTERNAL_MU behavior.
- Fixed ML-DSA-65 signature-length guard.
- Unit tests for downgrade rejection, profile substitution, private-material field rejection, malformed metadata, payload boundaries, and signature length.

## 7. Explicit non-goals

This change does not create AWS accounts, keys, IAM roles, policies, credentials, secrets, signer services, Cloudflare bindings, D1/DO schemas, registry records, or production infrastructure. It does not change `generateAgentIdentity()`, existing Ed25519 code, AUPC, DC-1, certificates, or consumer routes. It does not claim live KMS compatibility or production readiness.

## 8. Sources

- AWS KMS post-quantum keys: https://docs.aws.amazon.com/kms/latest/developerguide/pqkeys.html
- AWS KMS Sign API: https://docs.aws.amazon.com/kms/latest/APIReference/API_Sign.html
- AWS KMS GetPublicKey API: https://docs.aws.amazon.com/kms/latest/APIReference/API_GetPublicKey.html
- AWS KMS offline ML-DSA verification: https://docs.aws.amazon.com/kms/latest/developerguide/offline-operations.html
- Cloudflare Workers Web Crypto: https://developers.cloudflare.com/workers/runtime-apis/web-crypto/

**Validation status:** Unit tests are defined in-repository. Live AWS/Cloudflare interoperability remains blocked until a non-production account and explicit provider approval are available.
