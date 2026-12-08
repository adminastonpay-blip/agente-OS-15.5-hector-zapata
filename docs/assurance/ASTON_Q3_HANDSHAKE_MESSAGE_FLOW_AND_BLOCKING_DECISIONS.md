# ASTON Q3 — Handshake Message Flow and Blocking Design Decisions

**Status:** Design review draft; not a protocol specification  
**Scope:** Additive documentation only; no runtime impact  
**Related documents:**
- `docs/architecture/ASTON_Q3_AUTHENTICATED_PQC_SESSION_PROTOCOL.md`
- `docs/assurance/ASTON_Q3_PQC_SESSION_THREAT_MODEL_AND_REVIEW_MATRIX.md`

## 1. Purpose

The Q3 design and threat model establish goals and threats but do not yet define a complete, unambiguous handshake message flow. This document makes that gap explicit and proposes a candidate flow for review. It does not select a final protocol or authorize implementation.

A qualified independent cryptographic reviewer must approve the composition, encodings, key lifecycle, and state machine before any implementation begins.

## 2. Candidate mutual-authentication flow

The following is a discussion model, not a recommendation to implement without review. It assumes the responder can issue a short-lived, session-specific ML-KEM key pair and that each peer has an independently trusted ML-DSA signing identity.

### Precondition — local trust resolution

Each peer resolves:
- the other peer's stable identity and issuer;
- tenant, audience/service, and purpose constraints;
- signing public key, key ID, profile, validity and revocation status;
- trust-registry version and policy version.

The responder prepares a fresh, short-lived ML-KEM encapsulation key pair for this handshake. The private component must be protected, scoped to one session, and destroyed after completion or timeout. Whether this key lifecycle is feasible in the target runtime and custody model is an open gate.

### M1 — ClientHello

Initiator sends:
- protocol name and version;
- exact supported profile identifiers;
- initiator identity and signing key ID;
- intended responder identity and signing key ID;
- tenant, audience/service and purpose;
- fresh session identifier and initiator nonce;
- policy/trust version constraints;
- bounded handshake parameters.

No application data is permitted. The responder rejects unsupported versions, invalid sizes, mismatched tenant/audience, or unapproved profile negotiation.

### M2 — ServerHello + authenticated ephemeral KEM key

Responder sends:
- selected exact profile identifiers;
- responder identity and signing key ID;
- responder nonce;
- session-specific ML-KEM public key and key identifier;
- expiry and policy/trust version;
- responder signature over the precisely specified transcript through M2.

The initiator validates the signature and trust record before using the KEM public key. The signed transcript must bind the original ClientHello, selected profiles, both identities, both nonces, tenant, audience, purpose, ephemeral KEM key, and all version/policy fields.

### M3 — ClientKeyExchange + ClientAuth

Initiator:
1. encapsulates to the authenticated ephemeral ML-KEM public key;
2. forms the canonical transcript including the KEM ciphertext;
3. signs the protocol-defined transcript using its authenticated signing key;
4. sends the ciphertext, initiator signature, and required transcript reference.

Responder verifies the initiator signature and all context bindings, then decapsulates. KEM decapsulation output is not peer authentication. Invalid ciphertext or altered transcript must not result in an ACTIVE session.

### Key schedule — candidate boundary

Only after the exact transcript is fixed and both required peer signatures are verified may the protocol derive:
- initiator-to-responder traffic key;
- responder-to-initiator traffic key;
- initiator key-confirmation key;
- responder key-confirmation key;
- nonce/record context, if required by the reviewed construction.

The KDF, hash, salt, labels, output sizes, and encoding are deliberately unspecified here. A reviewer must define and approve them. The raw KEM shared secret must not be reused directly as an application traffic key.

### M4 — ClientFinished

Initiator sends a key-confirmation value over the exact transcript using its separately derived confirmation key. Responder verifies it in constant-time where applicable.

### M5 — ServerFinished

Responder sends its independent key-confirmation value over the same exact transcript. Initiator verifies it.

Only after both Finished messages verify may either endpoint enter ACTIVE and accept application records.

### ACTIVE and CLOSED

ACTIVE records require authenticated session ID, direction, sequence number, tenant, audience, message type and protocol version. The reviewed AEAD and nonce construction must guarantee uniqueness under each traffic key. Replay, out-of-order, expired, wrong-context, invalid-tag, sequence-exhaustion, or policy-revoked sessions are rejected and closed according to the final state machine.

Any failure before bilateral confirmation transitions to CLOSED. No fallback or retry with a weaker profile is allowed after a cryptographic failure.

## 3. Critical design questions — unresolved blockers

| ID | Decision | Why it blocks implementation |
|---|---|---|
| B01 | Is the responder KEM key one-time/ephemeral or static? | Determines forward-secrecy properties, custody, storage, rotation, and erasure requirements. |
| B02 | How is the ephemeral KEM private key protected and destroyed? | Ordinary garbage collection is not proof of secure erasure; runtime memory and crash behavior matter. |
| B03 | Are both peers required to use ML-DSA-65, or is a hybrid transition profile needed? | Authentication and compatibility semantics must be explicit; no silent substitution. |
| B04 | What exact standardized algorithm revisions and encodings are used? | Provider labels alone are not a wire-format or standards commitment. |
| B05 | What exact bytes are signed in M2 and M3? | Prevents transcript ambiguity, omission, reflection, and unknown-key-share attacks. |
| B06 | What canonical serialization is used? | JSON object ordering, Unicode, numeric representation, duplicate keys, and parser differences can change transcript meaning. |
| B07 | What is the exact KDF and key schedule? | Must prove context binding, directional separation, confirmation-key separation, and domain separation. |
| B08 | What AEAD and nonce construction are used? | Must establish nonce uniqueness, record limits, rekey, and sequence exhaustion behavior. |
| B09 | What exact Finished construction and ordering is used? | Prevents ACTIVE state before both peers demonstrate possession of the derived secret. |
| B10 | How are trust freshness, revocation, and offline registry behavior defined? | Prevents stale or revoked identities from remaining trusted indefinitely. |
| B11 | What are timeout, retry, replay-state, and concurrency semantics? | Prevents races, replay acceptance, state rollback, and resource exhaustion. |
| B12 | What is the failure mapping for KEM implicit rejection? | A decapsulation result must never be treated as proof that the peer is authentic. |

## 4. Required adversarial review scenarios

The independent reviewer must analyze at least:

1. attacker changes any ClientHello field after signature/transcript construction;
2. attacker substitutes responder ephemeral KEM public key;
3. attacker changes KEM ciphertext after initiator signature;
4. attacker replays M1, M2, M3, or Finished messages across sessions;
5. attacker reflects an initiator message into a responder role;
6. valid key from tenant A attempts to establish a session for tenant B;
7. stale or revoked signing key is presented;
8. provider reports algorithm unsupported or fails mid-handshake;
9. responder loses ephemeral session state between M3 and Finished;
10. concurrent duplicate M3 messages race to activate a session;
11. malformed or oversized messages exhaust CPU or memory;
12. one Finished message is missing, duplicated, or has an invalid MAC;
13. endpoint restarts and reuses a session identifier, nonce, key, or sequence number;
14. error responses or telemetry reveal whether a signature, KEM, or confirmation check failed.

## 5. Assurance requirements

Before implementation:
- independent written cryptographic review of the full message flow and composition;
- final protocol specification with immutable wire format and versioning;
- known-answer vectors for transcript, KDF, Finished, AEAD, and full handshake;
- at least two independent implementations interoperating against the same vectors;
- explicit forward-secrecy statement and key-erasure limitations;
- lifecycle design for issuer keys, ephemeral KEM keys, revocation and compromise;
- negative tests for every blocker and threat scenario;
- documented residual risks and reviewer disposition.

A prototype must be isolated from production Worker entry points and production configuration. No deployment or external side effects are authorized by passing these checks.

## 6. ASTON non-regression invariants

This design review does not authorize:
- runtime or production code changes;
- changes to AUPC, Control Gate, SafetyInterlock, permits, adapters, or Ed25519 historical verification;
- D1/DO schema or Wrangler configuration changes;
- production/staging secrets, KMS/HSM configuration, or remote endpoints;
- migrations, re-signing, fallback, or downgrade behavior.

An authenticated session remains a transport capability only. Every governed action must continue through ASTON's existing authorization, approval, permit enforcement, and evidence controls.

## 7. Review disposition

- [ ] Not reviewed
- [ ] Approved with conditions
- [ ] Rejected

Record reviewer identity and qualifications, date, exact protocol revision, scope, findings, severity, remediation, and evidence. This draft cannot approve itself.
