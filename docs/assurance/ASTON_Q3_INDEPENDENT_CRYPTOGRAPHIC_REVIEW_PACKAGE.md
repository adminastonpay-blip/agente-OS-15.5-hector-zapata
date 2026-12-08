# ASTON Q3 — Independent Cryptographic Review Package

**Status:** REVIEW REQUIRED — NO-GO for protocol implementation  
**Scope:** Documentation only. No runtime, dependency, key, secret, schema, binding, Wrangler, AUPC, Control Gate, SafetyInterlock, staging, or production changes.

## 1. Decision requested

ASTON needs an independent cryptographic review before any Q3 authenticated post-quantum session protocol is implemented.

The reviewer is asked to decide whether ASTON should:

1. use a standardized secure-channel protocol and configure a supported post-quantum hybrid TLS 1.3 key exchange; or
2. justify a bespoke application-layer handshake only if a documented requirement cannot be met by a standardized protocol.

**Initial engineering recommendation:** prefer standardized TLS 1.3 hybrid key establishment for transport confidentiality and server authentication. Do not treat ASTON's candidate M1–M5 flow as an approved handshake. Retain ASTON-specific identity, tenant, purpose, authorization, approval, permit, evidence, and receipt semantics at the application/governance layer. A cryptographic session must never grant permission to execute an ASTON action.

## 2. Standards baseline to review

The review must use the current primary specifications, not implementation folklore:

- **IETF RFC 10024 (August 2026), Standards Track:** defines TLS 1.3 hybrid groups X25519MLKEM768, SecP256r1MLKEM768, and SecP384r1MLKEM1024. Evaluate the exact group, supported TLS stack, interoperability, and deployment constraints before selecting one.
- **IETF RFC 9954 (July 2026), Informational:** provides the hybrid key-exchange framework for TLS 1.3.
- **NIST FIPS 203:** standardizes ML-KEM key encapsulation.
- **NIST FIPS 204:** standardizes ML-DSA digital signatures.

References:
- https://www.rfc-editor.org/rfc/rfc10024
- https://www.rfc-editor.org/rfc/rfc9954
- https://csrc.nist.gov/pubs/fips/203/final
- https://csrc.nist.gov/pubs/fips/204/final

The existence of a standard does not prove that a particular Cloudflare Workers runtime, TLS termination path, client library, or deployment profile supports it. That must be tested and evidenced separately.

## 3. Why the bespoke M1–M5 design remains NO-GO

The candidate flow in `ASTON_Q3_HANDSHAKE_MESSAGE_FLOW_AND_BLOCKING_DECISIONS.md` and the transcript sketch in `ASTON_Q3_PREIMPLEMENTATION_READINESS_REVIEW.md` are discussion artifacts only.

They leave cryptographic construction choices unresolved, including:
- canonical wire encoding and strict parsing;
- transcript construction and domain separation;
- exact signature and KEM profiles;
- identity-to-key binding, trust resolution, rotation, expiry, and revocation;
- key derivation and directional key separation;
- AEAD selection, nonce construction, sequence numbers, and record limits;
- key confirmation and failure behavior;
- replay, downgrade, cross-tenant, cross-audience, and cross-protocol defenses;
- session resumption, rekeying, termination, and key erasure;
- interoperability, test vectors, side-channel review, and formal protocol analysis.

Do not copy placeholder hash/transcript formulas into runtime code. Do not invent a combiner or KDF. Do not add a classical fallback after a PQC failure.

## 4. Separation of responsibilities

| Layer | Responsibility | Must not imply |
|---|---|---|
| TLS / secure channel | Peer authentication as configured, transport confidentiality and integrity, standardized key establishment | ASTON action authorization |
| ASTON identity and trust | Resolve actor/workload identity, tenant, issuer and key status | Permission to perform every action |
| Control Gate / SafetyInterlock | Policy decision, approval requirements, action-bound permit | Successful external side effect |
| Adapter boundary | Enforce one-use permit against exact action and target | Trust in caller-supplied success |
| AUPC / evidence | Bind execution, outcome evidence, provenance and verification | Validity beyond the evidence and trust policy actually checked |

A valid authenticated session is not an authorization token. Existing Ed25519 verification and existing production governance paths must remain compatible and unchanged.

## 5. Reviewer questions

The independent reviewer should answer each question with evidence and a clear disposition:

1. Is RFC 10024 TLS 1.3 hybrid key establishment sufficient for ASTON's actual transport threat model?
2. Is any application-layer handshake necessary after TLS, and what concrete requirement justifies it?
3. Which hybrid group is appropriate for the deployment constraints, and what compatibility/performance trade-offs apply?
4. Where does TLS terminate in the actual Cloudflare/client topology? Which hops remain outside that protection?
5. How are application identities and signing keys bound to trusted issuers, tenant, audience, and lifecycle?
6. Does ASTON need ML-DSA application signatures in addition to TLS authentication? If yes, what exact objects are signed and how are keys resolved and revoked?
7. What downgrade, cross-protocol, replay, reflection, unknown-key-share, and tenant-confusion cases must be rejected?
8. What runtime/library evidence is required before enabling a PQ/T profile?
9. Which negative tests, known-answer vectors, interoperability tests, and independent implementations are mandatory?
10. What is the safest migration/rollout strategy that does not alter existing Ed25519 receipts or active production paths?
11. What operational controls are required for key custody, rotation, incident response, observability, and rollback?
12. What claims may ASTON accurately make after the review, and which require separate certification or audit?

## 6. Required evidence before any implementation proposal

- Written review by an independent cryptographer/protocol engineer who did not author the candidate design.
- Explicit choice between standardized TLS hybrid transport and a justified bespoke application protocol.
- Threat model and trust-boundary diagram for the real deployment topology.
- Exact algorithm/profile and library/runtime compatibility evidence.
- Defined key lifecycle and identity-to-key trust model.
- Protocol-level negative test plan and interoperable test vectors.
- Side-channel and implementation review plan.
- Non-regression plan for Ed25519, Control Gate, SafetyInterlock, AUPC, tenant isolation, and audit records.
- Staged rollout and independently disableable feature flag, with no automatic downgrade.
- Separate authorization before code changes or deployment.

## 7. Non-regression invariants

- No migration, rewrite, or replacement of working ASTON OS 15.5 components.
- No change to current Ed25519 production verification or existing receipts.
- No new production crypto path from this document.
- No production key generation, storage, export, or rotation.
- No new Worker binding, route, secret, database schema, or deployment.
- No changes to Control Gate, SafetyInterlock, AUPC, adapters, or authorization decisions.
- No remote staging or production traffic in a design review.
- Preserve default-deny, tenant isolation, least privilege, human approval, auditability, and fail-closed behavior.

## 8. Review outcome template

The reviewer should return:
- **Disposition:** APPROVE FOR DETAILED DESIGN / REVISE / REJECT.
- **Preferred architecture:** standardized TLS hybrid / bespoke application protocol / no PQC session change yet.
- **Exact standards and profiles:** with version and rationale.
- **Unresolved risks:** ranked by severity and exploitability.
- **Required design changes:** with references to exact sections.
- **Required tests and evidence:** before implementation.
- **Explicit non-goals:** what the review does not certify.

**Current ASTON disposition remains NO-GO.** This package requests an independent review; it does not claim that a reviewer has been engaged, that the design is secure, or that ASTON is PQC-ready in production.
