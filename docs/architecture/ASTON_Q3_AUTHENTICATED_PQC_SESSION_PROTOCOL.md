# ASTON Q3 — Authenticated Post-Quantum Session Protocol Design

**Document type:** Additive protocol design proposal  
**Status:** Draft — cryptographic and security review required  
**Baseline:** ASTON OS 15.5; preserve all current runtime contracts  
**Scope:** Design only; no runtime implementation or production enablement

## 1. Objective

Define a reviewable protocol boundary for using the isolated ML-KEM-768 and ML-DSA-65 primitives in an authenticated, replay-resistant session. Q2 proved primitive operations in a dedicated local workerd Worker. It did not create a secure channel.

This document is a proposal, not an implementation or a claim of quantum-safe production security.

## 2. Non-negotiable constraints

1. No migration, rewrite, or replacement of working ASTON OS 15.5 components.
2. No changes to AUPC, Control Gate, SafetyInterlock, existing Ed25519 verification, D1/DO schemas, production Wrangler configuration, payments, or Shopify.
3. The Q2 lab remains isolated and test-only.
4. Every algorithm and protocol version is explicit; no silent downgrade or fallback.
5. Authentication, key establishment, key derivation, encryption, and authorization are separate controls.
6. A cryptographically valid session does not grant application permission. Control Gate and SafetyInterlock remain authoritative for actions.
7. Missing trust material or failed verification never becomes success.

## 3. Proposed protocol components

### 3.1 Identity and trust resolution

Before session establishment, each peer resolves the other peer's identity through an independently trusted key record containing:

- stable key ID and issuer;
- tenant and subject binding;
- explicit signature profile and public-key encoding;
- validity interval, lifecycle status and revocation state;
- registry version and trust-policy version.

ML-DSA-65 is the proposed PQC authentication profile for a future test profile. Existing Ed25519 identities and historical receipts remain supported under their existing contracts. A hybrid transition profile must be separately specified; neither signature is silently substituted for the other.

### 3.2 Key establishment

The initiator obtains an authenticated ML-KEM-768 recipient public key and performs encapsulation. The recipient decapsulates using an opaque private-key reference held outside application memory where feasible.

The protocol must bind the KEM ciphertext and all negotiated parameters into a transcript. A KEM shared secret is key material only; it is not application encryption and must not be logged, serialized into receipts, or returned to ordinary application code.

### 3.3 Transcript and context binding

The canonical transcript must include, at minimum:

- protocol name and version;
- initiator and responder identities and key IDs;
- tenant and intended service/audience;
- exact KEM and signature profile IDs;
- KEM ciphertext and recipient key ID;
- fresh session identifiers and nonces;
- negotiated AEAD and KDF identifiers;
- expiry and protocol policy version.

Use domain-separated encodings with deterministic length-prefixing or a formally specified canonical format. Do not rely on ambiguous JSON serialization. Every security-relevant field must be covered by signature and key derivation context.

### 3.4 Key derivation

Derive independent directional traffic keys from the KEM shared secret using a reviewed HKDF construction and the authenticated transcript hash as context. Use distinct labels for initiator-to-responder and responder-to-initiator keys, nonce material, and key-confirmation keys.

Exact hash, salt rules, output lengths, and labels remain subject to cryptographic review and test vectors before implementation. Never reuse the raw KEM shared secret directly as an AEAD key.

### 3.5 Peer authentication and key confirmation

Each peer signs the same protocol-defined transcript with its own authenticated signing key. The recipient verifies the peer signature against the resolved key record and policy.

Both peers then exchange key-confirmation MACs over the transcript using a separately derived confirmation key. No application data is accepted before both authentication and key confirmation succeed.

A signature over a transcript must be domain-separated from signatures used for AUPC receipts, permits, or other ASTON purposes.

### 3.6 Application-data protection

Only after authentication and key confirmation may peers exchange application data using an approved AEAD profile. Each record must authenticate:

- session ID;
- direction;
- monotonically increasing sequence number;
- message type and protocol version;
- tenant and audience context.

The receiver rejects duplicate, out-of-window, wrong-direction, expired, or context-mismatched records. Nonce construction and sequence exhaustion behavior must be formally specified and tested.

## 4. State machine

1. **INIT** — validate protocol version and local policy.
2. **TRUST_RESOLVED** — resolve peer identity, key status, tenant and trust policy.
3. **KEM_ESTABLISHED** — encapsulate/decapsulate using the exact approved profile.
4. **TRANSCRIPT_AUTHENTICATED** — verify both peer signatures over the same transcript.
5. **KEY_CONFIRMED** — verify bilateral key-confirmation messages.
6. **ACTIVE** — accept AEAD-protected records with replay and context checks.
7. **CLOSED** — expiry, explicit close, policy revocation, sequence exhaustion, or protocol error.

Any failure transitions to CLOSED. No transition may skip a state. A session in ACTIVE state still cannot bypass ASTON application authorization or approval gates.

## 5. Required negative behavior

The implementation must fail closed for:

- unknown protocol or algorithm profile;
- revoked, expired, wrong-tenant or wrong-audience keys;
- changed transcript fields or KEM ciphertext;
- invalid or missing peer signatures;
- failed key confirmation;
- repeated or out-of-window sequence numbers;
- AEAD tag failure;
- stale registry/trust snapshot where policy requires freshness;
- provider unavailability or unsupported algorithms.

There is no retry using a weaker algorithm after any cryptographic failure. Compatibility negotiation, if ever allowed, occurs before key establishment under an explicit signed policy and produces an auditable selected-profile record.

## 6. Test and assurance plan

Before any implementation is considered:

- obtain independent cryptographic review of protocol composition and threat model;
- define exact standards revisions, encodings, KDF, AEAD and nonce construction;
- publish fixed known-answer vectors for KEM, signatures, transcript, KDF, key confirmation and AEAD;
- test cross-implementation interoperability;
- test transcript mutation, identity substitution, cross-tenant and cross-audience attacks;
- test replay, reordering, truncation, reflection, downgrade and key-compromise scenarios;
- test key rotation, revocation, historical verification and trust-registry outage behavior;
- test resource exhaustion, malformed inputs and provider failure;
- verify no shared secrets, private keys, or sensitive plaintext leak into logs, traces, receipts or crash reports.

The independent verifier must distinguish VALID, INVALID and INDETERMINATE. Missing trust evidence is never VALID.

## 7. ASTON integration boundary

If separately approved in the future, this protocol would be an optional transport/session capability behind a narrow adapter. It would not replace:

- Control Gate policy decisions;
- SafetyInterlock approvals;
- one-use action-bound permits;
- adapter-side permit enforcement;
- AUPC issuance and independent verification;
- existing Ed25519 historical verification.

The authenticated session proves peer/session properties only. It does not prove that a requested action is authorized, approved, executed, or evidenced.

## 8. Exit criteria before code

No runtime code is authorized by this document. A later implementation proposal requires:

1. independent protocol review and approved threat model;
2. exact immutable profile and wire-format specification;
3. known-answer vectors and interoperability plan;
4. key custody, revocation and trust-root design;
5. isolated test harness and negative tests;
6. explicit approval for any later staging integration.

## 9. Explicit non-claims

This design is not a deployed secure channel, not a production PQC migration, not a hybrid-signature implementation, not KMS/HSM integration, not a certification, and not quantum-computing hardware integration.
