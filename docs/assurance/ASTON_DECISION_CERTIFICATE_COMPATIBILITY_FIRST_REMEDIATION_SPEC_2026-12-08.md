# DecisionCertificate Compatibility-First Remediation Specification

**Status:** Proposal for review — documentation only  
**Scope:** Q0 evidence integrity / provenance certificates  
**Runtime impact:** None in this change  
**Migration impact:** None in this change  
**Production impact:** None in this change  
**Date:** 2026-12-08

## 1. Purpose

Define a safe, compatibility-first correction for the current DecisionCertificate behavior: signing may fail while issuance continues, signature fields are optional, and retrieval paths do not independently establish signature validity.

This document is a design contract, not evidence that the proposed controls are implemented or deployed.

## 2. Confirmed baseline and boundaries

The current repository characterization found that:

- DecisionCertificate.signature and sig_alg are optional.
- issueCertificate() catches signing errors and can persist/return a certificate without a signature.
- Existing characterization tests explicitly cover persistence when signing is unavailable.
- Certificate retrieval paths return stored records without independently verifying the certificate signature.
- Existing code uses ephemeral signing identity material; no stable certificate signer key reference was established by the reviewed call path.
- This finding concerns evidence assurance. It is not proof that a certificate was forged or that an unauthorized actor issued one.

The audit was bounded to the reviewed repository and paths. It does not establish behavior in uninspected external consumers or deployments.

## 3. Compatibility invariants

1. Do not delete, rewrite, silently re-sign, or mutate historical certificate records.
2. Historical records remain retrievable under their existing tenant access controls.
3. A historical record without sufficient signature/trust metadata MUST be classified as `legacy_unverified` and verifier result `INDETERMINATE`.
4. A historical record with a signature may be classified as verified only after verification against the historically applicable public key, algorithm/profile, canonical payload, and trust/validity evidence. Missing evidence means `INDETERMINATE`, not VALID.
5. Never infer trust from a stored `sig_alg` label alone.
6. New issuance must not report success if required signing or durable persistence fails.
7. No change may weaken tenant isolation, authorization, approval requirements, or existing access controls.

## 4. Proposed certificate envelope for new records

New certificates should carry an explicit, versioned envelope. Exact field names are implementation decisions, but the semantic fields are mandatory:

- schema_version and canonicalization_profile;
- certificate_id and issuance timestamp;
- tenant_id and authenticated actor/principal reference;
- decision_id, decision outcome, purpose, and policy/version reference;
- evidence and context digests, with an explicit digest algorithm identifier;
- replay/idempotency reference where applicable;
- signature algorithm/profile identifier;
- stable signer key_id and trust-registry reference;
- signature bytes/encoding;
- optional trusted timestamp or timestamp-evidence reference, if required by the assurance profile.

The signed canonical payload MUST bind every security-relevant field above, including tenant, actor, outcome, evidence/context digests, policy/version, timestamp, replay reference, schema/canonicalization version, algorithm/profile, and key_id. Fields excluded from the signed payload must be explicitly documented as non-authoritative presentation metadata.

Canonicalization must be deterministic, versioned, test-vector-backed, and reject ambiguous encodings, duplicate keys, unsupported fields where prohibited, and invalid types. Do not invent a custom cryptographic primitive or assume JSON.stringify alone is a canonicalization standard.

## 5. Issuance requirements

For new records:

- Select an explicit approved signing profile through trusted configuration/policy; do not silently choose a fallback algorithm.
- Resolve a stable signer key reference from an approved trust/key-management boundary.
- Require a key_id and public-key trust record suitable for independent verification.
- Fail closed if the signer is unavailable, the selected algorithm is unsupported, signing fails, or required trust metadata cannot be resolved.
- Do not create a success-shaped certificate with omitted signature fields after a signing error.
- Do not downgrade from one algorithm to another inside a single issuance attempt. Any algorithm transition must be an explicit, versioned policy decision and produce an accurately labelled profile.
- Persist the certificate and its required issuance metadata atomically where the storage design permits. If persistence cannot be confirmed, return an issuance failure; do not report a successful durable issuance.
- Preserve idempotency/replay protections and ensure retries cannot produce conflicting authoritative records.

This specification does not authorize enabling ML-DSA, ML-KEM, SLH-DSA, or any PQC algorithm in production. Algorithm selection requires separate implementation, platform compatibility, interoperability, key custody, and independent review evidence.

## 6. Independent verification contract

Verification must be performed independently of the issuance code path and must return exactly one of:

- `VALID`: cryptographic signature and all required trust, scope, tenant, key-validity, revocation, canonicalization, digest, and timestamp checks succeeded.
- `INVALID`: sufficient evidence exists to establish a cryptographic or policy-integrity failure, such as a bad signature, altered signed field, wrong tenant binding, or revoked key at the relevant time.
- `INDETERMINATE`: required evidence is missing or unavailable, including unknown key, absent signature, unsupported profile, unavailable trust registry, or unverifiable timestamp where required.

A verifier must never convert missing evidence or infrastructure errors into VALID. API responses and downstream consumers must preserve this distinction. A stored record is not trusted merely because it was issued by an internal route or retrieved from D1.

## 7. Historical verification and presentation

- Additive status metadata may be computed at read time; do not rewrite historical rows solely to add a status.
- If a compatibility projection is needed, keep the original stored payload intact and expose a separate verification result.
- Historical Ed25519 records may be verified only if the exact public key, key identity, canonical signed bytes/profile, and applicable validity/revocation evidence can be established.
- Never re-sign historical certificates and present the new signature as if it were the original issuance signature.
- User interfaces, reports, exports, and APIs must label legacy/unverified records plainly and must not aggregate them as verified evidence.

## 8. Consumer and dependency inventory before runtime work

Before implementation, inventory every producer, reader, exporter, report, replay path, risk/underwriting consumer, API client, and external integration that reads or interprets DecisionCertificate fields.

For each consumer, record:
- whether it requires a certificate to exist;
- whether it checks signature presence;
- whether it verifies the signature independently;
- whether it treats decision_id or certificate presence as proof;
- how it handles legacy_unverified, INVALID, and INDETERMINATE;
- tenant and authorization boundaries;
- compatibility expectations for stored records and response schemas.

No consumer may treat certificate existence, an identifier, or a successful database read as proof of authenticity.

## 9. Required test matrix

### Issuance
- signer missing/unavailable: fail closed; no success-shaped record;
- signing error: fail closed;
- unknown or unapproved signing profile: reject;
- key_id/trust reference missing: reject;
- persistence failure: report issuance failure;
- duplicate/replayed request: deterministic idempotent behavior;
- concurrent issuance for the same idempotency key: no conflicting authoritative records.

### Verification
- valid signature and trusted key: VALID;
- absent signature: INDETERMINATE;
- unknown key or unavailable trust registry: INDETERMINATE;
- revoked key: INVALID when revocation evidence establishes invalidity at the relevant time;
- altered tenant, actor, outcome, evidence digest, policy reference, timestamp, replay key, or key_id: INVALID;
- unsupported algorithm/canonicalization profile: INDETERMINATE;
- invalid signature: INVALID;
- required timestamp evidence unavailable: INDETERMINATE;
- cross-tenant retrieval or verification attempt: denied or safely isolated, without leaking record contents.

### Historical compatibility
- existing unsigned records remain retrievable but classify as legacy_unverified / INDETERMINATE;
- historical signed records are VALID only when all original verification material is available;
- no historical record is silently rewritten or re-signed;
- existing consumers receive an explicitly versioned compatibility contract.

Tests must include deterministic canonicalization vectors and negative cases. Test results must be attached to the implementation PR; this design document itself does not claim tests were run.

## 10. Rollout gates

Runtime implementation must not begin until all of the following are satisfied:

1. Consumer inventory is complete and reviewed.
2. Certificate schema and canonicalization profile are versioned.
3. Historical verification feasibility is documented, including known gaps.
4. Signer custody, key lifecycle, trust registry, revocation, and timestamp dependencies are defined and independently reviewed.
5. API compatibility and client migration strategy are approved.
6. Tests cover issuance, verification, tenant isolation, replay, persistence failure, and legacy records.
7. Staging evidence demonstrates the complete path without production credentials or side effects.
8. Production rollout has a separate explicit approval and rollback plan.

## 11. Explicit non-goals

This proposal does not:
- change runtime code or database schemas;
- migrate or rewrite ASTON OS 15.5;
- deploy or configure Cloudflare resources;
- create or rotate credentials;
- enable a new cryptographic algorithm;
- assert that current production certificates are all invalid;
- certify the overall AUPC trust chain as operational.

## 12. Acceptance decision

Reviewers should approve or amend this contract before a separate implementation proposal is opened. The next implementation unit, if approved, should be narrowly scoped to a versioned certificate envelope and fail-closed issuance, preserving historical reads and adding an independent verifier without changing unrelated AUPC or PCE flows.
