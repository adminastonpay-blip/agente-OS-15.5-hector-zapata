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
