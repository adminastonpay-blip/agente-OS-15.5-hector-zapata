# ASTON OS 15.5 — Sovereign Assurance Layer Architecture

**Status:** proposed architecture; documentation only  
**Baseline:** existing ASTON OS 15.5 repository and production Worker remain unchanged  
**Implementation gate:** do not implement operational changes until the production Health Check passes its documented acceptance criteria.

## 1. Purpose and design principles

The Sovereign Assurance Layer (SAL) is a proposed additive layer for verifiable authority, controlled execution, and independently checkable evidence. It is not a replacement for the existing Control Gate, SafetyInterlock, Durable Execution Engine, AUPC work, or Assurance & Observability components.

Design principles:

1. **Extend, do not replace.** Preserve existing interfaces and behavior unless a separately reviewed change explicitly authorizes a change.
2. **Authorize before effect.** Every protected action must pass through an enforcement point before an external side effect.
3. **Fail closed for protected actions.** Missing, stale, invalid, or unverifiable authority must not silently become permission.
4. **Evidence is not execution.** A signed receipt proves that a signing key signed a defined statement; it does not alone prove that a remote side effect occurred, was prevented, or was legally compliant.
5. **Independent verification.** A verifier should be able to validate receipt structure, signatures, key status, and evidence references without access to the private decision engine.
6. **Least privilege and tenant isolation.** Authority, policies, evidence, and key scopes must be tenant- and resource-bound.
7. **No implicit production authority.** This document grants no permission to deploy, migrate, change Cloudflare resources, rotate secrets, or enable new execution paths.

## 2. Conceptual architecture

```mermaid
flowchart TB
  A[Agents / Models / External Services] --> X[Protected Action Adapter]
  X --> CG[Control Gate]
  CG --> SI[SafetyInterlock]
  KS[Deterministic Kill Switch] --> SI
  FC[Autonomous Fail-Closed] --> SI
  IN[Inter-Cloud Notary] <--> X
  SI -->|allow + scoped authority| EX[Existing execution boundary]
  SI -->|deny / hold| BL[Blocked action]
  CG --> EV[Decision evidence]
  SI --> EV
  EX --> EV
  EV --> BLedger[Bitemporal Decision Ledger]
  BLedger --> R[Signed AUPC receipt]
  R --> SDK[Independent Attestation SDK verifier]
  BLedger --> STORE[Evidence storage / integrity anchors]
```

This is a target-state interaction diagram, not a claim that every component or connection is currently implemented or deployed. The current production Health Check documented in `DEPLOYMENT_GUIDE.md` probes D1 only.

## 3. Responsibilities and interaction

### 3.1 Control Gate — policy decision point

The Control Gate evaluates a proposed action against the applicable policy and context. Its decision should include:

- authenticated principal and agent identity;
- tenant, target resource, action, and purpose;
- policy identifier, immutable version, and evaluation context reference;
- decision (allow, deny, or require human approval);
- constraints such as amount, destination, time window, rate, and delegation scope;
- decision identifier and expiry.

An allow decision is not an execution command by itself. It is a bounded authorization that the enforcement boundary must validate immediately before the protected effect.

### 3.2 SafetyInterlock — policy enforcement point

SafetyInterlock is the mandatory enforcement boundary for protected actions. It consumes the Control Gate decision and the current safety state, checks revocation and kill-switch state, validates expiry and scope, and permits or denies the action.

For high-impact actions, the adapter must not be able to bypass SafetyInterlock. Enforcement must be applied at the last controllable boundary before the external side effect. Where a third-party system cannot provide a pre-effect enforcement hook, ASTON must state that limitation rather than claim deterministic prevention.

### 3.3 Capability 1 — Deterministic Kill Switch

**Goal:** reject protected actions after an authorized stop command becomes effective.

Proposed flow:

1. An authorized human or control authority submits a signed, authenticated stop command with tenant, scope, reason, expiry/epoch, and command identifier.
2. The command is validated for role, MFA/step-up requirements, scope, and replay protection.
3. The authoritative interlock state is advanced to a new monotonic stop epoch. A per-scope serialized coordinator (for example, a Durable Object if selected and validated during implementation) may own this state.
4. Each protected action checks the current epoch and stop state at its enforcement boundary. An action authorized under an older epoch is rejected.
5. ASTON records a stop receipt and per-action denial evidence, then anchors the evidence according to the ledger design.

**Concurrency requirement:** define the linearization point for the stop command and prove that actions racing with the command are either ordered before the effective stop or rejected after it. A receipt must distinguish command accepted, stop state committed, action denied, and external cancellation attempted. Do not claim that an already-completed external action was undone.

### 3.4 Capability 2 — Neutral Inter-Cloud Notary

**Goal:** provide a provider-neutral authenticated record of cross-cloud agent interactions.

Proposed flow:

1. Each participant presents a verifiable workload/agent identity and proof of control of its credential.
2. The parties negotiate a versioned handshake: audience, purpose, requested operation, resource scope, nonce, expiry, and policy requirements.
3. Each side authenticates the other and supplies its authorization decision or signed capability.
4. Control Gate evaluates ASTON-side policy; SafetyInterlock enforces the local protected boundary.
5. Both parties receive the same canonical interaction identifier and a receipt binding the handshake transcript hashes and both participant identities.
6. A verifier validates each signature and the transcript binding independently.

ASTON is a neutral protocol participant only where both sides trust the relevant trust roots, keys, and policy profile. The protocol cannot force an unwilling provider to participate or make one party's unilateral log authoritative for the other.

### 3.5 Capability 3 — Bitemporal Decision Ledger

**Goal:** reconstruct both what ASTON knew and which rules it considered applicable at a historical decision point.

Each decision record should distinguish:

- **Valid time:** when a fact or policy is asserted to apply in the modeled world.
- **Transaction time:** when ASTON received and committed that fact or policy version.
- decision time and execution/observation time;
- immutable policy version and content digest;
- input/evidence references and digests, with sensitive payloads minimized or separately protected;
- actor, tenant, action, Control Gate result, SafetyInterlock result, and execution outcome;
- supersession/correction links rather than destructive edits.

D1 may store indexed metadata and relationships; R2 may store larger evidence objects. These are proposed storage roles, not a claim that current bindings or immutability controls are configured. Hash chains detect alteration only relative to a trusted checkpoint. Stronger tamper evidence requires independently retained signed checkpoints or external anchoring, key rotation/revocation controls, and appropriately configured retention/object-lock controls where available.

### 3.6 Capability 4 — Autonomous Fail-Closed

**Goal:** suspend protected actions when critical trust assumptions cannot be verified.

Trigger examples include unavailable or revoked signing keys, invalid policy digest, ledger integrity mismatch, stale interlock state, failed authorization service, or missing required identity evidence.

Proposed behavior:

1. Classify the fault and determine its tenant/resource/action blast radius.
2. Set a durable degraded/locked state for the affected scope.
3. Have SafetyInterlock reject protected actions in that scope.
4. Preserve diagnostic evidence through an independent or separately protected path where possible.
5. Require authenticated human recovery, step-up MFA, and dual approval for defined critical scopes.
6. Record recovery reason, approvers, key/policy state, and new epoch.

Prefer scoped containment over a platform-wide shutdown unless the threat model demonstrates that global shutdown is necessary. Recovery must not silently clear evidence or restore old authorization epochs.

## 4. AUPC receipt and independent verification boundary

A future AUPC receipt should use a versioned canonical serialization and bind at least:

- schema/version and algorithm identifiers;
- issuer/key identifier and key-validity context;
- tenant-scoped subject/agent and authority reference;
- action, resource, purpose, and policy version digest;
- decision and enforcement outcome;
- execution/observation evidence reference, if an effect was attempted;
- timestamps, nonce, unique event/operation identifier, and relevant stop epoch;
- previous-record/checkpoint reference where applicable;
- signature over the canonical payload.

The independent SDK should validate schema, canonicalization, signature, trust chain/key status, timestamp policy, nonce/replay constraints where context is available, and referenced evidence/checkpoint integrity. It must report what it cannot verify. A cryptographically valid receipt is not automatically proof of truth, legality, or complete execution.

## 5. Security and operational invariants

- No protected action may proceed on missing, malformed, expired, revoked, or unverifiable authority.
- Stop state and authorization state must be checked at the enforcement boundary, not only when an agent begins planning.
- A stop epoch or fencing token must prevent stale authorizations from being reused.
- Tenant identifiers must be bound into authorization and evidence scopes; cross-tenant lookups must fail closed.
- Signing keys must be isolated from application input, have explicit rotation/revocation procedures, and never be embedded in receipts or logs.
- Evidence correction is append-only: supersede, never silently overwrite.
- External side-effect outcomes must be distinguished from ASTON authorization outcomes.
- Health checks must remain read-only and must not be used as authorization signals for business actions.

## 6. Compatibility and rollout

The SAL is additive and must be introduced behind separately reviewed interfaces/feature gates. Initial implementation must use test doubles and isolated tests before any production adapter is considered. No schema migration, binding change, new Cloudflare resource, deployment, or modification of existing routes is authorized by this document.

Implementation sequence after the Health Check gate:

1. Contract definitions and threat-model review.
2. Kill Switch and SafetyInterlock race/ordering tests.
3. Fail-Closed state machine and recovery tests.
4. Bitemporal ledger schema and tamper-evidence tests.
5. Inter-Cloud handshake and two-party verification tests.
6. Independent SDK verification and external pilot.

## 7. Acceptance evidence

Each capability requires threat-model review, negative tests, concurrency/replay tests where relevant, tenant-isolation tests, key lifecycle tests, and reproducible independent verification. A design review or passing unit test is not a production certification. Production readiness requires separate approval and evidence for the actual deployed environment.
