# ASTON Q3 — PQC Session Threat Model and Security Review Matrix

**Document type:** Threat-model draft and review checklist  
**Status:** Draft — requires independent cryptographic review  
**Baseline:** ASTON OS 15.5; additive design only  
**Scope:** Proposed Q3 authenticated ML-KEM/ML-DSA session protocol  
**Runtime impact:** None; no code, tests, schemas, bindings, keys, dependencies, or deployments changed

## 1. Purpose and limits

This document identifies assets, trust boundaries, adversaries, failure modes, and evidence required before any implementation of the Q3 session protocol.

It is a structured engineering threat-model draft, not an independent audit, formal verification, certification, or proof that the proposed protocol is secure. Protocol composition, exact wire format, cryptographic parameters, and implementation must be reviewed by qualified independent cryptographers before code is authorized.

Q2 established isolated local workerd primitive tests for ML-DSA-65 and ML-KEM-768. Q3 specifies a proposed session protocol. Neither establishes a production-ready quantum-safe channel.

## 2. Security objectives

The proposed protocol must provide, subject to independent review:

1. Peer authentication bound to stable, independently resolvable identities.
2. Confidentiality and integrity of application records after mutual authentication and key confirmation.
3. Tenant, audience, purpose, and protocol-version binding.
4. Resistance to replay, reflection, downgrade, transcript substitution, and cross-session confusion.
5. Explicit key lifecycle, revocation, expiry, and historical trust semantics.
6. Fail-closed behavior when cryptographic operations, providers, trust roots, or policy data are unavailable.
7. Clear separation between secure transport and ASTON application authorization.

A secure session MUST NOT imply permission to execute an action. Control Gate, SafetyInterlock, approval workflows, one-use action-bound permits, adapter enforcement, and AUPC evidence remain separate authoritative controls.

## 3. Assets and security properties

| Asset | Security property | Main exposure |
|---|---|---|
| Long-term private signing keys | Confidentiality, integrity, controlled use | Key theft, unauthorized signing |
| ML-KEM private keys | Confidentiality, lifecycle integrity | Decapsulation oracle, key extraction |
| Public-key trust records | Authenticity, tenant/issuer binding, freshness | Substitution, stale or revoked keys |
| KEM shared secret | Confidentiality, session isolation | Logging, memory exposure, reuse |
| Derived traffic keys | Confidentiality, directional separation | Weak KDF context, key/nonce reuse |
| Session transcript | Integrity, unambiguous encoding | Field omission, canonicalization ambiguity |
| Session state and counters | Integrity, anti-replay | Rollback, race, duplicate acceptance |
| Application records | Confidentiality, integrity, context binding | AEAD misuse, replay, cross-tenant delivery |
| Trust/policy snapshots | Authenticity, version integrity | Rollback, stale policy |
| Audit metadata | Integrity, minimization | Secret leakage, misleading evidence |

## 4. Trust boundaries

- **Peer process boundary:** each endpoint may be compromised independently.
- **Key custody boundary:** private keys should remain in an approved KMS/HSM or isolated signer; application code should use opaque references.
- **Trust registry boundary:** public key records and revocation state must be authenticated and versioned; transport security alone is not a trust root.
- **Provider boundary:** cryptographic provider behavior, algorithm availability, and version are not implicitly trusted.
- **Network boundary:** messages may be observed, delayed, duplicated, reordered, truncated, modified, or injected.
- **Tenant boundary:** identifiers and policy context must be cryptographically bound, not trusted from unverified headers.
- **ASTON authorization boundary:** authenticated peers remain subject to existing governance controls for every sensitive action.

## 5. Adversary model

Assume an attacker may:

- control or observe the network;
- initiate sessions and submit malformed or oversized inputs;
- replay, reorder, reflect, truncate, or modify messages;
- possess a valid identity from another tenant or audience;
- exploit stale, revoked, substituted, or incorrectly scoped public-key records;
- cause provider unavailability or algorithm capability mismatch;
- compromise one endpoint or one signing key;
- attempt downgrade to a weaker profile or legacy protocol;
- exploit concurrent requests and state rollback;
- inspect application logs, traces, crash reports, and test artifacts;
- exploit parser/canonicalization ambiguity;
- exploit cross-protocol signature reuse.

Out of scope for this draft: protection against a fully compromised endpoint during an active session, side-channel resistance of a specific provider, and claims about future quantum attacks beyond the standardized security properties of the selected algorithms. These require explicit treatment in the final implementation threat model.

## 6. Threat register and required mitigations

| ID | Threat | Required mitigation / evidence |
|---|---|---|
| T01 | Peer identity substitution | Verify signatures against independently resolved issuer/key records; bind both identities and key IDs into transcript. |
| T02 | Cross-tenant or cross-audience session | Bind tenant, audience, service, and purpose in signed transcript and KDF context; negative cross-tenant tests. |
| T03 | Downgrade to weaker algorithm | Exact profile IDs; authenticated negotiation; reject unknown profiles; no retry with weaker algorithm after failure. |
| T04 | Transcript substitution or field omission | Formal canonical wire encoding; domain separation; mutation tests for every field. |
| T05 | KEM ciphertext tampering | Authenticated transcript, KEM decapsulation handling per standard, key confirmation; never treat implicit rejection as successful authentication. |
| T06 | Reflection or unknown-key-share | Role-specific transcript labels, initiator/responder identities, directional keys, role-bound signatures. |
| T07 | Replay or reordering | Fresh session IDs/nonces, authenticated sequence numbers, bounded replay window, durable policy where needed. |
| T08 | Key/nonce reuse | Unique session key schedule, directional keys, formal nonce construction, sequence exhaustion closure. |
| T09 | Invalid peer signature | Fail closed; no application data until both required peer authentications pass. |
| T10 | Missing or forged key confirmation | Separate confirmation key and transcript MAC; no ACTIVE state until bilateral confirmation. |
| T11 | Stale/revoked key or registry rollback | Authenticated registry version, validity/revocation checks, defined freshness and offline behavior. |
| T12 | KDF context confusion | Reviewed HKDF construction with protocol, identities, roles, tenant, audience, suite and transcript hash. |
| T13 | AEAD misuse | Reviewed AEAD, unique nonces, authenticated metadata, strict tag verification and key separation. |
| T14 | Provider downgrade or hidden fallback | Provider/profile pinning; explicit errors; telemetry on provider/profile; no fallback after operation failure. |
| T15 | Key exfiltration or signing oracle | KMS/HSM/isolated signer, scoped key references, authorization, rate limits, audit and key rotation. |
| T16 | Resource exhaustion | Input bounds, rate limits, concurrency caps, bounded parsing and expensive-operation budgets. |
| T17 | Error oracle / secret leakage | Uniform externally safe errors; detailed internal reason codes without secret material; log redaction tests. |
| T18 | Cross-protocol signature reuse | Distinct domain-separation strings and purpose-bound signing contexts. |
| T19 | Session state rollback/race | Atomic state transitions and replay-counter updates; concurrency and restart tests. |
| T20 | Endpoint compromise | Explicit residual-risk statement, short session lifetimes, revocation, isolation and incident response. |

## 7. Required protocol decisions before implementation

These are unresolved and MUST be fixed in a reviewed specification, not left to provider defaults:

- exact ML-KEM and ML-DSA standards revisions and parameter sets;
- public key, signature, ciphertext, and message encodings;
- canonical transcript serialization and length-prefix rules;
- signature domain-separation strings and exact signed bytes;
- trust registry format, issuer hierarchy, revocation and freshness semantics;
- KDF hash, salt construction, labels, output lengths, and context encoding;
- AEAD algorithm, nonce construction, record limits, and rekey/close behavior;
- key confirmation format and bilateral ordering;
- protocol negotiation and explicit downgrade policy;
- session lifetime, replay-window size, sequence exhaustion behavior;
- provider identity, version pinning, and error semantics;
- KMS/HSM interface, key backup, rotation, compromise and destruction procedures;
- offline verifier behavior and VALID / INVALID / INDETERMINATE reason mapping.

No production or staging implementation should begin while these decisions remain ambiguous.

## 8. Required test evidence

### Primitive and known-answer tests
- standardized ML-KEM and ML-DSA known-answer vectors;
- malformed key, signature, ciphertext, and encoding tests;
- cross-implementation interoperability vectors.

### Protocol composition tests
- full handshake positive vectors;
- transcript mutation for every field;
- identity, tenant, audience, role, and purpose substitution;
- reflection, unknown-key-share, downgrade, replay, reordering, truncation;
- key confirmation failure and invalid signature;
- KDF context and directional-key separation;
- AEAD tag failure, nonce uniqueness, sequence exhaustion;
- provider unavailable, provider version mismatch, revoked key, stale registry.

### Operational and privacy tests
- concurrent handshakes and replay races;
- worker restart and state persistence behavior;
- resource-exhaustion and oversized-message limits;
- no secret leakage into logs, traces, receipts, metrics, exceptions, or artifacts;
- key rotation, revocation, compromise and recovery drills.

### ASTON non-regression tests
- existing Ed25519 historical verification unchanged;
- AUPC issuance/verifier unchanged;
- Control Gate and SafetyInterlock authorization semantics unchanged;
- one-use permits remain action-bound and replay-resistant;
- tenant isolation unchanged;
- no production Wrangler or schema changes.

## 9. Assurance gates

| Gate | Exit evidence | Authorization |
|---|---|---|
| G0 — Design completeness | Exact protocol, threat model, wire format, and residual risks | Architecture/security review |
| G1 — Independent crypto review | Written review by qualified independent reviewers; issues resolved | Explicit user approval for isolated implementation |
| G2 — Isolated prototype | Vectors, negative tests, interoperability, fail-closed behavior | Separate approval for any staging experiment |
| G3 — Staging readiness | Key custody, monitoring, revocation, incident response, threat-model closure | Explicit staging authorization |
| G4 — Production readiness | Independent assessment, operational controls, legal/compliance review, rollback plan | Separate explicit production authorization |

Passing one gate does not automatically authorize the next.

## 10. ASTON invariants and non-goals

- No changes to existing production cryptographic paths in this phase.
- No AUPC envelope migration or re-signing of historical receipts.
- No replacement of Ed25519 verification.
- No changes to Control Gate, SafetyInterlock, permits, adapters, D1/DO schemas, or production configuration.
- No use of a secure session as a substitute for action authorization.
- No claim of quantum-computing integration, quantum supremacy, quantum-safe certification, or production PQC readiness.

## 11. Independent review checklist

A reviewer should explicitly answer:

1. Is the handshake composition sound for the stated threat model?
2. Are signatures and KDF bound to exactly the same unambiguous transcript?
3. Are identity, roles, tenant, audience, purpose, and protocol version cryptographically bound?
4. Are downgrade, reflection, unknown-key-share, replay, and cross-protocol attacks addressed?
5. Are KEM implicit-rejection semantics handled without treating them as peer authentication?
6. Are KDF, AEAD, nonce, and key-confirmation choices correct and fully specified?
7. Are key lifecycle, trust freshness, revocation, and compromise behavior sufficient?
8. Are error paths fail-closed without secret leakage or downgrade?
9. Are resource limits and concurrency/state semantics adequate?
10. Does the design preserve ASTON's independent authorization and evidence controls?

**Review disposition:** Not reviewed / Approved with conditions / Rejected. Reviewer identity, qualifications, date, scope, findings, and remediation evidence must be recorded. This document does not self-approve.
