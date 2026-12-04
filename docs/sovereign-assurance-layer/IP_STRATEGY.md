# ASTON OS 15.5 — Sovereign Assurance Layer IP Strategy

**Status:** proposed product and intellectual-property boundary; requires owner/legal review before any publication or license grant  
**Current posture:** ASTON OS repository is private and proprietary. This document does not publish code, change repository visibility, or grant rights to third parties.

## 1. Strategic objective

Separate an interoperable public trust format from the proprietary implementation that creates, enforces, and operates that trust. The goal is to let independent parties verify evidence without disclosing ASTON's private decision engine.

This is a proposed strategy, not a claim that ASTON is already an adopted industry standard, certification authority, or legally exclusive trust provider.

## 2. Public-facing components — proposed, not yet released

### 2.1 AUPC protocol specification

**Proposed public scope:**

- Versioned receipt schema and canonical serialization rules.
- Signature envelope and supported algorithm identifiers.
- Public-key identification, trust-root and key-status expectations.
- Required identity, authority, policy-reference, action, decision, and evidence-reference fields.
- Nonce, timestamp, replay, expiry, and version-negotiation rules.
- Verification procedure, error semantics, and conformance test vectors.
- Security considerations, privacy guidance, and explicit limits of what a receipt proves.
- Governance, versioning, deprecation, and change-control process.

**Proposed publication form:** an openly reviewable RFC-style specification with public issue tracking and transparent version history. The specification should be vendor-neutral and must not require use of ASTON's private services to parse or verify a conforming receipt.

**Not implied:** publication does not mean every ASTON implementation detail, internal policy, source code, customer data, or operational control is public.

### 2.2 Attestation SDK

**Proposed public scope:** a minimal independent verifier and supporting libraries that parse the public format, enforce canonicalization, validate signatures and key status, and verify evidence/checkpoint references.

**Proposed license:** Apache License 2.0, subject to explicit owner approval, provenance and chain-of-title review, dependency-license review, and a clean separation from proprietary engine code.

**Release requirements:**

- Separate repository or clearly isolated package with documented ownership.
- No proprietary Control Gate, SafetyInterlock, private policy logic, secrets, or internal endpoints.
- Reproducible builds, dependency inventory, security review, and signed release artifacts.
- Compatibility and conformance tests derived from the public specification.
- Clear statement that the SDK verifies cryptographic and structural properties; it does not certify legal compliance or prove unobserved real-world events.

Until those requirements and approvals are complete, the SDK is **not** Apache-2.0 licensed and no public reuse rights should be inferred.

## 3. Private components — retained as proprietary ASTON IP

The following remain private by default:

- **Control Gate:** internal policy decision engine, policy evaluation implementation, decision orchestration, risk logic, and proprietary rule composition.
- **SafetyInterlock:** enforcement implementation, protected execution paths, state coordination, stop/lockout logic, and internal safety mechanisms.
- **Trust Fabric:** private orchestration, trust scoring/decision logic, tenant control plane, identity/authority integration, and operational workflows.
- **AUPC receipt production service:** private signing orchestration, evidence assembly, internal validation pipelines, and service-side controls. The public receipt format remains separately specified.
- **Sovereign Assurance implementations:** proprietary Kill Switch coordination, Inter-Cloud adapters and operational integrations, Bitemporal Ledger internals, and Fail-Closed state machine implementation, except for behavior that must be disclosed for protocol interoperability.
- **Private policies, datasets, customer configurations, internal threat intelligence, operational telemetry, deployment topology, secrets, and credentials.**

The public verifier must not require disclosure of these components. It should need only the public specification, receipt, public keys/trust material, and the evidence references made available to the verifier.

## 4. Boundary table

| Component | Intended status | Publication condition |
|---|---|---|
| AUPC schema and wire format | Public specification | Owner approval, security review, RFC publication |
| AUPC conformance vectors | Public | Remove secrets/customer data; validate vectors |
| Attestation SDK verifier | Open source, proposed Apache-2.0 | Chain-of-title, dependency, security, and license review |
| Control Gate source and policy logic | Private | No publication without separate written owner approval |
| SafetyInterlock source and internal state machine | Private | No publication without separate written owner approval |
| Trust Fabric orchestration | Private | No publication without separate written owner approval |
| Receipt signing service and private keys | Private | Never publish private keys or signing infrastructure secrets |
| Customer data and tenant evidence | Confidential | Disclosure only under authorization and applicable agreement |
| Public API/protocol documentation | Public where needed for interoperability | Publish only reviewed interfaces and security constraints |

## 5. Ownership, licensing, and contribution controls

- Preserve the repository's existing proprietary posture and owner-approved rights notice.
- Do not change repository visibility, license files, package metadata, collaborator access, or contribution settings as part of this strategy.
- Before releasing any public specification or SDK, establish a documented chain of title for all included contributions and review third-party dependencies and generated materials.
- Require explicit written approval for any open-source release and for the exact Apache-2.0 scope.
- If external contributions are later accepted, establish a contribution policy and suitable contributor agreement/process before accepting code.
- Do not imply that an RFC-style publication automatically grants patent licenses or resolves third-party patent claims; obtain legal review of any patent policy and contributor terms.
- Keep a software bill of materials and license inventory for every distributable release.

## 6. ASTON Verified — separate certification program

ASTON Verified is a proposed assurance program, not part of the open protocol itself. Its criteria should be public and independently testable, including:

- defined system boundary and version;
- identity and authority controls;
- Kill Switch and Fail-Closed conformance;
- receipt verification and key lifecycle;
- ledger integrity and evidence retention;
- tenant isolation and audit access;
- independent testing, renewal, revocation, and incident disclosure.

A cryptographically valid AUPC receipt is not, by itself, an ASTON Verified certification. Certification claims require a defined assessment methodology, qualified independent assessors where appropriate, documented scope, and ongoing surveillance. Do not describe the seal as mandatory or regulator-recognized unless that status is formally established.

## 7. Adoption strategy

1. Publish a technically complete, vendor-neutral AUPC draft only after owner and legal approval.
2. Invite external security and protocol review; record issues and publish conformance vectors.
3. Release the minimal verifier SDK under the approved Apache-2.0 scope.
4. Demonstrate independent verification with multiple implementations and cloud providers.
5. Establish a transparent governance and compatibility process.
6. Pilot ASTON Verified with clearly scoped, independently assessed requirements.

The standard should be useful even when a verifier does not buy or run the private ASTON engine. This independence is essential to credibility and adoption.

## 8. Explicit non-goals and restrictions

This strategy does not authorize:

- making the existing ASTON OS repository public;
- moving code to another repository or migrating the current system;
- releasing Control Gate, SafetyInterlock, Trust Fabric, or signing services;
- changing any license or repository permission;
- publishing secrets, customer evidence, private policies, or deployment details;
- claiming adoption by Google, AWS, Microsoft, regulators, insurers, NIST, or INCIBE;
- claiming exclusivity, monopoly, certification recognition, or legal compliance without evidence.

## 9. Decision gate

The present deliverable records the intended public/private boundary only. Any actual public release requires a separate owner decision and legal/security review. Implementation of the Sovereign Assurance Layer remains gated on the production Health Check passing the criteria in `DEPLOYMENT_GUIDE.md`.
