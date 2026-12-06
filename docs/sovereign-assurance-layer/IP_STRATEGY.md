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

## 10. Implemented verifier boundary — private issuer, independently usable verifier

The intended product boundary is now reflected in the repository's verifier implementation, while public distribution remains a separate release decision:

- **Private ASTON issuer/signing engine:** `src/routes/proof.ts` and the private execution/governance services assemble AUPC evidence and issue signed receipts. The Ed25519 private key is supplied through the protected `AUPC_SIGNING_KEY_PKCS8_B64URL` secret; `AUPC_KEY_ID` is an identifier, not key material. Control Gate, SafetyInterlock, internal policy composition, execution orchestration, and signing custody remain proprietary.
- **Verifier implementation:** `src/core/aupc-verifier.ts` provides read-only verification logic. `src/sdk/independent-regulator.ts` adapts it to a portable evidence-package interface and accepts trust providers supplied by the verifier operator.
- **Hosted convenience adapter:** `POST /v1/proof/verify` delegates key resolution and timestamp validation to separate service bindings. It is not itself an independent trust authority; missing trust dependencies must remain fail-closed.
- **Public distribution status:** the verifier source is currently part of the private ASTON OS 15.5 repository. It is designed to be separable and independently operated, but it has **not** thereby been published as a public repository/package or granted an open-source license. Any extraction, publication, Apache-2.0 grant, or public SDK release requires a separate owner decision, provenance/chain-of-title review, security review, and legal approval.

The separation is architectural and capability-based: the verifier receives public receipts, public keys/trust bundles, and independently validated timestamp proofs; it receives no signing private key, issuer credential, private policy engine, or signing endpoint capability. The verifier must not import or invoke the private signing path. Conversely, the private issuer must not be treated as the sole authority for the verifier's trust roots.

### Sovereign Key Registry and trust-root boundary

The Sovereign Key Registry is a trust-distribution component, not a signing-key vault. It stores public key material and append-only lifecycle evidence only. Private signing keys remain in an approved isolated key-custody boundary and never enter registry storage, trust bundles, receipts, logs, or verifier responses.

A regulator must be able to pin an independently authenticated registry root and validate versioned trust bundles without calling ASTON's private signing engine. The registry's trust-bundle signing authority must not be bootstrapped solely from the same mutable registry data it signs; use an offline or otherwise independently governed root with explicit rollover and recovery procedures.

### Intellectual-property and release controls

- Keep the ASTON OS 15.5 repository private and proprietary; this update does not change repository visibility or licensing.
- Treat the verifier's protocol-facing interfaces and minimal verifier package as a potential public/open-source surface, not as already released public IP.
- Keep issuer implementation, private key custody, policy logic, tenant control plane, operational workflows, and internal evidence assembly private.
- Before any public SDK extraction, create a reviewed source allow-list and verify that no private signing, policy, customer, secret, or internal endpoint code is included.
- Maintain separate SBOMs, provenance, release signing, vulnerability response, and versioning for any future public verifier distribution.
- A public verifier license does not grant rights to ASTON's private engine, marks, certification program, or hosted services.

This boundary is a product/IP architecture statement, not a claim of patent exclusivity, legal protection, regulator recognition, or public release.


## 11. Independent Trust Bundle distribution — offline regulator operation

The Trust Bundle is the portable, signed snapshot of public-key material and key lifecycle state. Its purpose is to let a regulator validate the trust chain locally, without an online dependency on ASTON or on the live Sovereign Key Registry during verification.

### 11.1 Artifact and publication model

- Distribute each bundle as a versioned, immutable JSON artifact with its payload digest, Ed25519 root signature, registry version, event-log checkpoint, issue time, validity window, and predecessor bundle digest.
- Publish the artifact through regulator-controlled independent repositories or mirrors. A regulator may also receive the exact same artifact through controlled offline transfer (for example, approved removable media or a regulator-managed evidence exchange).
- Publish a detached checksum/manifest and release metadata alongside the artifact. The checksum detects transfer corruption; authenticity comes from validating the bundle's root signature against a root key pinned independently by the regulator.
- Mirrors are distribution channels only. They are not trust authorities and must not be able to replace the pinned root or silently reset the accepted version.
- Preserve immutable historical artifacts and publication metadata so a regulator can reproduce which trust snapshot was used for a past decision.

### 11.2 Regulator bootstrap and local verification

- Before receiving a bundle, the regulator provisions the registry root public key through an authenticated out-of-band ceremony and records its key identifier, fingerprint, approval record, and applicable scope in regulator-controlled configuration.
- A root key included in a bundle is never accepted as its own trust anchor. Root rollover requires a separately authenticated transition, dual-control approval, archival of the prior root, and a documented recovery/revocation procedure.
- The regulator downloads or imports the bundle once, then verifies its canonical payload digest and domain-separated Ed25519 root signature locally.
- The verifier checks registry and issuer scope, schema version, issue/not-before/expiry times, registry version, predecessor digest, event-log checkpoint shape, and all public-key lifecycle records.
- The regulator supplies its last accepted registry version and predecessor digest from local durable state. A lower version or unexpected predecessor is rejected as rollback/chain discontinuity. The verifier library itself does not pretend that in-memory state survives a process restart.
- After the bundle is accepted, receipt verification resolves the signing key and its lifecycle status from the bundle's local key list. No call to ASTON, the registry Worker, or a hosted verification endpoint is made by this path.
- Timestamp/transparency evidence remains a separate trust input. The regulator must validate it using its own offline-capable verifier and trusted time/evidence source; a bundle signature does not make an unverified receipt timestamp trustworthy.
- Missing, expired, malformed, incorrectly signed, rolled-back, or scope-mismatched bundles fail closed. Missing or invalid timestamp proof yields INDETERMINATE, never VALID.

### 11.3 Continuity, caching, and operational controls

- Retain the exact accepted bundle bytes, digest, registry version, predecessor digest, root identifier, validation time, and verification software version in regulator-controlled evidence storage.
- Update local anti-rollback state atomically only after successful bundle validation and required human approval. Back up that state under the regulator's own retention and recovery policy.
- Set bundle expiry and refresh cadence according to risk. Expiry is evaluated against the regulator's trusted local clock; a bundle cannot declare its own clock or extend its own validity.
- Monitor mirror availability and compare artifacts across independent channels. An unavailable mirror does not prevent verification of an already accepted, still-valid local bundle; an expired bundle cannot be made valid merely because a mirror is unavailable.
- Treat revocation and compromise as distinct lifecycle facts. Ordinary revocation preserves a receipt only when an independently validated timestamp proves it predates the revocation boundary; compromise invalidates receipts at or after the compromise-effective boundary.
- Record root rotation, bundle acceptance/rejection, rollback alerts, and manual recovery decisions in the regulator's own audit system.

### 11.4 Current implementation and release status

- src/core/aupc-trust-bundle.ts implements the signed bundle contract and root-signature, scope, validity, version, and predecessor checks.
- src/sdk/independent-regulator.ts exposes verifyAupcTrustBundle and verifyAupcEvidencePackageWithTrustBundle. The latter resolves signing keys from the already supplied verified bundle and delegates timestamp proof validation to a caller-owned verifier. It contains no ASTON URL, network fetch, registry client, credential, or implicit root-key bootstrap.
- The regulator must persist and resupply its minimum accepted registry version and predecessor digest. This prevents rollback across sessions only when the regulator maintains that state durably outside the SDK.
- The SDK accepts a locally provisioned root-verification callback; root custody, root ceremony, mirror operations, offline timestamp infrastructure, and regulator cache/state management remain deployment responsibilities and are not implemented or claimed as deployed by this code change.
- The repository and SDK remain private and UNLICENSED. This section does not publish a public mirror, create a public package, grant Apache-2.0 rights, or imply regulator adoption. Any external distribution requires separate owner, legal, security, provenance, and release approval.

The intended result is independent verification of the cryptographic trust chain from a locally acquired bundle and independently pinned root. '100% offline' applies to the verification path only when the regulator has already provisioned the root, bundle, receipt, and timestamp evidence locally and supplies trusted local time and durable anti-rollback state. Acquisition, refresh, timestamp provenance, root rotation, and audit retention remain separately governed processes.
