# ASTON Sovereign Trust Capabilities — Additive Architecture v1

**Document type:** Architecture proposal and engineering decision record  
**Status:** Draft — security and engineering review required  
**Baseline:** ASTON OS 15.5  
**Implementation status:** Documentation only; no runtime implementation is authorized by this document  
**Relationship:** Complementary to the crypto-agility architecture in PR #201; does not replace or amend its cryptographic contracts

## 1. Executive decision

Define three optional capabilities that can differentiate ASTON through measurable, independently reviewable trust assurance:

1. **Quantum Exposure Intelligence (QEI):** evidence-based inventory and prioritization of cryptographic exposure and migration dependencies.
2. **Trust Continuity Guardian (TCG):** verification that trust, historical evidence, and explicit algorithm policies remain coherent across key, provider, algorithm, model, and environment changes.
3. **Sovereign Trust Simulator (STS):** isolated, deterministic scenario testing using synthetic fixtures to evaluate failure handling before changes reach real systems.

These capabilities are intended to make ASTON a system that can assess, preserve, test, and prove trust continuity, rather than merely advertise support for post-quantum algorithms.

This is a design proposal, not a claim that these capabilities are implemented, certified, quantum-safe, or unique to ASTON. Competitor differentiation must be validated through product and prior-art research.

## 2. Non-negotiable preservation rules

1. Preserve ASTON OS 15.5 behavior and all existing production contracts.
2. No migration, rewrite, replacement, broad refactor, or changes to existing cryptographic paths.
3. No changes to Control Gate, SafetyInterlock, AUPC issuance/verification, Ed25519 historical verification, Durable Execution, production Worker routes, bindings, D1/DO schemas, secrets, keys, or deployment configuration as part of this proposal.
4. No automatic algorithm fallback, downgrade, key rotation, re-signing, or policy mutation.
5. No capability may authorize or execute an external side effect.
6. No capability may write to production state. Initial integrations are read-only; simulator inputs and outputs remain isolated.
7. Unknown, unavailable, malformed, revoked, or untrusted cryptographic profiles must never be reported as VALID.
8. Missing evidence must produce an explicit INDETERMINATE or INSUFFICIENT_EVIDENCE result, not a positive assurance claim.
9. Every new module must be independently disableable without changing core behavior.
10. No production rollout without a separate change proposal, threat model, test evidence, rollback plan, and explicit approval.

## 3. Logical architecture boundary

The three capabilities sit outside the existing execution and authorization core.

- QEI consumes approved inventory metadata and configuration descriptors; it does not read private key material or secret values.
- TCG consumes public trust metadata, profile policies, public keys or opaque references where explicitly authorized, and historical evidence verification results.
- STS consumes synthetic fixtures and explicitly exported, sanitized test cases; it does not connect to production write paths.

The modules communicate through versioned, read-only contracts. They may emit reports and integrity-protected assessment records only after a future design review. They do not issue permits, change approvals, create production keys, or call external adapters that cause side effects.

### Conceptual flow

Approved metadata / sanitized evidence  
→ QEI: inventory and exposure assessment  
→ TCG: trust-policy and continuity verification  
→ STS: isolated scenario evaluation  
→ Assessment report + evidence references

This flow is conceptual. It does not introduce a new Worker, Durable Object, database, queue, binding, or service in this phase.

## 4. Capability A — Quantum Exposure Intelligence (QEI)

### Purpose

Build a defensible map of cryptographic exposure and transition dependencies, distinguishing observed facts from estimates and unknowns.

### Inputs (read-only, allowlisted)

- Algorithm and parameter-set identifiers from approved inventories.
- Public certificate metadata and validity periods.
- Public-key identifiers and opaque key references; never private key bytes.
- Protocol, library, provider, and version metadata.
- Data classification and retention horizon only where lawfully supplied and authorized.
- System/service dependency metadata and jurisdictional constraints.

### Outputs

- Cryptographic asset inventory with source and observation timestamp.
- Exposure categories: OBSERVED, INFERRED, UNKNOWN, NOT_ASSESSED.
- Prioritized transition backlog with transparent rationale.
- Dependency graph showing affected services and compatibility constraints.
- Evidence references and confidence level for each finding.
- Suggested review actions; recommendations are not executable instructions.

### Required safeguards

- No secret scanning that retrieves or displays secret values.
- No private-key export, decryption, key probing, or active production handshake.
- No claim that a system is quantum-safe based solely on an algorithm label.
- No deterministic prediction of when a cryptographically relevant quantum computer will exist.
- No automatic replacement of algorithms or certificates.
- Unknown algorithms and incomplete inventories remain visible as unknown.

### Acceptance criteria

- Every finding identifies its source, timestamp, scope, and confidence.
- A reviewer can reproduce a risk-priority score from documented inputs.
- Missing inventory data never lowers risk by default.
- Synthetic test inventories cover classical, proposed PQC, hybrid, deprecated, unknown, and misconfigured profiles.
- The module has no write-capable credentials or production mutation interface.

## 5. Capability B — Trust Continuity Guardian (TCG)

### Purpose

Detect whether cryptographic and evidence trust remains valid when algorithms, keys, providers, policy versions, model providers, or execution environments change.

### Checks

- Historical evidence remains verifiable under its original declared profile and trust policy.
- New signatures are checked only against explicitly approved profile IDs and trust roots.
- Key lifecycle metadata is coherent: issuer, scope, validity, rotation, revocation, and jurisdiction.
- Provider identity and version match the declared profile requirements.
- Policy changes are explicit, versioned, attributable, and reviewable.
- Algorithm fallback or downgrade is detected as a policy violation, never silently accepted.
- AUPC verification remains independent of the component that issued the evidence.

### Result contract

Each assessment returns one of:

- VALID: all required evidence and trust dependencies were positively verified.
- INVALID: a cryptographic, policy, binding, or integrity check failed.
- INDETERMINATE: a required trust dependency, revocation source, timestamp, or verification input is unavailable.
- NOT_ASSESSED: the relevant check was outside the approved assessment scope.

Every result includes machine-readable reason codes, profile ID, policy version, evidence references, verifier identity/version, and observation time.

### Required safeguards

- Do not rewrite, re-sign, or mutate historical AUPC receipts.
- Do not treat missing trust roots, unavailable revocation data, or unsupported algorithms as VALID.
- Do not introduce a new trust root or production key registry in this phase.
- Preserve Ed25519 compatibility and historical verification behavior.
- PQC profiles remain proposed/disabled until independently approved and implemented in a separate change.
- Model/provider continuity checks assess provenance and policy metadata; they do not claim to prove model correctness or eliminate model hallucinations.

### Acceptance criteria

- Positive and negative fixtures cover valid, altered, expired, revoked, unknown, unavailable, and downgraded profiles.
- Historical receipt fixtures verify without rewriting their bytes.
- Every non-VALID result includes a reason.
- A verifier failure cannot be converted into a successful authorization.
- TCG has no interface for issuing Control Gate permits or changing SafetyInterlock decisions.

## 6. Capability C — Sovereign Trust Simulator (STS)

### Purpose

Provide an isolated laboratory to test trust failures and transitions before any proposed change is considered for staging or production.

### Initial scenario catalogue

1. Signing key lost, expired, compromised, or revoked.
2. Algorithm profile deprecated or provider unavailable.
3. Attempted silent fallback or downgrade.
4. Replayed, expired, altered, or cross-tenant permit/evidence fixture.
5. Missing or unavailable trust root, timestamp, or revocation source.
6. Historical receipt verification after a profile transition.
7. Model/provider identity or execution environment changes.
8. Partial failure between authorization, adapter result, evidence capture, and independent verification.

### Isolation model

- Synthetic identities, keys, tenants, receipts, and action envelopes only.
- Local deterministic fixtures; no production credentials, endpoints, or datasets.
- No network egress by default.
- No real external side effects; no payment, account, infrastructure, or customer-data adapters.
- Separate test namespace and explicit resource limits.
- Outputs are test reports and fixture evidence, not production AUPC receipts.
- A simulator result cannot authorize deployment or production execution.

### Acceptance criteria

- Repeated runs with identical fixtures produce deterministic outcomes.
- Negative scenarios prove fail-closed behavior.
- Tests demonstrate tenant separation and replay rejection.
- Network and production bindings are absent or explicitly blocked.
- A test report identifies fixture version, simulator version, scenario, expected result, actual result, and evidence.
- The simulator can be removed or disabled without affecting ASTON OS 15.5.

## 7. Shared evidence model

A future assessment record may contain:

- assessment ID and schema version;
- capability name and version;
- scope and inventory snapshot identifier;
- source references and observation timestamps;
- algorithm profile and policy version, when relevant;
- findings, confidence, and reason codes;
- verifier/simulator identity and version;
- test fixture identifiers, where applicable;
- integrity digest and provenance metadata.

The record must not contain secrets, private keys, raw credentials, unnecessary personal data, or sensitive payloads. Any future signature format and trust root require a separate security decision. This document does not prescribe a new production signing mechanism.

## 8. Differentiation hypothesis and measurable value

The defensible product hypothesis is the combination of:

- cryptographic exposure mapping with evidence provenance;
- continuity verification across algorithm/provider/key transitions;
- reproducible failure simulation;
- integration with ASTON's Proof-Carrying Execution philosophy, without granting these modules execution authority.

Potential customer value:

- reduced uncertainty in long-lived cryptographic transition programs;
- auditable evidence for security and compliance reviews;
- earlier discovery of hidden dependencies and downgrade paths;
- repeatable assurance tests before deployment;
- portable, jurisdiction-aware assessment reports.

This is a differentiation hypothesis, not a guarantee that competitors lack similar features. A separate market/prior-art study is required before making exclusivity, novelty, patentability, or superiority claims.

## 9. Delivery gates

### Gate 0 — Design review (this proposal)

- Review module boundaries, data contracts, threat model, and privacy constraints.
- Confirm that each data source is authorized and read-only.
- Confirm no overlap or conflict with PR #201 crypto-agility contracts.
- No code or infrastructure changes.

### Gate 1 — Offline prototypes

Only after explicit approval:
- QEI processes synthetic inventory fixtures.
- TCG verifies public test vectors and synthetic trust metadata.
- STS runs local deterministic scenarios.
- No production source paths or deployment configuration are touched.

### Gate 2 — Repository integration tests

Only after Gate 1 evidence and explicit approval:
- test module isolation;
- test absence of write-capable bindings and network egress;
- test that core behavior and existing AUPC/Ed25519 fixtures are unchanged;
- test negative cases and deterministic outputs.

### Gate 3 — Optional read-only staging evaluation

Requires a separate approval, scoped staging data, access controls, rollback plan, and review of all emitted data. No automatic progression to production.

### Gate 4 — Production consideration

Out of scope. Requires a separate threat model, independent security review, operational readiness, legal/privacy review, explicit authorization, and verified rollback.

## 10. Required threat-model questions

Before implementation, reviewers must answer:

- Can an inventory source inject false algorithm or key metadata?
- How is source authenticity established without trusting the module being assessed?
- How are stale or incomplete inventories represented?
- How are trust roots, revocation and timestamps resolved independently?
- Can assessment reports leak architecture or sensitive dependency information?
- Can simulator fixtures escape into real adapters or production namespaces?
- Can a malicious provider claim a stronger algorithm than it actually uses?
- Can tenant identifiers or jurisdiction boundaries be confused?
- What happens when every external trust dependency is unavailable?
- How are module versions, policies, and test fixtures reproducibly pinned?

## 11. Explicit exclusions and non-claims

This proposal does not:

- implement ML-DSA, SLH-DSA, ML-KEM, hybrid cryptography, or any PQC algorithm;
- repair or change the previously identified cryptographic findings;
- claim that existing ASTON cryptography is quantum-safe;
- claim military-grade, government-certified, or critical-infrastructure certification;
- introduce quantum computing, quantum sensing, quantum networking, or quantum hardware;
- change Control Gate, SafetyInterlock, AUPC, Ed25519, Durable Execution, schemas, bindings, secrets, routes, or production deployments;
- connect to customer production systems;
- grant autonomous execution, policy override, or key-management authority.

## 12. Review checklist

- [ ] Architecture owner confirms boundaries and compatibility with ASTON OS 15.5.
- [ ] Security reviewer approves threat model and fail-closed semantics.
- [ ] Privacy reviewer approves inventory fields, retention, and report access.
- [ ] Engineering verifies no production write path or new runtime binding is introduced.
- [ ] Existing cryptographic findings remain tracked separately for remediation.
- [ ] All implementation work is separately authorized and delivered in small reversible changes.
- [ ] No merge, release, or deployment is implied by this design proposal.

**Decision requested:** Review this additive architecture only. Keep implementation disabled until Gate 0 is approved and the existing cryptographic security backlog has been addressed.
