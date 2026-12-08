# ASTON Quantum-Ready Cryptographic Architecture 2030 — Q1

**Document type:** Additive architecture specification and decision record  
**Status:** Draft — engineering/security review required  
**Baseline:** ASTON OS 15.5; existing production contracts remain authoritative  
**Phase:** Q1 — crypto-agility contracts and schemas  
**Implementation status:** Documentation only. No runtime code, schemas, bindings, secrets, keys, or deployments changed.

## 1. Decision and scope

Define a versioned cryptographic-agility boundary that allows ASTON to add vetted post-quantum algorithms without replacing existing cryptographic paths or changing the behavior of ASTON OS 15.5.

This is a design contract, not an implementation claim. Q1 does not enable PQC, generate production keys, alter AUPC receipts, migrate stored data, or change deployed services.

### Non-negotiable invariants

1. Preserve current ASTON OS 15.5 behavior and existing Ed25519 AUPC verification.
2. No migration, rewrite, replacement, or broad refactor.
3. No silent algorithm fallback or downgrade.
4. Unknown, malformed, disallowed, or unavailable algorithms fail closed for signing and authorization.
5. Historical receipts remain verifiable under their original algorithm and trust policy; never rewrite or re-sign historical evidence.
6. Crypto providers are replaceable behind narrow interfaces; provider identity/version is recorded.
7. Private keys never enter application payloads, browser code, logs, receipts, test artifacts, or repository files.
8. PQC readiness and quantum-computing integration are separate workstreams. Quantum-computing adapters are optional and outside Q1.

## 2. Architecture boundary

The future logical layer consists of five contracts:

- **Algorithm Profile Registry:** immutable, versioned identifiers describing algorithm, parameter set, purpose, encoding, provider requirements, and policy status.
- **Key Reference Registry:** public metadata and opaque private-key references, lifecycle state, issuer, tenant/jurisdiction scope, validity, rotation and revocation.
- **Crypto Provider Adapter:** vetted implementation boundary for signing, verification, encapsulation and decapsulation.
- **Versioned Evidence Envelope:** explicit signature suite, key reference, canonicalization profile and payload digest.
- **Independent Verifier:** resolves trust independently and returns VALID, INVALID or INDETERMINATE with machine-readable reasons.

These are logical contracts only. Q1 does not require a new service, database, Durable Object, Worker binding, or production registry.

## 3. Versioned algorithm profile

An algorithm profile MUST be identified by a stable, explicit string. The identifier MUST NOT be inferred from key size, provider defaults, or a failed operation.

Proposed metadata:

| Field | Requirement |
|---|---|
| profile_id | Stable immutable identifier, e.g. `aston.sig.ed25519.v1` |
| purpose | `receipt-signature`, `permit-signature`, `trust-root-signature`, `key-establishment` |
| standard | Exact standard and revision, or explicitly named legacy profile |
| algorithm | Exact algorithm name |
| parameter_set | Exact standardized parameter set |
| public_key_encoding | Named encoding and version |
| signature_or_ciphertext_encoding | Named encoding and version |
| provider_id / provider_version | Vetted implementation identity |
| status | `experimental`, `approved-for-test`, `approved-for-staging`, `approved-for-production`, `retired`, `revoked` |
| policy_version | Policy that permits use of this profile |

The registry is append-only in meaning: changing algorithm, parameters, encoding, or provider requirements creates a new profile ID. A profile marked experimental MUST NOT be accepted for production authorization.

### Initial profile catalogue (proposals, not enabled)

| Profile ID | Function | Status |
|---|---|---|
| `aston.sig.ed25519.v1` | Existing historical/classical signatures | Legacy compatibility; preserve current verification |
| `aston.sig.ml-dsa-65.v1` | Candidate PQC signature profile | Proposed; not enabled |
| `aston.sig.slh-dsa.v1` | Alternative hash-based PQC signature family | Research only; parameter set and profile TBD |
| `aston.kem.ml-kem-768.v1` | Candidate key establishment | Proposed; not enabled |

Parameter sets, exact encodings, provider and standards errata require security review before profile approval. The table does not assert runtime support.

## 4. Provider-neutral interfaces

The future adapter MUST keep signature and key-establishment operations distinct.

Conceptual TypeScript contract (illustrative, not runtime code):

```ts
type CryptoResult<T> =
  | { ok: true; value: T; profileId: string; providerId: string }
  | { ok: false; reason:
      | "PROFILE_NOT_ALLOWED"
      | "PROFILE_UNAVAILABLE"
      | "KEY_NOT_FOUND"
      | "KEY_REVOKED"
      | "INVALID_INPUT"
      | "OPERATION_FAILED" };

interface SignatureProvider {
  sign(input: {
    profileId: string;
    keyRef: string;
    message: Uint8Array;
    context: string;
  }): Promise<CryptoResult<{ signature: Uint8Array }>>;

  verify(input: {
    profileId: string;
    publicKey: PublicKeyRecord;
    message: Uint8Array;
    signature: Uint8Array;
    context: string;
  }): Promise<CryptoResult<{ valid: boolean }>>;
}

interface KemProvider {
  encapsulate(input: {
    profileId: string;
    recipientKey: PublicKeyRecord;
    context: Uint8Array;
  }): Promise<CryptoResult<{
    ciphertext: Uint8Array;
    sharedSecretHandle: string;
  }>>;

  decapsulate(input: {
    profileId: string;
    privateKeyRef: string;
    ciphertext: Uint8Array;
    context: Uint8Array;
  }): Promise<CryptoResult<{ sharedSecretHandle: string }>>;
}
```

The shared secret is represented by an opaque handle, not returned as a loggable or serializable application value. A reviewed protocol must perform KDF, transcript/context binding, authenticated encryption, peer authentication, key confirmation and replay protection. This interface alone is not a secure channel protocol.

### Mandatory behavior

- No catch-all fallback from ML-DSA to ECDSA, from public-key signatures to HMAC, or from one profile to another.
- A caller requests an exact profile and purpose.
- If the exact profile is unavailable, return an explicit failure. A separately authorized compatibility policy may select a different profile before the operation starts; that choice must be visible and auditable.
- Verification never retries with a weaker algorithm after an invalid signature.
- Provider errors are not converted into successful or unsigned certificates.

## 5. Key reference and lifecycle schema

A key record contains public metadata only:

```ts
interface PublicKeyRecord {
  keyId: string;
  issuer: string;
  tenantId: string;
  jurisdiction?: string;
  subjectType: "service" | "agent" | "operator" | "root";
  subjectId: string;
  profileId: string;
  publicKey: string;
  publicKeyEncoding: string;
  notBefore: string;
  notAfter: string;
  status: "pending" | "active" | "retired" | "revoked" | "compromised";
  registryVersion: string;
  createdAt: string;
}
```

Private-key material is held by an approved KMS/HSM or isolated signer. Application code receives an opaque `keyRef` with purpose and scope constraints. The registry MUST support rotation, revocation, compromise time, historical verification and issuer authorization.

Key resolution MUST bind at least: issuer, tenant, subject, purpose, profile, validity interval and registry version. A key belonging to one tenant or jurisdiction must never resolve for another without an explicit federation policy.

## 6. AUPC envelope evolution

Existing AUPC envelopes remain unchanged and continue to be verified by the current verifier.

A future envelope version (proposal: `aupc.v2`) should carry:

- `envelope_version`
- `signature_profile_id`
- `key_id` and `issuer`
- `canonicalization_profile`
- `payload_digest_algorithm` and `payload_digest`
- `signature_encoding` and `signature`
- `trust_registry_id` and `trust_registry_version`
- `policy_id` and `policy_version`
- `issued_at`, trusted timestamp reference when available, and verification context

The signature input MUST use domain separation and deterministic canonicalization. The canonicalization profile is part of the signed context. Nested-field mutation tests must prove that every semantically relevant field is covered.

### Hybrid transition policy

A hybrid envelope may carry classical and PQC signatures over the same canonical, domain-separated statement. The acceptance rule must be explicit and versioned (for example, both signatures required in a defined transition profile). No verifier may silently accept whichever signature happens to pass. Hybrid composition requires independent cryptographic review before implementation.

Legacy Ed25519 receipts are verified under historical trust and timestamp rules. No blanket rule may reinterpret a legacy receipt as PQC-protected.

## 7. Verifier result model

The independent verifier returns:

- **VALID:** envelope, signature, key trust, validity, policy and timestamp requirements all verify.
- **INVALID:** cryptographic or structural evidence is contradicted, malformed, disallowed, revoked at relevant time, or mismatched.
- **INDETERMINATE:** required trust root, registry history, timestamp evidence, provider or offline trust material is unavailable.

A missing dependency MUST NOT be reported as VALID. The verifier reports stable reason codes, profile ID, verifier version and trust snapshot reference. It does not disclose private key material.

## 8. Compatibility strategy

- Keep existing Ed25519 types and code paths intact.
- Introduce new envelope/profile types alongside legacy types; do not widen existing unions in place until compatibility tests and consumers are mapped.
- Use explicit version dispatch. Unknown versions and algorithms are rejected or reported indeterminate according to verifier policy; never guessed.
- Do not rewrite database rows, historical receipts, trust bundles, API responses or Shopify assets in Q1.
- Do not add new Cloudflare bindings, secrets, compatibility flags or dependencies in Q1.
- No production key ceremony, key import, rotation or deployment.

## 9. Threat model and acceptance tests

The contract is not accepted until the isolated test suite covers:

1. Unknown algorithm/profile rejected.
2. Profile not approved for requested environment rejected.
3. Algorithm downgrade and profile substitution rejected.
4. Invalid signature does not trigger weaker-algorithm retry.
5. Wrong key ID, issuer, tenant, subject or purpose rejected.
6. Expired, retired, revoked and compromised keys handled at trusted verification time.
7. Registry rollback and stale registry snapshots detected.
8. Non-canonical and malformed encodings rejected.
9. Nested payload mutation changes the digest and invalidates the signature.
10. Hybrid policy rejects missing or invalid required signature.
11. Provider timeout/outage returns explicit failure, never success.
12. Missing trust/timestamp dependency returns INDETERMINATE, not VALID.
13. Legacy Ed25519 receipt fixtures remain verifiable byte-for-byte.
14. ML-KEM round-trip succeeds only through the reviewed encapsulation/decapsulation protocol; wrong context and tampered ciphertext fail.
15. Cross-tenant and cross-jurisdiction key lookup is denied by default.

## 10. Delivery gates

| Gate | Deliverable | Exit condition |
|---|---|---|
| Q0 | Complete cryptographic inventory, call graph, runtime/dependency/test evidence | Every use has purpose, owner, key boundary, caller, deployment status and test status |
| Q1 | This contract, schema proposals, compatibility rules and threat model | Engineering/security review accepts interfaces and legacy invariants |
| Q2 | Isolated provider proof with known-answer and interoperability vectors | Reproducible local tests; no production keys/bindings |
| Q3 | Test-only versioned/hybrid AUPC envelope and independent verifier | Positive/negative matrix passes; legacy fixtures unchanged |
| Q4 | Staging architecture, KMS/HSM, operational and external review | Separate security and deployment approvals |
| Q5 | Optional gradual production adoption | Tenant-by-tenant authorization, rollback and evidence |

Q1 completion does not imply Q0 closure. The current source audit has identified issues requiring remediation in existing crypto paths; those are a separate priority track and must be addressed before any PQC implementation is considered.

## 11. Explicit exclusions

This Q1 work does not:
- implement or enable ML-DSA, ML-KEM or SLH-DSA;
- fix the existing fallback, default HMAC secret, incomplete KEM flow or ephemeral-key issues;
- change Control Gate, SafetyInterlock, AUPC runtime, Durable Objects, D1, R2, Workers or Command Center;
- modify `wrangler.toml`, secrets, CI workflows, payment flows, production resources or Shopify;
- claim quantum-safe, PQC-enabled, quantum-computing, certified or unbreakable status.

## 12. Review checklist

- [ ] Existing Ed25519 AUPC fixtures and verifier contracts identified and frozen.
- [ ] All current signature and KEM call sites mapped.
- [ ] Profile IDs and purpose separation reviewed by security.
- [ ] Key custody and trust registry boundaries approved.
- [ ] Envelope canonicalization and domain separation reviewed.
- [ ] Hybrid acceptance policy justified and independently reviewed.
- [ ] Negative tests and legacy compatibility tests specified.
- [ ] Q0 findings remediated or explicitly risk-accepted before Q2.
- [ ] Separate approval obtained before runtime implementation.

**Decision requested:** approve this as the Q1 design baseline only. Runtime implementation remains blocked pending Q0 closure, security review and a separate explicit authorization.
