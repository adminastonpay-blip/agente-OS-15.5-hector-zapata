# ASTON Q0 — Trust-Chain and Runtime-Binding Trace
**Date:** 2026-12-08  
**Scope:** read-only source/configuration inspection of the repository default branch at baseline commit `5f7488225a73ffd1d59a3d8f19d8b5aeac2c7e60`.  
**Classification:** engineering assurance finding; not a penetration test, production attestation, or independent cryptographic audit.

## 1. Executive result

The repository contains substantial Ed25519 assurance components, including AUPC signing and verification, an append-only public-key lifecycle Durable Object, approver tokens, mission tokens, and an abstract KMS signature-provider contract. However, the inspected source does **not** establish one fully wired, production trust chain from signer custody through registry enrollment, timestamp validation, independent verification, and operational key lifecycle.

The most consequential distinction is:

- **Implemented source component** does not imply **instantiated production provider**.
- **Wrangler declaration** does not imply **deployed Cloudflare binding**.
- **A passing local integration test** does not imply **production key custody, trust-root enrollment, or timestamp authority**.

No runtime code, secrets, keys, databases, bindings, routes, Wrangler configuration, or production resources were changed during this review.

## 2. AUPC signing path

### Source path
- `src/routes/proof.ts` handles authenticated `POST /v1/proof/issue`.
- It requires an authenticated non-public tenant identity, `AUPC_PROOF_SOURCE`, `AUPC_RECEIPTS`, `AUPC_SIGNING_KEY_PKCS8_B64URL`, and `AUPC_KEY_ID`; absence fails closed.
- It resolves the operation from the authoritative proof-source service using the authenticated actor, tenant, and operation ID. Client-supplied claims such as tenant, actor, policy, and outcome are not trusted.
- It validates the returned record, hashes the source record, imports the PKCS#8 Ed25519 private key from the Worker environment, signs the canonical AUPC envelope, and stores it through the tenant-partitioned `AUPC_RECEIPTS` Durable Object.
- `src/core/attestation.ts` defines canonical JSON, SHA-256 digesting, Ed25519 signing, and local signature verification.

### Key custody finding
`src/core/signature-adapter.ts` defines `SignatureProvider`, `LocalDevSignatureProvider`, and `KmsSignatureProvider`. The KMS class delegates to an injected `RemoteKmsEd25519Client` and key ID, but this file contains no cloud KMS SDK/client, credential integration, key-version resolver, rotation mechanism, or production factory.

Repository-wide default-branch search found no production construction/use of `KmsSignatureProvider`; its concrete use found was a mock client in `tests/recovery-e2e.test.mts`. AUPC issuance in `src/routes/proof.ts` does not use this adapter: it imports raw PKCS#8 key material from `AUPC_SIGNING_KEY_PKCS8_B64URL`.

**Assessment:** the KMS interface is an architectural seam, not evidence that AUPC signing currently uses a non-exportable KMS/HSM key. The AUPC issuer's actual source path is environment-supplied PKCS#8 material. Secret values were not accessed.

## 3. AUPC trust resolution and independent verification

### Verifier contract
`src/core/aupc-verifier.ts` requires injected resolvers for:
1. receipt retrieval;
2. public-key lookup by `key_id`;
3. independently validated timestamp/transparency proof.

It verifies receipt and tenant binding, envelope structure, Ed25519 signature, key validity/revocation timing, and timestamp digest/time. It returns `VALID`, `INVALID`, or `INDETERMINATE`; a trusted timestamp is mandatory for `VALID`.

### Hosted route
`src/routes/proof-verify.ts` requires both `AUPC_TRUST_REGISTRY` and `AUPC_TIMESTAMP_VERIFIER`. If either is absent, the route returns `INDETERMINATE`/503. The route sends key resolution to the registry service and timestamp-proof validation to the timestamp verifier; the evidence package itself cannot supply trust anchors.

### Registry implementation and deployment boundary
`src/do/sovereign-key-registry.ts` implements a SQLite Durable Object with public-key records, append-only events, sequence/hash-chain checks, key-state projection, and actor/approver separation fields. It rejects private key material. Its comments explicitly delegate actor authentication, separation-of-duties enforcement, and approval-provenance validation to the calling administrative service.

`src/registry-worker.ts` exposes registry operations through a dedicated Worker adapter. `wrangler.registry.toml` names that Worker `aston-aupc-key-registry` and sets `workers_dev = false`; it describes a separate deployment, not a binding into the primary Worker. The inspected primary `wrangler.toml` declares the `AUPC_RECEIPTS` Durable Object, but does not declare service bindings for `AUPC_TRUST_REGISTRY` or `AUPC_TIMESTAMP_VERIFIER`, nor a deployment of the registry Worker.

The repository therefore contains the verifier contract and registry implementation, but the source/configuration snapshot does not prove the hosted independent trust chain is connected or deployed. The live account's binding state must be freshly rechecked before any operational claim; this source review did not query secret values or send production traffic.

## 4. Approval-token trust path

`src/routes/defense.ts` requires a Cloudflare Access identity with the explicit `approver` role, retrieves the pending approval context from SafetyInterlock, and binds the issued token to approval ID, tenant, and action digest.

`src/core/safety-approver-token.ts` signs a 90-second Ed25519 token using `SAFETY_APPROVER_TOKEN_SIGNING_KEY_PKCS8_B64URL`; verification uses the configured raw public key and checks issuer, audience, expiry, tenant, approval ID, action digest, and approver role. The verifier is fail-closed on missing configuration.

**Finding:** this path has explicit claims and short lifetime, but its signer still imports PKCS#8 material from Worker environment configuration. No KMS/HSM-backed provider is used by this module. The repository tests generate ephemeral keys for test fixtures; those tests do not establish production key custody or rotation.

## 5. Mission-token trust path

`src/core/token-issuer.ts` issues narrowly scoped EdDSA mission tokens only for a verified Access identity with `RECOVERY_ADMIN`, matching tenant, allowlisted HTTPS origin, bounded lifetime, mission hash, and unique JTI. It accepts an injected `SignatureProvider`.

`src/core/mission-token.ts` verifies Ed25519 signatures against a public key supplied out-of-band; the token cannot select its own key. `src/workflows/recovery.ts` and the primary entrypoint verify using `MISSION_TOKEN_PUBLIC_KEY`, then bind the claims to mission payload and consume the JTI through ControlGate.

Repository-wide search on the default branch found `new TokenIssuer(...)` in test files, but no production construction site. This is a source-search result, not proof that no external issuer exists. The production token verifier is present; the production signer/provider and its key lifecycle are not established by the inspected repository call graph.

## 6. Control Gate D1 permit signing

`src/core/d1-write-permit.ts` imports `CONTROL_GATE_D1_SIGNING_KEY_PKCS8_B64URL` directly to sign short-lived, action-bound Ed25519 permits; the adapter side verifies with the configured public key. This is separate from the generic KMS provider and likewise does not demonstrate non-exportable KMS/HSM custody.

## 7. Consolidated findings

| Area | Source evidence | Current assurance conclusion |
|---|---|---|
| AUPC signer | `proof.ts` imports PKCS#8 env key | Signing path exists; KMS/HSM custody not demonstrated |
| KMS abstraction | `signature-adapter.ts` interface/class | Contract exists; no production client/factory found |
| AUPC receipt storage | `AUPC_RECEIPTS` DO binding in primary Wrangler | Repository config exists; live deployment must be rechecked |
| Public-key lifecycle | Registry DO + separate registry Worker config | Implementation exists; primary service binding/deployed registry not established |
| Timestamp trust | Independent timestamp verifier binding required | No primary Wrangler service binding; live verifier not established |
| Hosted verifier | Fails closed without registry and timestamp services | Correct fail-closed contract; operational readiness unproven |
| Safety approver | Access role + action-bound 90s token | Good scope binding; direct PKCS#8 environment signer |
| Mission token | EdDSA verifier and injected issuer abstraction | Production verifier exists; production issuer construction not found in source search |
| D1 write permit | Direct PKCS#8 environment signer | Action binding exists; KMS/HSM custody not demonstrated |

## 8. Required next evidence gates (no implementation authorized by this report)

1. **Key inventory without secret disclosure:** identify key IDs, owners, purpose, environment, creation date, rotation date, and public-key fingerprints. Never export or print private key values.
2. **AUPC issuer custody:** identify the actual production secret/KMS source, access policy, rotation and revocation procedure, backup/recovery policy, and signer audit trail.
3. **KMS provider implementation:** locate or design a concrete provider only after confirming supported Cloudflare/KMS boundaries; prove key ID/version pinning, algorithm enforcement, timeout/failure behavior, and rotation compatibility.
4. **Registry deployment and authorization:** verify the dedicated Worker exists, its service binding is private, administrative caller authentication is enforced before registry mutation, and lifecycle events have independently verifiable approval provenance.
5. **Timestamp authority:** identify the actual timestamp verifier, trust anchors, evidence format, independent clock/source validation, outage behavior, and long-term reproducibility.
6. **Mission-token issuer:** establish whether an external issuer exists; if not, decide whether the current issuer is test-only or requires a production entrypoint. Do not add one until ownership and key custody are defined.
7. **Approval and permit keys:** map signer/verifier pairs, key IDs, environment separation, overlap windows, revocation, and rollback controls.
8. **Interoperability and PQC:** preserve historical Ed25519 verification. Introduce versioned algorithm profiles only after independent review, cross-implementation tests, downgrade-negative tests, and explicit trust-bundle compatibility.
9. **Deployment evidence:** refresh read-only Cloudflare binding/deployment metadata and prove each service binding reaches the intended isolated service. Do not deploy or alter bindings under this report.

## 9. Non-regression and scope

- No migrations, rewrites, or changes to functioning ASTON OS 15.5 components.
- No change to Ed25519 historical AUPC v1 verification.
- No PQC activation, key generation, key rotation, KMS provisioning, or secret access.
- No Cloudflare binding, Worker, DNS, Access, database, Durable Object, or production configuration changes.
- No production requests, deployments, or runtime tests.
- Findings are limited to the inspected repository source/configuration and GitHub search results; absence from a search result is not proof of absence in external systems.

**Q0 status: OPEN.** This report closes a source-trace evidence task only. It does not close production trust-chain assurance or authorize runtime implementation.


## 10. Read-only Cloudflare control-plane confirmation (2026-12-08)

A fresh read-only Cloudflare API metadata inspection was performed after the source trace. No secret values were requested or read. No Worker code, settings, bindings, secrets, routes, deployments, or production traffic were changed.

### Primary Worker
- Worker `agente-os-15-5-hector-zapata` exists in the connected account.
- Its current settings metadata lists the existing application bindings (AI, D1, queues, Durable Objects, Workflow, Analytics Engine, and configuration values).
- The active binding list does **not** contain `AUPC_RECEIPTS`, `AUPC_PROOF_SOURCE`, `AUPC_TRUST_REGISTRY`, or `AUPC_TIMESTAMP_VERIFIER`.
- It also does not list the AUPC, Safety approver, or Control Gate signing-key bindings described by the source environment contract.
- This is a material source-vs-live configuration discrepancy: the repository's primary `wrangler.toml` declares `AUPC_RECEIPTS`, but the live Worker settings response does not list it.
- The latest deployment returned by the deployment listing was created `2026-12-04T17:43:53Z`, with one version receiving 100% traffic. This is deployment metadata only; no application request was sent.

### Registry and staging Workers
- The account's Worker script listing returned only `agente-os-15-5-hector-zapata` and `aston-engineering-api-staging`.
- A direct read-only settings lookup for `aston-aupc-key-registry` returned Cloudflare 404 / error 10007: the Worker does not exist on this account.
- The staging Worker present in the account is `aston-engineering-api-staging`; repository `wrangler.staging.toml` names `aston-os-21x-audit-staging`. This name drift remains a separate deployment-reconciliation blocker.

### Operational conclusion
The AUPC production/hosted chain is **not operationally evidenced in the inspected Cloudflare account**. In particular, the active primary Worker does not expose the required receipt/proof-source/registry/timestamp bindings, and the separately configured registry Worker is absent from the account. This explains why the repository implementation cannot be treated as an active production trust service.

This finding does not establish whether another account or external service exists. It does establish that the inspected account's current Worker inventory/settings do not match the repository's intended AUPC trust topology. Do not resolve this by deploying the registry or adding bindings as part of Q0; first reconcile intended account, service ownership, isolation, approvals, and staging naming.

**Updated Q0 gate:** live trust-service deployment and binding reconciliation remains BLOCKED pending explicit operational review. No production change is authorized by this report.
