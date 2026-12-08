# ASTON Q0 — AUPC Trust Infrastructure Reconciliation Plan
**Date:** 2026-12-08  
**Status:** planning only; no implementation or deployment authorized  
**Baseline:** current `main` source/configuration reviewed after PRs #221 and #222 were merged.

## 1. Purpose

Define the smallest safe sequence to reconcile the intended AUPC trust topology with the connected Cloudflare account. Preserve ASTON OS 15.5 and all working services. Do not migrate repositories, replace the Ed25519 AUPC v1 format, activate PQC, or deploy anything as part of this plan.

## 2. Evidence baseline

### Repository configuration
- Primary Worker: `agente-os-15-5-hector-zapata`.
- `wrangler.toml` declares the `AUPC_RECEIPTS` Durable Object binding and `AupcReceiptStore` SQLite class.
- The same primary config does not declare service bindings for `AUPC_PROOF_SOURCE`, `AUPC_TRUST_REGISTRY`, or `AUPC_TIMESTAMP_VERIFIER`.
- `wrangler.registry.toml` defines a separate Worker named `aston-aupc-key-registry`, with `workers_dev = false`, and its own `AUPC_KEY_REGISTRY` Durable Object.
- `src/routes/proof.ts` fails closed if proof source, receipt store, or AUPC signing configuration is unavailable.
- `src/routes/proof-verify.ts` fails closed with `INDETERMINATE`/503 if registry or timestamp-verifier services are unavailable.
- AUPC issuer imports Ed25519 PKCS#8 material from Worker environment configuration; the generic KMS provider has no production client/factory identified in the reviewed source call graph.

### Connected Cloudflare account — read-only metadata
- Primary Worker exists: `agente-os-15-5-hector-zapata`.
- Live settings metadata did not list `AUPC_RECEIPTS`, `AUPC_PROOF_SOURCE`, `AUPC_TRUST_REGISTRY`, or `AUPC_TIMESTAMP_VERIFIER`.
- Registry Worker `aston-aupc-key-registry` was absent from the account; direct settings lookup returned Cloudflare 404 / error 10007.
- Account Worker inventory returned only the primary Worker and `aston-engineering-api-staging`.
- The staging Worker name differs from `wrangler.staging.toml`'s `aston-os-21x-audit-staging`.
- Latest primary deployment metadata returned a deployment created 2026-12-04T17:43:53Z with 100% traffic on one version.
- No secret values were read, no application request was sent, and no settings or deployments were changed.

**Interpretation:** repository intent and connected-account deployment metadata do not currently match. This is an operational deployment/configuration gap, not proof of a code exploit or proof that no other account/external service exists.

## 3. Target topology (logical only)

The intended trust path should be explicit and private:

1. Primary ASTON Worker authenticates the caller and resolves the authoritative operation through a dedicated proof-source service.
2. The primary issuer signs a receipt using an explicitly identified, environment-isolated signing authority. Private key custody and rotation must be evidenced.
3. The receipt is stored in the existing tenant-partitioned `AUPC_RECEIPTS` Durable Object.
4. The independent verifier obtains public-key lifecycle state from a separately governed registry service.
5. The independent verifier obtains timestamp/transparency validation from a separately governed timestamp service.
6. The verifier binds receipt, tenant, key lifecycle, timestamp, signature, and evidence package and returns `VALID`, `INVALID`, or `INDETERMINATE`.
7. All service-to-service links use private service bindings with explicit caller authentication/authorization where required. No public `workers.dev` route is introduced for trust services.

The registry and timestamp verifier must not be allowed to accept trust anchors supplied by the evidence package itself.

## 4. Ordered remediation gates

### Gate A — ownership and environment reconciliation (NO CHANGES)
- Confirm the intended Cloudflare account and environment for the primary Worker, registry, proof source, and timestamp verifier.
- Identify the actual staging Worker owner and reconcile the name drift between repository and account.
- Identify whether proof-source and timestamp services already exist under other names or accounts.
- Confirm data residency, tenant isolation, operators, service owners, and who may approve registry mutations.
- Produce a sanitized inventory containing names, IDs, binding types, service targets, deployment versions, and public-key fingerprints only. Never read or export private secret values.

**Exit evidence:** owner-approved topology and resource inventory. No new resource creation.

### Gate B — signing authority and key lifecycle (NO CHANGES)
- Identify the AUPC signing key ID and algorithm profile in each environment.
- Determine whether the current PKCS#8 environment variable is a Cloudflare secret binding, how it is provisioned, who can change it, and how rotation/revocation/recovery work.
- Decide whether a concrete remote KMS/HSM provider is available and compatible with Ed25519. Do not assume the abstract `KmsSignatureProvider` means KMS is connected.
- Specify key version pinning, dual-key overlap, public-key publication, emergency revocation, audit events, and rollback.
- Preserve old public keys and historical Ed25519 verification.

**Exit evidence:** approved key custody design and tested non-production key lifecycle procedure. No key generation or rotation in this phase.

### Gate C — staging topology contract (DESIGN ONLY)
- Define exact service names and private service-binding relationships for proof source, key registry, timestamp verifier, and primary staging Worker.
- Confirm the intended registry Durable Object class/storage lifecycle and ownership.
- Define authenticated registry mutation and separation of duties; read-only key resolution must be distinct from administrative key lifecycle operations.
- Define timestamp proof format, trust anchors, validation source, clock assumptions, and outage semantics.
- Reconcile the staging Worker name before changing Wrangler configuration.
- Keep all resources isolated from production D1, Durable Objects, secrets, and external side effects.

**Exit evidence:** reviewed staging topology diagram, service contracts, and resource ownership. No configuration changes yet.

### Gate D — isolated staging implementation (REQUIRES SEPARATE APPROVAL)
Only after Gates A–C are signed off:
- Add or correct the minimum staging-only service bindings and secret references.
- Provision or register the dedicated registry and timestamp services only in the approved staging account/environment.
- Do not touch primary production bindings, production keys, DNS, routes, Access, or live databases.
- Add health/readiness checks that prove dependency identity without exposing secrets.
- Exercise issue → store → resolve key → verify timestamp → independent verification using synthetic tenants and synthetic data.
- Verify fail-closed behavior when each dependency is missing, wrong, unavailable, or returns malformed data.
- Verify cross-tenant isolation, registry mutation authorization, key revocation timing, replay resistance, and no trust-anchor injection.

**Exit evidence:** CI pass, staging deployment metadata, test logs, sanitized binding map, and independent reviewer approval. Do not infer success from a dry run alone.

### Gate E — production change proposal (REQUIRES EXPLICIT USER APPROVAL)
- Present exact diff, target resources, rollback plan, expected downtime/impact, approvals, and verification evidence.
- Reconcile production deployment source/commit with the reviewed repository commit.
- Stage key custody and service bindings through a separately approved change window.
- Production rollout, key provisioning/rotation, Access changes, and deployment remain separately gated actions.

No action in this document authorizes Gate D or Gate E.

## 5. Acceptance criteria

AUPC trust topology is not considered operational until all are true:
- [ ] Primary Worker deployment commit is reconciled with the reviewed source.
- [ ] Receipt-store binding exists in the intended environment and is tenant-isolated.
- [ ] Proof-source binding targets an authenticated authoritative source.
- [ ] Registry Worker exists in the intended account and is reachable only through private service binding.
- [ ] Registry mutation authorization and approval provenance are independently verified.
- [ ] Timestamp verifier exists, has independently governed trust anchors, and validates the complete canonical envelope digest.
- [ ] AUPC signer custody, key ID/version, rotation, revocation, and recovery are documented and tested.
- [ ] End-to-end issue/store/independent-verify tests pass in isolated staging.
- [ ] Negative tests return `INVALID` or `INDETERMINATE` correctly; missing dependencies never produce `VALID`.
- [ ] Tenant-isolation and registry authorization tests pass.
- [ ] Historical Ed25519 AUPC v1 receipts remain independently verifiable.
- [ ] Independent security/cryptography review approves the final implementation and operational runbook.

## 6. Non-regression invariants

- No ASTON OS 15.5 migration or repository move.
- No replacement of functioning architecture or unrelated services.
- No production deployment or settings change without separate explicit approval.
- No private-key or secret-value disclosure.
- No PQC activation or change to historical Ed25519 receipt verification.
- No public exposure of the trust registry or timestamp verifier.
- No live external side effects during staging tests.
- No claim of independent verification unless the trust registry and timestamp authority are independent of the receipt issuer and evidence submitter.

## 7. Next action

The next action is a human ownership decision, not a code change: confirm which Cloudflare account/environment owns the intended staging registry, proof source, and timestamp verifier, and identify their service owners. Until that inventory is approved, keep the system fail-closed and do not add bindings or deploy missing services.

**Q0 status: OPEN — trust infrastructure reconciliation blocked on ownership and environment confirmation.**
