# ASTON — Global Trust Infrastructure for Autonomous Systems

**Status:** strategic hypothesis and product architecture; documentation only  
**Baseline:** ASTON OS 15.5 remains the sole engineering baseline  
**Change policy:** additive work only; no migration, production deployment, Cloudflare resource changes, secret changes, or modifications to existing runtime behavior  
**Implementation gate:** the documented production Health Check must pass before operational implementation begins

## 1. Strategic thesis

ASTON should investigate a category beyond agent identity and access control: **verifiable accountability for autonomous operations across organizational boundaries**.

The proposed infrastructure connects:

1. the identity of an agent and its accountable organization;
2. delegated, scoped, expiring authority;
3. the policy decision and enforcement point;
4. the protected execution and independently observed outcome;
5. tamper-evident evidence and historical reconstruction; and
6. cross-organization verification, dispute evidence, and risk assessment.

The thesis is not that no other organization is exploring these areas. Identity, authorization, agent security, audit, and interoperability already have active standards and vendors. ASTON's potential differentiation must be demonstrated through the end-to-end binding of authority, enforcement, execution, observed outcome, and independently verifiable evidence.

## 2. Category hypothesis

**Working category:** Global Trust Infrastructure for Autonomous Systems.

**Working product promise:** Before a protected autonomous action, verify its authority; at the enforcement boundary, apply its constraints; after execution, produce evidence that distinguishes what was authorized, what was attempted, what was executed, and what was independently observed.

ASTON must not claim that a signature proves a real-world event. Cryptographic receipts prove statements made by identified keys. Outcome claims require trusted observations, source provenance, and explicit limitations.

## 3. Initial wedge product

### ASTON Proof of Authority & Execution

The first product should solve one narrow, high-value workflow rather than launch five product lines simultaneously.

**Input:** a proposed agent action, authenticated principal, tenant, target resource, requested operation, policy context, and bounded authority.

**Pre-effect checks:**
- authenticate the principal and bind it to a tenant;
- validate delegation, scope, expiry, constraints, and revocation state;
- evaluate policy through the existing authorization path;
- enforce the decision at the last controllable boundary before the protected side effect;
- fail closed for protected actions when required trust material is absent or invalid.

**Evidence output:**
- stable operation and decision identifiers;
- principal, tenant, target, and action references;
- policy identifier and immutable version;
- authorization constraints and expiry;
- enforcement decision and timestamp;
- execution status from the controlled adapter;
- separately identified outcome observations and their provenance;
- integrity/signature metadata and verification instructions;
- explicit limitations and unresolved/unknown states.

The product must distinguish **authorized**, **attempted**, **executed**, **observed**, and **verified**. These states are not interchangeable.

## 4. Target architecture — additive layers

### Layer 1 — ASTON OS 15.5
Existing Worker, Control Gate, SafetyInterlock, AUPC work, Attestation SDK, Durable Execution, and Assurance & Observability. Preserve existing interfaces and behavior.

### Layer 2 — Authority & Enforcement
Agent identity binding, delegation chains, short-lived authority leases, scoped constraints, revocation, and mandatory pre-effect enforcement.

### Layer 3 — Proof & Assurance
Signed decision/execution receipts, evidence manifests, key status, bitemporal reconstruction, integrity checkpoints, and independent verification.

### Layer 4 — Accountability & Resolution
Pre-agreed operational obligations, evidence packages, technical dispute workflows, attribution records, and risk evidence for auditors/insurers. This layer must not present itself as legal adjudication or automated legal liability determination.

### Layer 5 — Global Trust Exchange
Privacy-preserving exchange of verifiable claims and evidence between organizations and cloud providers, with explicit trust registries, participant consent, and bilateral verification.

These are target-state boundaries, not claims that all layers currently exist or are deployed.

## 5. Adjacent market hypotheses

| Opportunity | Initial buyer hypothesis | Validation required |
|---|---|---|
| Machine accountability | Enterprises operating agents with material permissions | Identify costly incidents, audit gaps, and budget owner |
| Technical dispute evidence | Platforms and enterprises with agent-to-agent workflows | Validate recurring disputes and accepted evidence rules |
| Machine risk evidence | Insurers, brokers, reinsurers, risk assessors | Confirm underwriting demand and acceptable telemetry |
| Critical infrastructure authority twin | Energy, telecom, industrial operators | Validate safe simulation inputs and procurement path |
| Cross-organization trust exchange | Enterprises and agent platforms | Prove bilateral value, governance, privacy, and network effects |

These are hypotheses, not proven blue oceans. Do not use market-size, exclusivity, leadership, or unicorn-valuation claims without independent evidence.

## 6. Defensibility strategy

Potential defensibility should come from a compounding combination of:

- enforcement adapters that bind policy to protected effects;
- a precise, interoperable evidence format;
- independent verification and transparent limitation semantics;
- tenant-safe, privacy-preserving evidence exchange;
- integrations with enterprise systems and independent assessors;
- conformance tests, adversarial test suites, and reference implementations;
- trusted ecosystem participation and commercial distribution.

A patent, trade secret, copyright, trademark, or standards contribution must be evaluated individually. Do not claim novelty or ownership before prior-art, contributor, dependency, and chain-of-title reviews.

## 7. Validation sequence and hard gates

### Gate 0 — Preserve and establish baseline
- Keep the existing ASTON OS 15.5 repository and production Worker.
- Confirm current main, open PRs, workflows, dependency state, and deployment guide.
- Run local tests only when the repository can be safely checked out with dependencies available.
- Do not alter production resources.

### Gate 1 — Runtime readiness
- Obtain the production Health Check result using the existing private procedure.
- Pass only on the exact documented HTTP 200 and D1 acceptance criteria.
- A local Miniflare result is useful but does not substitute for production health.
- Until this gate passes, keep operational implementation on HOLD.

### Gate 2 — Local proof-of-execution prototype
- Build an isolated local harness around one existing protected action.
- Test allow, deny, expired authority, wrong tenant, revoked authority, retry, timeout, and adapter failure.
- Demonstrate that enforcement occurs immediately before the protected effect.
- Prove that evidence differentiates authorization from execution and external observation.
- Do not connect the harness to production credentials or resources.

### Gate 3 — Independent verification
- Verify receipts in a separate process with no access to the decision engine.
- Test key rotation/revocation, tampering, replay, missing evidence, clock skew, and tenant substitution.
- Document what the verifier can and cannot conclude.

### Gate 4 — Design-partner validation
- Interview prospective buyers in one initial vertical.
- Obtain a real workflow, named budget owner, security requirements, integration constraints, and measurable success criteria.
- Do not expand into adjacent products until a buyer validates the initial wedge.

### Gate 5 — Inter-organizational pilot
- Only after explicit approval, run a non-production pilot with two independently administered environments.
- Validate bilateral trust, privacy, failure handling, evidence exchange, and operational ownership.

## 8. Non-goals and prohibited claims

ASTON must not claim:
- that no competitors or research projects exist;
- that it is uniquely capable or the global leader before evidence supports that claim;
- that signatures prove external reality, legal compliance, absence of harm, or causation;
- that a hash chain alone prevents rewriting;
- that a kill switch can reverse completed external effects or stop systems outside its enforcement boundary;
- that a technical evidence workflow is a court, regulator, insurer, or accredited certification body;
- that the proposed layers are implemented, deployed, independently assessed, or commercially adopted unless verified.

## 9. Immediate execution order

1. Preserve the current runtime and resolve the documented Health Check gate.
2. Complete the isolated Miniflare/local test baseline without remote bindings.
3. Audit the existing Control Gate, SafetyInterlock, AUPC, Attestation SDK, and evidence paths against the initial product contract.
4. Publish a gap matrix with file references, test coverage, bypass paths, and evidence limitations.
5. Only then propose the smallest additive implementation as a separate reviewed pull request.

**Decision:** proceed with research, documentation, and read-only verification now. Operational implementation remains gated. No migration and no production changes are authorized by this strategy.
