# ASTON OS 15.5 — Sovereign Assurance Layer IP Strategy

**Status:** proposed product and intellectual-property boundary; requires owner/legal review before any publication or license grant  
**Current posture (2026-12-06):** the GitHub repository is publicly readable. The source remains unlicensed unless and until an explicit license is approved and published; public visibility does not itself grant an open-source license or transfer ownership. This document records IP boundaries and does not grant third-party rights.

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


## 12. Independent distribution channel — threat model, controls, and acceptance gates

The distribution plane is deliberately separate from the issuer, registry write authority, and trust-root authority. Mirrors are untrusted transport and availability components: compromise of a mirror must not permit an attacker to mint a trusted bundle, alter a pinned root, or roll a regulator back to an older accepted state.
### Security objectives and trust boundaries

- Preserve authenticity, integrity, scope, freshness, provenance, and monotonic continuity of every distributed Trust Bundle.
- Permit acquisition over multiple mirrors or controlled offline media without making transport security a trust anchor.
- Keep root private-key custody outside the repository, Worker, registry DO, mirrors, bundle artifacts, and ordinary CI.
- Keep receipt-signing keys distinct from the Trust Bundle root and from any timestamp authority.
- Make offline verification possible only from locally provisioned inputs: pinned root, bundle, receipt, timestamp proof, trusted local time, verifier, and durable anti-rollback state.
- Treat mirror operators, CDN administrators, transport networks, removable media, and bundle download endpoints as potentially compromised.

### Threats and mandatory controls

| Threat | Required control | Acceptance evidence |
|---|---|---|
| Mirror compromise or artifact substitution | Verify canonical payload digest and Ed25519 root signature against regulator-pinned root; compare independent mirror copies; immutable versioned objects | Tampered or substituted bytes are rejected; a mirror cannot change the trust decision |
| Replay of an old but correctly signed bundle | Persist minimum registry version, accepted complete-envelope digest, predecessor digest, and checkpoint atomically in regulator-controlled durable storage | Lower version, repeated version with different digest, or broken predecessor is rejected and audited |
| Split-view or equivocation across mirrors | Publish a signed release manifest binding registry version, bundle digest, predecessor digest, checkpoint, and release sequence; compare copies and retain observed manifests | Two different artifacts for one release sequence raise a hard conflict; no silent last-writer-wins |
| Transfer corruption or malicious removable media | Detached SHA-256 checksums, signed manifest, controlled media custody, malware scanning/quarantine, read-only import staging, exact digest comparison before promotion | Corrupt package is rejected; imported bytes match the signed manifest; custody record exists |
| Root substitution or unauthorized rollover | Out-of-band root fingerprint pinning; dual-control ceremony; old-root authorization plus new-root proof-of-possession; independent confirmation channel; archived transition record | New root is accepted only through the defined transition; bundle cannot self-authorize a root |
| Root-key compromise | Pre-approved emergency freeze/recovery procedure, out-of-band revocation notice, recovery root or quorum ceremony, incident evidence preservation | Regulator can freeze acceptance and recover without trusting the compromised distribution plane |
| Signing-key compromise or false lifecycle state | Separate receipt-signing and bundle-root keys; append-only registry lifecycle evidence; compromise-effective boundary; independently timestamped receipts | Compromised key is rejected at/after effective boundary; historical handling follows the documented timestamp policy |
| Timestamp proof forgery or outage | Regulator-owned offline-capable timestamp/transparency verifier; proof binds canonical complete receipt envelope; no caller-supplied verified flag | Missing/invalid proof returns INDETERMINATE; offline verification succeeds only with locally provisioned verifiable proof and trusted time |
| Clock rollback or expiry bypass | Regulator-controlled trusted time source and rollback-resistant time policy; record observed time and uncertainty | Expired bundle cannot be accepted by changing the bundle's own timestamps or rolling back an untrusted clock |
| Unauthorized publication or metadata leakage | Release authorization, least-privilege publisher roles, dual approval, signed provenance, secret scanning, no private keys/customer data in artifacts | Unauthorized publisher cannot create an accepted artifact; artifact scan and approval evidence retained |
| Loss/corruption of regulator state | Atomic updates, protected backups, restore drills, checkpoint reconciliation, dual approval for recovery | Restore cannot reduce the accepted version or silently reset the digest chain |

### Repository, mirror, and artifact requirements

- Maintain a dedicated distribution repository or object namespace separate from the ASTON application repository and registry write service. It contains release artifacts only; it is not a source of trust roots.
- Use at least two independently administered mirrors with distinct administrative identities and failure domains. Do not treat two URLs behind the same account, control plane, or credential as independent mirrors.
- Store each release under a content-addressed immutable path and a human-readable monotonic release index. Deny overwrite/delete to publisher identities; corrections create a new release and explicit supersession record.
- The signed release manifest binds artifact name, media type, byte length, SHA-256 digest, bundle schema/version, registry version, predecessor bundle digest, checkpoint, issue/expiry times, root key ID, and release sequence.
- Keep transport TLS, repository access controls, and CDN protections as defense in depth only. Authenticity is established by the pinned root signature and continuity checks.
- Preserve all prior signed manifests and artifacts for audit/reproducibility. Retention and legal hold are governed by the regulator/owner policy.
- Never place private signing keys, root private keys, issuer credentials, access tokens, tenant secrets, customer evidence, or private policy data in the distribution repository.

### Offline export/import envelope

The portable export is a deterministic archive containing: (1) the exact Trust Bundle envelope, (2) the detached signed release manifest, (3) a SHA-256 checksum file, (4) the AUPC receipt/evidence package, (5) timestamp/transparency proof material, (6) verifier version/build provenance, and (7) a human-readable transfer metadata record. The manifest binds each included file by relative path, media type, byte length, and digest; archive metadata must be normalized where practical to make reproducible exports possible.

Import procedure: quarantine media; malware-scan it; verify manifest signature against the already pinned root; verify every file length and digest; validate bundle signature/scope/freshness/version/predecessor/checkpoint; verify receipt signature and key lifecycle; validate timestamp proof locally; compare against durable anti-rollback state; then promote the package into evidence storage. Record two-person custody, source, transfer time, media identifier, scan result, operator and approver. Never update anti-rollback state until all required checks and approvals succeed. A checksum alone is not authenticity.

### Root rotation ceremony

A planned root transition requires: (1) freeze and record current accepted root fingerprint and latest checkpoint; (2) generate the successor key in an independently controlled offline/HSM environment; (3) verify successor public-key fingerprint through a second out-of-band channel; (4) create a transition statement binding old/new key IDs, public-key digests, scope, activation time, retirement time, sequence, and policy version; (5) sign the transition with the old root and obtain successor proof-of-possession/signature; (6) require two distinct authorized custodians and independent witness/approval evidence; (7) distribute the transition statement through independent mirrors and offline channels; (8) have each regulator validate and durably record the transition before accepting bundles signed only by the new root; and (9) archive old root public key, signatures, ceremony transcript, approvals, and recovery materials. A transition is never inferred from a key embedded in a bundle.

Emergency root compromise is a separate protocol: freeze bundle acceptance, notify regulators over pre-agreed independent channels, preserve evidence, invoke the pre-authorized recovery quorum/root, reconcile the last trusted checkpoint, and explicitly document any unavoidable trust gap. Do not silently fall back to a mirror or self-signed replacement root.

### Anti-rollback and checkpoint policy

The regulator's durable state minimum is: registry identifier, issuer scope, root key ID/fingerprint, highest accepted registry version, complete accepted bundle digest, predecessor digest, event-log checkpoint, acceptance timestamp, verifier version, and audit-record reference. State updates are transactional and monotonic. Same version plus same digest is idempotent; same version plus a different digest is equivocation; lower version is rollback; higher version with a predecessor mismatch is a chain discontinuity. All three conflict cases fail closed and require an independently approved recovery process.

A checkpoint must bind the registry event-log head and count and be covered by the root-signed bundle/release statement. Periodic externally retained checkpoints reduce the risk of full-history rewrite. A hash chain alone does not prevent a privileged operator from rewriting the entire database; independent signatures and external retention are required.

### Release acceptance gates

A distribution release is not production-ready until all of the following are evidenced:

1. Independent mirror administration and failure-domain separation are demonstrated.
2. Artifact immutability, signed manifest verification, content digest verification, and provenance are tested.
3. Tampering, substitution, truncation, duplicate-version equivocation, rollback, predecessor break, stale/expired bundle, wrong scope, and malformed archive tests fail closed.
4. Offline import succeeds with network access disabled and no ASTON credentials, endpoints, or service dependencies.
5. Root rollover tests cover valid dual authorization, wrong old-root signature, invalid successor proof, replayed transition, emergency freeze, and recovery.
6. Timestamp proof verification is local and cryptographic; absent, invalid, expired, or untrusted proof never yields VALID.
7. Anti-rollback state survives restart and backup/restore without version regression.
8. Two-person custody, approval separation, audit retention, incident runbooks, and recovery drills are reviewed.
9. SBOM, build provenance, vulnerability scanning, artifact signing, and source-to-artifact traceability are retained.
10. Security, legal/IP, and owner approvals are recorded before external publication or operational enablement.

### Status and IP boundary

This section is a design and acceptance specification only. No independent distribution repository, mirror, signing ceremony, root key, timestamp service, external checkpoint store, or regulator deployment is created or claimed by this change. No production Worker, binding, secret, Cloudflare resource, D1 database, Durable Object, Shopify theme, repository visibility, or license is changed. The design does not authorize public release of the private ASTON OS repository or proprietary issuer/control-plane components. Any public verifier or artifact release remains subject to separate owner approval, legal review, provenance review, and security release gates.


## 13. Offline package tooling — implementation boundary and IP controls

The private repository now contains an initial offline package builder/verifier implementation under `src/sdk/offline-evidence-package.ts` and `scripts/aston-offline-package.mjs`. It is source code in the private UNLICENSED repository; it is not a public SDK release or an operational regulator product.

- The package manifest binds the canonical SHA-256 digests of the Trust Bundle, complete receipt envelope, and timestamp proof.
- The detached manifest signature is checked against a separately pinned distribution-publisher public key. The Trust Bundle signature is checked against the independently pinned registry root. Neither key is bootstrapped from the package.
- The regulator supplies local root, publisher, and timestamp-proof verification callbacks. The timestamp adapter must verify the actual proof cryptographically and bind it to the complete receipt envelope; the example adapter returns null and therefore cannot produce VALID.
- Anti-rollback state is regulator-controlled and stores registry/issuer scope, accepted version, bundle digest, predecessor digest, and root key ID. The CLI updates it atomically only after all checks succeed; secure storage, backup, and recovery remain regulator responsibilities.
- The CLI performs no network requests and blocks global fetch in verification mode. OS-enforced egress denial remains a separate deployment requirement; the CLI alone is not proof of an air gap.
- The tool does not contain, generate, or store root private keys, distribution signing keys, receipt signing keys, issuer credentials, or ASTON service credentials.

This implementation does not authorize external publication, mirror creation, key ceremonies, production binding changes, or a license grant. Source extraction, package publication, external deployment, and any commercialization of verifier IP remain subject to separate owner, legal, provenance, and security approval.

## 14. OpenTimestamps + Bitcoin anchoring verifier — implementation boundary and threat model

The Hito 6 adapter is introduced in `src/sdk/ots-verifier.ts`. It is a local verification orchestrator, not a calendar client, timestamp issuer, Bitcoin wallet, mining service, or ASTON production integration.

### 14.1 Trust boundaries and responsibilities

- The adapter receives the `.ots` proof bytes and the complete signed AUPC envelope. It canonicalizes the envelope and recomputes its SHA-256 digest locally; a separately supplied digest must match exactly before the proof is inspected.
- Before returning `VALID`, the adapter requires an explicit independent AUPC verifier callback bound to the same envelope and digest. That callback must validate the Ed25519 signature, independently trusted Trust Bundle/root, signing-key lifecycle and anti-rollback context. `INVALID` or unavailable/ambiguous AUPC trust can never be bypassed by a valid Bitcoin anchor.
- The AUPC verifier receives the Bitcoin header's approximate consensus timestamp, not an exact wall-clock creation time or strict time bound. Its key-lifecycle policy must account for timestamp uncertainty and return `INDETERMINATE` when a revocation/validity boundary cannot be resolved safely. The result evidence labels this semantics explicitly.
- The adapter passes the digest to an explicitly supplied `OtsProofEngine`.
- The OTS engine is a separate, regulator-selected and version-pinned dependency. It must parse the binary proof, recompute and compare the embedded file-hash commitment, execute the complete OTS operation graph, validate Bitcoin attestations, and operate without calendar, explorer, DNS, or other network access. The adapter does not treat a caller-supplied `verified: true` field as proof.
- The adapter independently reads Bitcoin Core chain status, genesis hash, active-chain block hash, block header Merkle root, and chainwork through a read-only `BitcoinCoreReader`.
- The supplied checkpoint and confirmation policy must be provisioned/authenticated outside the evidence package. This module validates their shape and consistency; it does not authenticate checkpoint signatures or policy signatures.
- The caller owns durable anti-rollback storage. The adapter compares both the previous accepted checkpoint and the previously accepted active tip (height, hash and chainwork) with the node's current active chain. It returns a proposed next state only after a successful verification. The caller must persist it atomically under its own approval and recovery controls.

### 14.2 Security invariants

- `VALID` requires all of: local recomputation of the complete signed receipt digest; independent AUPC signature/Trust Bundle/key-lifecycle verification; a cryptographically verified OTS proof bound to that exact digest; a matching Bitcoin Merkle root in the active local chain; a healthy synchronized node; a matching genesis/network and trusted checkpoint; no detected checkpoint rollback; and the policy's minimum confirmation depth.
- `INVALID` is reserved for demonstrated proof/digest/cryptographic/Merkle inconsistencies or malformed evidence.
- `INDETERMINATE` is mandatory for pending proofs, unavailable verifier/RPC, wrong or unsynchronized node context, checkpoint uncertainty, rollback, inactive/reorganized anchors, or insufficient confirmations.
- The default minimum node synchronization progress is 0.9999 unless the approved policy supplies a stricter value. The confirmation threshold is mandatory policy input; six confirmations remains a proposed initial profile, not a universal constant or deterministic finality.
- The optional JSON-RPC helper accepts only HTTP loopback endpoints (127.0.0.1 or ::1), refuses URL-embedded credentials and redirects, and exposes only `getblockchaininfo`, `getblockhash`, and `getblockheader`. Authorization material is supplied by the local operator and must never be logged.
- Proof input is bounded to 8 MiB to limit untrusted-input resource exhaustion.

### 14.3 Threat model

| Threat | Required mitigation / result |
|---|---|
| Receipt substituted after stamping | Recompute the complete-envelope digest, compare it with the supplied digest and require the OTS engine to match it; `INVALID` on mismatch |
| Invalid or untrusted AUPC signature/key lifecycle | Require an independent AUPC verifier bound to the exact receipt and Trust Bundle; `INVALID` or `INDETERMINATE`, never `VALID` |
| Malformed, truncated, or oversized proof | Strict parser in the pinned OTS engine, 8 MiB adapter limit; `INVALID` |
| Fake OTS result or compromised parser | Pin and review the OTS engine/version, preserve its provenance/SBOM, test against official vectors, independently review the integration; no `VALID` claim until this provider is integrated and validated |
| Pending calendar receipt presented as anchored | Require a Bitcoin attestation; `INDETERMINATE` |
| Forged Merkle root or wrong block | Compare proof attestation root to the locally retrieved active-chain header; `INVALID` on mismatch |
| Wrong Bitcoin network or genesis | Compare configured network and genesis against local node; `INDETERMINATE` |
| Node still syncing, stale, warning state, or unavailable | Require headers/blocks parity, IBD false, progress threshold and no warnings; `INDETERMINATE` |
| Chain reorganization / anchor no longer active | Resolve the attested height against the node's active chain on every verification; `INDETERMINATE` |
| Checkpoint or local-node state rollback | Independently provision checkpoint; compare checkpoint hash/chainwork and previously accepted active-tip height/hash/chainwork against the current active node; `INDETERMINATE` |
| RPC SSRF or accidental remote node | Loopback-only RPC endpoint validation, read-only method allowlist, redirect refusal |
| Confirmation threshold weakened by evidence issuer | Require regulator-local versioned policy input; never read threshold from the receipt or proof |
| External network dependency or calendar leakage | OTS engine must run offline; adapter has no calendar/explorer client; OS egress denial and network-capture tests remain release gates |
| False time precision claim | Treat the Bitcoin header time as an approximate consensus timestamp only; never report it as exact creation time, a strict wall-clock bound, or deterministic finality |

### 14.4 Current implementation status and release gates

- The TypeScript adapter and adversarial contract tests are implemented on the Hito 6 feature branch.
- The OTS binary parser/cryptographic engine remains an explicit dependency boundary. The adapter must not be represented as a complete end-to-end OTS implementation until a pinned provider backed by the official OpenTimestamps implementation (or an equivalently audited implementation) is integrated and validated with real `.ots` vectors.
- The official `opentimestamps-client` project declares LGPL-3.0-or-later. Do not vendor, modify, or redistribute its code as part of proprietary ASTON artifacts without legal review; prefer an operator-managed, separately installed verifier process with documented version/hash provenance.
- The current test suite uses deterministic provider and Bitcoin Core fixtures. It validates the adapter's state machine and chain/checkpoint handling; it does not prove the correctness of a production OTS parser, a live Bitcoin node, a production checkpoint ceremony, or deployment.
- Before enabling `VALID` in any regulator or production workflow, add official pending and completed `.ots` vectors, malformed-operation and digest-mismatch vectors, local-node integration tests, reorg/rollback tests, network-egress capture, provider pinning/SBOM, independent security review, and policy/checkpoint authentication.
- No deployment, production Worker/binding/secret change, R2 write, calendar submission, Bitcoin transaction, public release, repository visibility change, or license grant is part of this implementation.

This adapter is proprietary ASTON OS source in the existing private repository. Its interfaces may later support a separable verifier, but no public SDK release, patent exclusivity, certification recognition, or third-party rights are claimed.


### 14.5 Real OTS engine selection, supply-chain threat model and conformance vectors

#### Candidate and integration boundary

The preferred first source candidate for Phase 2 is the upstream Python client release `opentimestamps-client 0.8.0`, pinned to release commit `f3a9e92e4dcb89ed93396d71ec808b3290a438c4` in `opentimestamps/opentimestamps-client`. The matching protocol library is `opentimestamps 0.5.0`, pinned to release commit `8c3dc6fbdf6fcba054e78643e9df5eccd8c9fce4` in `opentimestamps/python-opentimestamps`. These commits were retrieved from the official repositories; a reproducible build must still verify tag/commit signatures against an independently authenticated maintainer key before granting trust.

The client 0.8.0 `pyproject.toml` declares `LGPL-3.0-or-later`, Python >=3.11, and `opentimestamps>=0.5.0,<0.6.0`; the protocol library 0.5.0 declares the same LGPL expression and Python >=3.11. This is the compatible release pair to evaluate. Both upstream 0.8.0/0.5.0 release notes identify security-related fixes: calendar redirect and whitelist handling, malformed proof handling, bounded integer/height parsing, and Git GnuPG data-boundary behavior. Prefer this pair over 0.7.2/0.4.x for the first controlled build. The official CLI documentation states that proof verification requires a local Bitcoin Core node; a pruned node is supported.

PyPI currently shows no build provenance for the 0.8.0/0.5.0 artifacts. Do not consume those prebuilt artifacts as the trust root. Clone the exact source commits, build in a clean runner, record raw artifact SHA-256 values, lock all runtime/build dependencies, generate an SBOM, and preserve build logs. The source commit and package version must match the release metadata exactly. Do not claim a reproducible build until two independent clean builds produce matching artifacts.

Preferred architecture: run the upstream `ots` verifier as a separate, unprivileged, operator-managed process in an isolated environment. ASTON invokes it through a narrow local adapter with a read-only proof input and a locally controlled Bitcoin Core RPC endpoint. Do not import LGPL Python modules into the proprietary Worker/runtime, vendor upstream source, or redistribute a combined proprietary binary without written legal review. Record the exact source commits, release artifact hashes, Python runtime, transitive dependency lock with hashes, SBOM, license texts, build provenance and vulnerability scan.

The JavaScript client is not the preferred initial provider: the surfaced npm release is old (0.4.9, last published roughly six years ago) and also LGPL-3.0. The TypeScript upstream repository has limited maturity/activity. Reconsider only after a fresh maintenance, security and conformance review. A Rust implementation may be evaluated as a future alternative, but no production choice is made here.

#### OTS engine-specific threat model

| Threat | Attack path / consequence | Required control and acceptance evidence |
|---|---|---|
| Malicious or compromised upstream release | Modified parser or package returns false attestations | Pin source commit and release artifact hashes; independently rebuild; verify signatures/provenance where available; SBOM, vulnerability scan and two-person dependency approval |
| Parser memory/CPU exhaustion | Crafted proof triggers unbounded allocation, recursion or expensive operation chains | Run out-of-process with strict memory/CPU/time/file-size limits, no privileges, read-only filesystem and bounded IPC; malformed/oversized/deep-chain tests |
| Parser differential / consensus bug | Different implementations interpret operation graph or attestation differently | Differentially verify the same corpus with pinned Python upstream and a second independent implementation; fail closed on disagreement |
| Wrong input binding | Valid proof for a different file or digest is accepted | Compute SHA-256 over the complete canonical AUPC envelope locally; pass exact 32-byte digest; require engine to prove that exact commitment; test one-bit and cross-receipt substitutions |
| Pending proof upgraded online | Verifier contacts an untrusted calendar and imports a malicious or unavailable path | Disable all egress at OS/container boundary; no calendar credentials; pending remains INDETERMINATE; only an independently obtained, re-verified completed proof can advance |
| Remote RPC / SSRF / data exfiltration | Engine uses arbitrary endpoint or leaks receipt/proof metadata | Restrict RPC to operator-configured loopback Bitcoin Core; allowlist read-only methods; block DNS/egress; capture network syscalls/traffic in tests |
| Bitcoin network or fork confusion | Proof is checked against testnet, stale fork, or attacker-selected chain | Verify chain name and genesis hash, trusted checkpoint hash/chainwork, active block hash and Merkle root, synchronized node and confirmation policy |
| OTS engine output spoofing | Wrapper trusts textual CLI output or attacker-controlled JSON | Parse a documented machine-readable result only if the CLI provides one; otherwise use a minimal reviewed subprocess adapter with strict exit-code/stdout/stderr handling and independently re-check the Bitcoin header in ASTON; never infer VALID from a success string alone |
| LGPL boundary / license contamination | Linking, modifying or redistributing LGPL code creates obligations | Keep upstream as a separately installed process; preserve notices/license and source offer obligations as applicable; legal review before distribution, modification, static/dynamic linking or bundling |

#### Official upstream conformance corpus

The initial upstream corpus below was retrieved from the official `opentimestamps/opentimestamps-client` repository at the same pinned source commit `6d711ab86e00dbb4c5160c2c2b703c551b438856`. The listed identifiers are Git blob SHA-1 values returned for those exact paths at that commit; they are **not** raw-file SHA-256 checksums. Before accepting the corpus into a build or test artifact, independently clone that commit, verify the signed tag/commit with the maintainer key, calculate and record SHA-256 over each raw vector, and preserve the upstream originals unchanged with attribution after license review. If fixtures are fetched in CI, pin the commit and verify both the Git blob identity and the independently recorded raw-file SHA-256.

| Upstream vector | Upstream blob SHA-1 | Intended coverage |
|---|---|---|
| `examples/hello-world.txt.ots` + `examples/hello-world.txt` | proof `d8357eb50f9f26136a367bcc7e8365b2ddd7e0f5`; source `980a0d5f19a64b4b30a87d4206aade58726b60e3` | Completed Bitcoin attestation; the upstream README documents successful verification at block 358391 |
| `examples/incomplete.txt.ots` | `f49cd3595c50ed52d8ffada5f8f84ceb18f4c1ca` | Pending proof requiring calendar assistance to obtain the Bitcoin path; in an offline test it must remain INDETERMINATE and must not initiate calendar access |
| `examples/two-calendars.txt.ots` | `1f3522c102e084a901db4c4c3bbfdf7b6ff1f098` | Multiple pending attestations and operation-graph inspection; no assumption that a pending calendar is a Bitcoin attestation |
| `examples/empty.ots` | `c4c3ea3e811a12490a95832e3974cc1b19942d57` | Historical completed proof / parser compatibility; bind to its exact documented target semantics before treating as a digest test vector |

The corpus must be extended with deterministic derivatives (never overwrite upstream originals): truncated file, appended garbage, flipped commitment byte, altered operation argument, substituted Bitcoin header attestation, invalid Merkle root, wrong-network header, duplicated/contradictory attestations, and resource-exhaustion/depth-limit cases. Each derivative must have a recorded parent vector, transformation script, expected classification and SHA-256 digest. Include both completed and pending proof states.

#### Phase 2 acceptance matrix

1. Verify the official completed vector with a local Bitcoin Core node and independently confirm its block height/hash, Merkle root, active-chain membership and confirmation count.
2. Verify the pending vector with egress disabled; expect INDETERMINATE and prove no DNS, calendar, explorer or external RPC access occurred.
3. Verify the multi-calendar vector; pending calendar branches must not be mistaken for Bitcoin attestations.
4. Verify exact AUPC envelope digest binding; mutate the receipt and proof independently and expect INVALID.
5. Verify malformed and resource-exhaustion derivatives under enforced process limits; process crashes/timeouts are INDETERMINATE, not VALID.
6. Verify wrong-network, wrong-genesis, stale-node, reorg, checkpoint rollback and insufficient-confirmation scenarios against a controlled local regtest fixture and a separately authenticated checkpoint.
7. Differentially compare parsed operation graph and final attestations against a second implementation or upstream CLI; discrepancies fail closed pending review.
8. Capture OS-level egress and process/file access; demonstrate that the verifier cannot access ASTON credentials, private keys, production endpoints or write to the repository.
9. Pin exact provider release/source commit, artifact hashes, transitive dependencies and SBOM; complete LGPL legal review and security review.
10. Only after all gates pass may the provider be wired into the adapter. Until then the injected OtsProofEngine remains an interface and Hito 6 Phase 2 is OPEN.

No upstream binary, wheel, source code, test vector or license is added to the proprietary ASTON distribution by this documentation change. No dependency is installed, no package is redistributed, and no production/deployment configuration is changed.


### 14.6 Public Bitcoin header cross-check and Bitcoin Core regtest contract — Hito 6 evidence boundary
The official-source build and offline corpus workflow adds a separate evidence step for the two complete upstream vectors (hello-world.txt.ots and empty.ots). It replays the operations emitted by the pinned OTS parser from the exact payload SHA-256, downloads each 80-byte header independently from Blockstream Esplora and mempool.space, and checks:

- both explorers agree on the block hash and raw 80-byte header for the attested height;
- double-SHA-256(header), in Bitcoin display byte order, equals the explorer's block hash;
- the header proof of work satisfies its compact nBits target;
- the Merkle root computed by replaying the OTS commitment path matches the Merkle root in the header, accounting for Bitcoin's internal/display byte order;
- both explorers report the block in their best/active chain; the report records both observed tip heights and derived confirmation counts;
- a one-byte mutation to an OTS commitment operation no longer reaches the expected Merkle root.

This is a public-data cross-check, not independent full-node validation. It relies on the two explorers for current active-chain membership and tip data, and does not validate every ancestor, accumulated chainwork, consensus state, or a regulator-authenticated checkpoint. The report records source URLs, retrieval time, header bytes, block hash, Merkle root, proof-of-work result and confirmations. Do not describe this as ots verify against a local mainnet node.

A separate Bitcoin Core regtest integration test exercises the actual loopback JSON-RPC reader and adapter contract against a locally started Bitcoin Core process. It mines a disposable regtest chain, verifies an injected test OTS-engine attestation against an active block, rejects a mutated proof at the engine boundary, invalidates the anchor block, mines a replacement branch, and rejects the stale branch's Merkle root. The OTS engine in this test is deliberately a deterministic test double; this validates RPC integration, active-chain lookup, reorganization handling and fail-closed adapter behavior, not OTS cryptography or mainnet.

**Evidence status — verified in OTS workflow #19 (2026-12-06):** PR #150 was merged to `main` (merge commit `b522e917a2ce7474bb7a73b74c8d751e29c3b8ec`). Workflow run [47619555353](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/47619555353) completed successfully on test head `93b16cedd143a58aa0ec8b03429305d061760893`. All workflow stages passed: pinned source builds, dependency/SBOM audit, four offline vector inspections, public header cross-check, checksum-verified Bitcoin Core 27.0 installation, locked Node test dependency installation, regtest adapter contract, and evidence upload. The dependency audit reported no known vulnerabilities.

#### Recorded public-header evidence

Both Blockstream Esplora and mempool.space returned the same 80-byte header and block hash for each vector, and both reported proof-of-work valid and `in_best_chain=true` at observed tip height 978981.

| Vector | Height | Block hash | Merkle root | Confirmations at capture |
|---|---:|---|---|---:|
| `hello-world.txt.ots` | 358391 | `000000000000000003e892881a8cdcdc117c06d444057c98b6f04a9ee75a2319` | `8a1b66ecb7cbd07d8139a7e7d7f2c41aab1f5009b8364aaf61d03ad245e47e00` | 620591 |
| `empty.ots` | 129405 | `0000000000000b4ad5e27dd5024232e2de475cbafd484744bf92228e7a7c7941` | `db29fdc2c27a1531ae08a9dff2d9e4dfedd9c902d16de542d8666a27367e5b71` | 849577 |

Capture timestamp: `2026-12-06T06:46:57.845443Z`. Each vector's altered-operation derivative produced a different Merkle root and was rejected by comparison. Confirmation counts are observations at that capture time, not permanent values.

#### Recorded Bitcoin Core regtest contract evidence

Bitcoin Core v27.0.0 ran on `regtest`; the initial disposable chain was mined to height 110. The anchor was at height 100.

| Assertion | Recorded result | Evidence |
|---|---|---|
| Active-chain anchor | `VALID` | Initial anchor hash `5a01fe5d17a2785ebefb59c5a09a56030464b49afdf2d07dfba5ce0ac1df5877`; Merkle root `241c4d5c9a79b539f304063a792a4c58d74da41c1131f0dcb9166a1dfc5d952c`; 11 confirmations observed by the adapter |
| Altered proof | `INVALID` | Assertion passed; adapter reason `proof_digest_mismatch` |
| Stale anchor after reorganization | `INVALID` | Replacement block hash `2eb0c29d7f084242365465867577ec24d37bca36d22b0541c2b30526915f52a5`; reason `ots_merkle_root_mismatch`; replacement Merkle root was asserted different from the original |

The run's `regtest-evidence.json` reported both mining addresses valid, `active_chain_contract=VALID`, `altered_proof_contract=INVALID`, `stale_branch_contract=INVALID`, and `stale_branch_reason=ots_merkle_root_mismatch`. The complete JSON is retained in the workflow artifact `ots-source-build-evidence` (artifact ID `15975246326`, SHA-256 `2888619f84e482228343c136c131d3ae00f126d9371da95f1e8826e793ae2d28`).

**Debug-log handling:** the successful run did not export a `debug.log`. The test harness reads and appends the last 160 lines only when `generatetoaddress` fails; on success it stops Bitcoin Core and removes the temporary regtest data directory. Therefore the structured regtest JSON and successful RPC/assertion logs are the retained evidence; no claim is made that a standalone debug.log was archived.

#### Acceptance and remaining limits

The three Hito 6 regtest acceptance assertions and both public-header cross-checks passed in workflow #19. This closes the previously failing test criteria for the defined adapter/RPC contract, subject to review/merge of this evidence update. The regtest uses a deterministic test OTS engine: it is not actual OpenTimestamps cryptographic proof verification. The header cross-check replays OTS commitment operations and checks headers/PoW using two public explorer data sources; it is not independent full-node consensus validation. The offline `ots info` corpus inspection is parsing/structure evidence, not `ots verify`.

Hito 7 remains responsible for independent verification with a trusted, synchronized Bitcoin Core mainnet node (full or supported pruned configuration), including consensus validation, active-chain/chainwork/checkpoint checks and actual `ots verify`. The upstream OTS engine remains a separately pinned dependency boundary and is not yet integrated into the TypeScript adapter. No production deployment or infrastructure change is implied by these test results.


## 15. Commercial transition — Design Partner first; Hito 7 paused

**Status recorded: 2026-12-06**

### 15.1 Repository confidentiality and IP posture

- GitHub repository `adminastonpay-blip/agente-OS-15.5-hector-zapata` was checked through the GitHub repository API on 2026-12-06. The API returned `private: true` and `visibility: private`; default branch: `main`.
- This records the observed repository state at the time of the check. It does not replace periodic access review, branch-protection review, collaborator review, or secret-scanning controls.
- The repository remains proprietary. No source code, license, ownership, or access permissions are changed by this commercial transition.
- Investor and customer-facing materials must be shared through controlled channels and must not be added to public repositories or sent with internal source, secrets, signing keys, customer data, or private policy details.

### 15.2 Data Room status

- Data Room v0.1 has been generated outside the Git repository as a local package: `ASTON_Investor_Data_Room_v0.1.zip`.
- Package SHA-256: `1ce5fa1f504da03004a4bd42eeaeb2e4b58bb9fb8d01de53f6dcbba6740d819f`.
- The package includes the Hito 6 evidence manifest and original workflow evidence, competitive map, insurer pilot outline, investor pitch deck, executive brief, and supporting provenance/SBOM material.
- The Data Room is a generated working package, not an independently audited data room, not a legal due-diligence certification, and not evidence of customer adoption or revenue.
- The package remains outside this repository. Access should be granted selectively after recipient identity and confidentiality requirements are confirmed.
- Outstanding diligence items remain: corporate/legal records, cap table, IP assignments and chain of title, audited financials/runway, customer LOIs/contracts, validated pricing, independent security assessment, privacy controls, and incident-response materials.

### 15.3 Hito 6 — evidence boundary

Hito 6 is treated as closed for its defined acceptance scope based on the successful OTS workflow #19 (run ID `47619555353`) and the evidence recorded above. The three Bitcoin Core regtest adapter-contract assertions passed: active-chain anchor `VALID`, altered proof `INVALID`, and stale branch after reorganization `INVALID`. The two completed OTS vectors also passed the documented public-header cross-check against Blockstream Esplora and mempool.space.

These results must be described precisely:
- The regtest used a deterministic test OTS engine; it validated the Bitcoin Core RPC/adapter contract and reorganization handling, not end-to-end OTS cryptographic verification.
- The public-header cross-check used two public explorer data sources; it was not independent full-node consensus validation.
- The upstream OTS engine remains a separately pinned dependency boundary and is not yet integrated into the TypeScript adapter.
- Hito 6 does not establish production deployment, certification, regulatory recognition, legal compliance, customer adoption, or exact wall-clock proof of creation.

### 15.4 Commercial priority and Design Partner offer

The immediate objective is to secure one insurer or insurance-technology Design Partner for a controlled 8–10 week pilot. The proposed commercial range is **€15,000–€30,000**, subject to scope, procurement, tax, legal terms, and written agreement.

Pilot hypothesis:
- Create a signed AUPC receipt for each selected workflow action, linking the actor/authority, applicable policy reference, decision, approval context, and integrity-protected evidence references.
- Allow an authorized reviewer to verify the receipt and evidence package offline using independently provisioned trust material, without depending on ASTON's hosted issuer at verification time.
- Run in shadow/assurance mode. ASTON does not automatically deny, approve, settle, or alter coverage/payment decisions.
- Do not put personal data, claim documents, or confidential evidence on a public blockchain or public calendar. Retain source records in the customer's controlled systems.
- Agree measurable acceptance criteria before kickoff: receipt coverage, tamper detection, offline-verification reproducibility, false-block rate, verification latency/cost, audit-preparation effort, and zero unauthorized disclosure.

The first outreach target is Gustavo (León), plus suitable insurance/fintech contacts in Argentina. The request is for an exploratory meeting and a potential Design Partner relationship, not a representation that a customer has already agreed.

### 15.5 Hito 7 decision gate — paused

Hito 7 mainnet work is **PAUSED** until a prospective customer signs a Letter of Intent (LOI) or equivalent written Design Partner commitment and the owner explicitly authorizes resumption.

The LOI should identify the participating legal entity, executive sponsor, business owner, pilot scope, data/access boundaries, target dates, success criteria, commercial intent, confidentiality terms, and a named path to a definitive pilot agreement.

When the gate is satisfied, Hito 7 must resume as a separately scoped engineering phase. It still requires a trusted synchronized Bitcoin Core mainnet node, independently authenticated checkpoint and chainwork/active-chain validation, integration of a pinned real OTS verification engine, and the corresponding adversarial/offline tests and security review. Hito 6 completion must not be used to imply that these Hito 7 requirements are already complete.

No Hito 7 code, mainnet verification, deployment, production infrastructure change, or customer-data integration is authorized by this status update.


## 16. AI Safety Alignment — relación con los principios de Stuart Russell

**Status:** arquitectura alineada conceptualmente; no constituye una implementación completa de la teoría de Russell, una prueba formal de alineación, ni una certificación de seguridad.

### 16.1 Marco conceptual y alcance de la afirmación

La referencia principal es el enfoque de *beneficial machines* desarrollado por Stuart Russell: los sistemas deben perseguir objetivos compatibles con las preferencias humanas, reconocer que esas preferencias no son conocidas con certeza y permitir que la intervención humana siga siendo efectiva. En el planteamiento del *off-switch game*, la incertidumbre del agente sobre el objetivo humano puede hacer racional que acepte corrección o apagado en lugar de resistirse.

ASTON adopta elementos arquitectónicos compatibles con esa orientación: autoridad humana explícita, límites de ejecución, capacidad externa de interrupción, trazabilidad y verificación independiente. La correspondencia es de diseño e intención. No se afirma que ASTON implemente el modelo matemático completo de Russell, que haya demostrado aprendizaje de preferencias humanas, ni que sus controles garanticen por sí solos un comportamiento beneficioso.

### 16.2 Correspondencia entre principios y capacidades ASTON

| Principio o problema de diseño | Capacidad ASTON relacionada | Qué aporta hoy / límite de la afirmación |
|---|---|---|
| Incertidumbre sobre las preferencias u objetivos humanos | Control Gate y políticas explícitas | Permiten evaluar acciones contra reglas y autoridad configuradas. No infieren ni aprenden automáticamente las preferencias humanas completas. |
| Intervención, corrección y posibilidad de detener el sistema (*off-switch*) | SafetyInterlock, Kill Switch y rutas de bloqueo | Proporcionan un límite externo de ejecución si el control está fuera del dominio de autoridad del agente, protegido contra anulación y probado en el despliegue concreto. La mera existencia del componente no demuestra esas propiedades en todos los entornos. |
| Aprobación y supervisión humanas | `REQUIRE_APPROVAL` y flujos de aprobación | Mantienen a una persona autorizada en el circuito para acciones definidas como sensibles. La eficacia depende de identidad, contexto suficiente, independencia del aprobador y ausencia de rutas alternativas que eludan la aprobación. |
| Rendición de cuentas y reconstrucción de acciones | AUPC y ledger/evidencia | Vinculan acción, actor/autoridad, política, aprobación y referencias de evidencia mediante recibos verificables. La integridad del recibo no prueba que los datos de entrada fueran verdaderos, que la decisión fuera correcta o que el resultado fuera beneficioso. |
| Robustez frente a dependencia de un proveedor | Arquitectura multi-cloud / neutralidad de proveedor | Puede reducir dependencia operativa y facilitar controles consistentes entre entornos. Es una decisión de resiliencia y gobernanza, no un principio específico ni una prueba de alineación de Russell. |

**Evaluación cualitativa actual:** ASTON contiene mecanismos de control y supervisión que son compatibles con partes importantes del enfoque de Russell. La madurez demostrable debe evaluarse por capacidad, límites de confianza, pruebas adversariales y comportamiento en el entorno real; no por la cantidad de componentes nombrados.

### 16.3 Brechas para una futura versión 2.0

Las siguientes capacidades son propuestas de roadmap. No se consideran implementadas ni autorizadas por este documento.

1. **Representación de incertidumbre calibrada.**
   - No tratar el `confidence_score` autodeclarado por un LLM como probabilidad fiable de corrección.
   - Registrar, cuando exista, señales de incertidumbre con procedencia y método: calibración por tarea/dominio, dispersión entre muestras o modelos, detección de fuera de distribución, calidad de recuperación y disponibilidad de evidencia.
   - Separar incertidumbre epistémica, ambigüedad de instrucciones, insuficiencia de evidencia y riesgo de política; no colapsarlas en una única cifra sin semántica.
   - Definir umbrales por riesgo y acción. Ante incertidumbre alta, evidencia insuficiente o señal no confiable, el comportamiento debe ser abstenerse, pedir aclaración o escalar a revisión humana; nunca ampliar permisos automáticamente.
   - El SafetyInterlock debe consumir señales tipadas y verificables como entradas auxiliares de política, pero mantener autoridad de bloqueo independiente del modelo. El LLM no puede fijar, elevar ni anular su propio umbral de seguridad.

2. **Trazabilidad estructurada de decisión e interpretabilidad operativa.**
   - Extender el registro de acción para incluir identificador y versión del modelo, versión/configuración relevante, referencias o hashes de entradas permitidas, contexto de recuperación, herramientas invocadas, salida estructurada, señales de incertidumbre, regla/política aplicada, resultado de evaluación, aprobación humana y resultado de ejecución.
   - Registrar referencias a evidencia y metadatos suficientes para reproducir una evaluación dentro de los límites de privacidad y retención; evitar copiar datos personales o secretos innecesarios al ledger.
   - Proporcionar explicaciones operativas comprobables: qué regla se aplicó, qué evidencia fue considerada, qué control bloqueó o permitió la acción y quién autorizó la excepción.
   - No exigir ni almacenar cadenas privadas de razonamiento (*chain-of-thought*) como supuesto requisito de interpretabilidad. Una traza estructurada, explicaciones acotadas y artefactos reproducibles son preferibles para auditoría y minimizan exposición de información sensible.

3. **Preferencias humanas y autoridad explícita.**
   - Definir cómo se expresan, versionan y resuelven preferencias, prioridades y conflictos entre usuarios, organización, contrato y política.
   - Exigir una autoridad identificable para acciones sensibles y registrar delegación, vigencia, alcance y revocación.
   - Cuando las preferencias sean ambiguas o contradictorias, no inferir silenciosamente una autorización: solicitar aclaración o escalar.

4. **Pruebas del off-switch y de no-resistencia.**
   - Probar que el agente no puede desactivar, eludir, retrasar indebidamente ni reconfigurar SafetyInterlock/Kill Switch.
   - Verificar la detención de nuevas acciones, el tratamiento seguro de tareas en vuelo, la revocación de credenciales temporales y la persistencia del estado de bloqueo.
   - Incluir pruebas adversariales de prompt injection, abuso de herramientas, escalada de privilegios, rutas alternativas, fallos de red y recuperación tras reinicio.
   - Medir y documentar el comportamiento observado; no inferir seguridad únicamente a partir de una revisión de diseño.

5. **Evaluación continua y gobernanza.**
   - Establecer métricas y conjuntos de pruebas por dominio: tasa de abstención correcta, errores de autorización, acciones bloqueadas, anulaciones humanas, falsos bloqueos, fallos de detección de incertidumbre y divergencia entre versiones.
   - Someter cambios de modelo, política y herramientas a revisión, pruebas de regresión y aprobación proporcional al riesgo.
   - Mantener separación de funciones entre quien propone una acción, quien la aprueba y quien administra los controles críticos.

### 16.4 Criterios de aceptación propuestos para 2.0

La versión 2.0 no debe declararse alineada o segura por el mero hecho de añadir un campo `confidence_score` o un nuevo registro. Como mínimo, la evaluación futura deberá demostrar:

- Señales de incertidumbre con semántica documentada, calibración medida en el dominio previsto y comportamiento seguro cuando falten o sean inválidas.
- Política de abstención/escalamiento comprobada ante incertidumbre, ambigüedad y evidencia insuficiente.
- SafetyInterlock y Kill Switch fuera del control efectivo del agente, con pruebas de no-elusión y recuperación segura.
- Trazas de decisión estructuradas que permitan reconstruir actor, modelo, entradas referenciadas, herramientas, política, aprobación y resultado sin depender de razonamiento privado no verificable.
- Pruebas adversariales, de aislamiento multi-tenant, de privacidad y de integridad del registro; resultados y límites publicados internamente con versiones reproducibles.
- Revisión independiente de seguridad y autorización explícita del propietario antes de activar estas capacidades en producción.

### 16.5 Estado y decisión de roadmap

- Este apartado documenta alineación conceptual y brechas futuras; no cambia código, interfaces, políticas, modelos, secretos, infraestructura ni configuración de despliegue.
- La incorporación de señales de incertidumbre, trazas extendidas, nuevos gates o experimentos con modelos queda **POSTERGADA para ASTON 2.0** y requiere un alcance técnico separado, evaluación de privacidad y autorización expresa.
- **Hito 7 permanece PAUSADO** hasta que exista una LOI o compromiso escrito equivalente de Design Partner y el propietario autorice expresamente su reanudación. Este apartado no satisface ni modifica ese gate.
- La fase comercial y las conversaciones con potenciales Design Partners continúan siendo la prioridad. No se presume aceptación de clientes, certificación, validación independiente ni despliegue de estas capacidades.

## 12. External security badges and evidence status — 2026-12-06

This section records the public repository state and evidence available at review time. It does not claim certification, conformance, or a badge level that has not been independently established.

### 12.1 OpenSSF Scorecard

- The repository contains `.github/workflows/scorecard.yml`, which runs the OpenSSF Scorecard action and uploads a SARIF report as a workflow artifact.
- After the repository visibility changed to public, the workflow was updated in this PR to set `publish_results: true` and retain the required `id-token: write` permission.
- The public badge is included in README. It must be treated as pending until a successful post-merge run publishes a result and the scorecard.dev endpoint returns it for this exact repository.
- A successful GitHub Actions run or uploaded SARIF artifact is not itself a published Scorecard score or an endorsement.

### 12.2 SLSA Build provenance

- SLSA Build L3 is **not asserted as achieved**. The 2026-12-06 main-branch run generated a Sigstore bundle containing an in-toto SLSA provenance v1 statement for the SPDX SBOM evidence, not for a Worker release artifact.
- The retained file is named `provenance.intoto.json` inside the GitHub Actions provenance artifact; it is a Sigstore bundle (media type `application/vnd.dev.sigstore.bundle.v0.3+json`), not a newline-delimited `.intoto.jsonl` file.
- The SBOM subject digest and checksum-file subject digest are recorded in the statement. The SBOM bytes were retrieved and their SHA-256 matched the subject digest. The GitHub artifact ZIP digest also matched the artifact API's reported digest.
- The bundle has **not yet passed independent signature verification with `slsa-verifier`** in this environment; the verifier binary was not installed. Presence of a certificate, transparency-log material, a successful attestation job, and matching digests are not substitutes for running the verifier against the expected repository, workflow, ref, and artifact.
- This is watcher provenance for SBOM evidence. It does not establish provenance for a named Worker release, and the available evidence does not establish all Build L3 requirements, including the required build-platform isolation and hardening guarantees.
- A CI pass, dependency audit, SPDX SBOM, Scorecard SARIF, or workflow badge does not independently establish SLSA Build L3. Do not publish an L3 badge or claim L3 until the release artifact, provenance, verifier result, and platform requirements are independently evidenced.

### 12.3 OpenSSF Best Practices

- ASTON already has an OpenSSF Best Practices assessment, project ID **16840**, linked to this source repository.
- The public project page currently reports **in progress**, with the Basics section at 0/5. This is not Passing, Silver, or Gold.
- README uses the official project badge endpoint, which reflects the live assessment status. The badge must not be described as a certification or guarantee.
- The assessment questionnaire must be completed truthfully with evidence. In particular, do not claim an open-source license unless the owner has approved and actually published the applicable license.

### 12.4 README badge publication gate
- OpenSSF Best Practices: badge reflects project 16840's live status; do not describe an earned level until the site reports it.
- OpenSSF Scorecard: public results are enabled by this PR's workflow change; the badge remains pending until a successful run publishes a result for this repository.
- SLSA Build L3: no badge until a specific released artifact has independently verified L3 provenance.

A badge image is a pointer to evidence, not evidence by itself. Never describe a workflow being present or passing as proof of a security level. Preserve this distinction in investor, customer, and insurer materials.



## 17. Repository visibility change — 2026-12-06

- The repository owner changed `adminastonpay-blip/agente-OS-15.5-hector-zapata` to **public** on 2026-12-06. GitHub API verification returned `visibility: public` for repository ID `1442791014`, default branch `main`, commit `7494c478e4af0a710b14b9b42c62871f79ba7012` at the time of inspection.
- Earlier statements in this document that describe the repository itself as private are historical records of the state observed at their stated dates. They do not describe the current visibility.
- Public visibility exposes the committed source, documentation, and Git history. It does **not** itself grant an open-source license or transfer ownership, but it materially increases disclosure and copying risk. No license file or license grant is added by this update.
- The repository has not yet undergone a complete human-reviewed public-release/IP/secret audit. GitHub Actions Secret Leak Scan and Dependency Vulnerability Audit both failed on the first observed public push; their job logs were unavailable from GitHub at inspection time, so the cause is unresolved. Do not assume these failures are harmless or that no secret is exposed.
- Before treating this repository as a deliberate public release, review the full Git history, current and historical secrets, customer/private evidence, internal endpoints, policy logic, and chain of title. Rotate any credential that may have been committed, even if later deleted from the current tree.
- This visibility change does not authorize migration, production deployment, publication of signing keys, a real Trust Manifest, or merging unrelated PRs. Preserve the existing ASTON 15.5 behavior and keep proprietary signing custody and customer data out of public history.

## 18. SLSA SBOM provenance evidence and Trust Manifest PR status — 2026-12-06

### 18.1 Main-branch SBOM provenance

- Source commit: `d2fb2e58672fe4bf086e3c7bcdcc843e1bce51ff` (merge commit for PR #158).
- Workflow: `ASTON Supply Chain Assurance`, run ID `47631458542`; both `Dependency audit and SPDX SBOM` and `Signed SLSA provenance for SBOM evidence / attest` completed successfully.
- Provenance artifact: `aston-slsa-provenance-d2fb2e58672fe4bf086e3c7bcdcc843e1bce51ff`, artifact ID `15980500212`.
- Downloaded archive SHA-256: `1b10022e4c3d9d5a56edd21c0216c29a8b810aa4a92b7cb2aaf5f95731c77602` (matches GitHub artifact API digest).
- Extracted statement file: `provenance.intoto.json`; SHA-256: `fcb9c089183e396aef6e9e2da5e6c64a803f909e7858ddb9726745da3b78edfb`.
- SBOM artifact: `aston-sbom-d2fb2e58672fe4bf086e3c7bcdcc843e1bce51ff`, artifact ID `15980221307`.
- SBOM archive SHA-256: `72df2da66b2d4921f62df162b96c342e8066be8d177afe92ec4f95073c40b695` (matches GitHub artifact API digest).
- Extracted `aston-sbom.spdx.json` SHA-256: `ca83051ece53587b7b904b425443825cbaf111978f4015828f6669f40806cb5c`; this matches the provenance statement's SBOM subject digest.
- Extracted checksum file SHA-256: `4fde668c6eb0ca5c31dc73ba533f1d7385abf93e625f218cab54d8b36e27e258`; this matches the second subject digest in the statement.
- The statement declares predicate type `https://slsa.dev/provenance/v1`, watcher build type, source repository `adminastonpay-blip/agente-OS-15.5-hector-zapata`, ref `refs/heads/main`, and source commit `d2fb2e58672fe4bf086e3c7bcdcc843e1bce51ff`.
- **Verification status: PARTIAL.** The attestation job succeeded and subject digests match. Independent cryptographic verification with `slsa-verifier` was not performed because the verifier binary was unavailable in the inspection environment. No claim is made that the certificate chain, DSSE signature, Rekor inclusion proof, expected identity constraints, or all platform guarantees have been independently verified.
- **SLSA status: Build L3 NOT ACHIEVED / NOT CLAIMED.** The generated provenance covers SBOM evidence only, not a release Worker artifact. Build L3 isolation/hardening evidence and independent verifier output remain outstanding.

### 18.2 Trust Manifest verifier PR #155 — merged state and validation limits

- PR #155 (`feat(trust): add offline Trust Manifest signature verifier`) was merged externally on 2026-12-06. The observed merge commit is `6f0b17e29ba1e036e1a48d31cb6a9abb42285003`; head commit: `a57e95f07113c25345dfc14569158ff67b212dcb`. This record does not imply that the merge was performed or approved by this documentation change.
- The pull-request checks for the PR head reported seven failures: RAG Tenant Isolation TDD, ASTON Supply Chain Assurance, Dependency Vulnerability Audit, ASTON Engineering API CI, Cloudflare CI, Secret Leak Scan, and ASTON OS Audit Staging Validation. The Cloudflare preview was reported **Failed / Not deployed**. The available GitHub log blobs were unavailable, so those original failure causes remain unresolved.
- Post-merge main run `47631803637` reported successful Miniflare tests for SAFETY SQLite DO, Sovereign Key Registry SQLite DO, AUPC receipt SQLite DO, and local Worker + SAFETY DO.
- In that same post-merge run, the `Typecheck and Wrangler dry run` job was **cancelled** during `D1 runtime consumer contract rehearsal (local only)`. TypeScript, static guardrails, security regression, red-team, and configuration dry-run steps were skipped. The cancellation is not a passing result and does not establish why the rehearsal stopped.
- The dedicated `npm run test:trust-manifest` has **not yet been independently executed and recorded** against the current main commit in this evidence record. Do not describe the verifier as fully validated until that targeted test and the required current-main checks complete successfully.
- The verifier's stated boundary remains limited to the Ed25519 envelope signature and independently pinned test trust root. It does not validate CI provenance, full Trust Manifest schema, SBOM, IP digests, OTS/Bitcoin anchoring, revocation, or key lifecycle.



## 19. Main-branch Worker bundle provenance — independent verification (2026-12-06)

**Status: independently verified under the workflow's configured SLSA provenance spec 1.2, level 2 policy. This record does not establish complete SLSA Build L3 achievement.**

- Repository visibility confirmed private by GitHub API on 2026-12-06.
- Main commit: `0cf776dc73800de02999ec47407e967bd86d7016` (merge commit for PR #164).
- [Supply Chain Assurance run #225](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/47634233082): success. Dependency audit/SPDX SBOM/Worker bundle, signed provenance attestation, and independent verification all completed successfully.
- Independent verifier job: `146033725752`; verifier step reported PASS.
- Configured policy: SLSA spec `1.2`, level `2`; expected source repository and `main` branch; pinned builder and Sigstore signer; signatures required.
- Six subjects matched provenance digests: SPDX SBOM JSON, SBOM checksum, Worker bundle README, `index.js`, `index.js.map`, and Worker bundle checksum manifest.
- Provenance artifact: `aston-slsa-provenance-0cf776dc73800de02999ec47407e967bd86d7016`, artifact ID `15981022898`.
- Build evidence artifact: `aston-build-evidence-0cf776dc73800de02999ec47407e967bd86d7016`, artifact ID `15980662717`.
- Expiry at inspection: provenance 2027-03-06; build evidence 2027-01-05. Archive both before expiry.
- [Cloudflare CI #802](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/47634232773) on the same commit completed successfully. CI is not a production deployment.

### Claim boundary

The verifier log reports `PASS` and prints `SLSA Level: 3 (spec v1.0)`; however, workflow inputs explicitly requested spec 1.2 and level 2, and several BuildType controls are marked SKIP. ASTON therefore records successful independent verification under its configured SLSA 1.2 level-2 policy. **Do not claim complete SLSA Build L3 or add an L3 badge on the basis of this run alone.**

This verifies signature/builder/source constraints and subject digests within the configured policy. It does not prove source correctness, absence of vulnerabilities, runtime safety, production deployment, legal compliance, or third-party certification.

### Evidence preservation

Retain original artifacts, SHA-256 digests, complete verifier log, workflow definition at the verified commit, verifier/action versions, and retrieval timestamps. Archive artifacts before expiry. Keep private source, signing material, tenant evidence, and internal policies out of customer-facing disclosures.


## 20. P1 Local (Staging) cryptographic governance closure — 2026-12-08

**Status: CLOSED — LOCAL STAGING-STYLE VALIDATION ONLY.** This closure records the successful local P1 governance and end-to-end integration evidence. It does not close production identity, external trust, or deployment gates.

- Gobernanza criptográfica Ed25519 probada localmente con 12/12 tests. Cloudflare Access (MFA real) pendiente para producción.
- The isolated P1 full-integration test passed 1/1 and the independent AUPC SDK verifier returned `VALID` under the test runner's ephemeral trust configuration.
- The local approver JWT uses issuer `aston-p1-local-staging-issuer`, audience `aston-safety-interlock`, EdDSA/Ed25519, a maximum 90-second lifetime, and claims bound to the approver role, tenant, approval ID, and exact action digest. Invalid signature, issuer, audience, expiry, tenant, and action scope are rejected by the tested paths.
- The local test exercises the actual SafetyInterlock SQLite Durable Object and the local P1 integration path. Ephemeral keys and local state are created for the test and removed during teardown.
- The AUPC `VALID` result is scoped to the ephemeral test issuer/key registry and separately signed test timestamp authority. It is not evidence of a production trust root, externally operated timestamp service, Cloudflare Access identity, real MFA, remote staging deployment, or an external real-world side effect.
- Production approver authentication remains Cloudflare Access-only. Do not add the local issuer to production configuration or relax production identity checks.
- Production closure remains gated on real Cloudflare Access JWT/JWKS and MFA validation, independently governed AUPC trust roots and timestamp verification, production binding review, and a separately approved deployment plan.

**Evidence references:** P1 governance CI run [#48023393457](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/48023393457); P1 full integration CI run [#48023393308](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/48023393308); local integration evidence report [P1_FULL_INTEGRATION_RESULTS.md](../assurance/P1_FULL_INTEGRATION_RESULTS.md). These references identify the previously recorded test runs; reruns on the current PR head must be recorded separately.

**Decision:** P1 Local (Staging-style) is closed as a cryptographic and integration test milestone. Production P1 remains OPEN. No payment capability, production deployment, Cloudflare Access activation, or production infrastructure change is authorized by this closure.
