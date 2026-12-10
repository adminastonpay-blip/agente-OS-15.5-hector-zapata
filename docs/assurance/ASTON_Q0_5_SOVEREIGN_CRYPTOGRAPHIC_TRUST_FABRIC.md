# ASTON Q0.5 — Sovereign Cryptographic Trust Fabric

**Status:** Architecture charter — implementation gated by Q0.4.4 evidence and security review.
**Date:** 2026-12-09
**Parent:** ASTON OS 15.5 / Q0 production-closure plan.
**Compatibility:** Additive architecture. No repository migration, historical rewrite, or replacement of existing Ed25519 AUPC/DC-1 trust.

> Q0.5 defines a higher-level trust capability for ASTON. It is not a claim that the capability is implemented, certified, deployed, or patentable.

## 1. Mission

Make every security-sensitive ASTON action independently attributable to a durable issuing identity, a governed key lifecycle, an explicit trust policy, and verifiable evidence. Trust must survive key rotation, provider changes, tenant growth, and long retention periods without silently changing the meaning of historical records.

The capability supports Proof-Carrying Execution (PCE), AUPC, Attestation SDK, Decision Certificates, Control Gate, and SafetyInterlock through versioned interfaces. It does not bypass their authorization or human-approval controls.

## 2. Architecture layers

1. Issuer Identity Plane — stable issuer identities and authorized tenant, workload, purpose, and environment scopes.
2. Key Custody Plane — provider adapters for approved KMS/HSM/signing services. Private key material remains inside the custody boundary.
3. Lifecycle Evidence Plane — append-only registration, activation, rotation, retirement, revocation, and compromise events with independent approval and tamper-evident chaining.
4. Trust Resolution Plane — issuer-scoped public-key resolution, policy versions, validity intervals, revocation state, and historical trust decisions.
5. Verification Plane — independent online/offline verification using frozen schemas, canonicalization rules, test vectors, and explicit trust roots.
6. Continuity Plane — controlled transitions across key generations, providers, and algorithm profiles while preserving historical verifiability.
7. Evidence & Assurance Plane — signed trust bundles, transparency/timestamp evidence, operational metrics, reproducible tests, and audit exports.

Each plane has a versioned contract and explicit failure semantics. Failure to resolve identity, key, policy, or trusted time is INDETERMINATE or INVALID, never VALID.

## 3. Tenant and issuer identity policy

**Default logical model:** one stable issuer_id namespace per tenant for tenant-originated signing identities. issuer_id is provisioned through authenticated enrollment and is never derived from an untrusted request, mutable display name, or client-supplied key ID.

- key_id identifies one immutable key generation within an issuer and is never reused.
- Rotation creates a new key_id; it does not mutate or overwrite the prior public key.
- Every signed statement binds tenant_id, issuer_id, key_id, profile, algorithm, purpose/domain, schema version, actor/workload identity, and canonical payload digest as applicable.
- Trust lookup uses the pair (issuer_id, key_id) and validates tenant authorization separately. A key ID alone is never a tenant authorization credential.
- A platform-level issuer may exist only for explicitly platform-owned statements. It must not impersonate tenant issuers or sign tenant actions without explicit, auditable delegation.
- Cross-tenant key resolution, signing, evidence reuse, or authorization is denied by default and covered by adversarial tests.

### KMS/HSM isolation tiers

The architecture is provider-agnostic and policy-driven; it does not mandate one physical KMS key per tenant in every deployment.

- Dedicated assurance tier: dedicated KMS/HSM key (and, where required by threat model, dedicated account/project and administrative boundary) per tenant or issuer.
- Standard assurance tier: shared provider infrastructure may be used only where key handles, authorization policies, signer capabilities, audit trails, and tenant context are demonstrably isolated. Shared infrastructure never means shared private key material.
- Tier selection is explicit, documented, reviewable, and cannot be silently downgraded.
- Provider account, region, key ARN, key generation, issuer, tenant, environment, and policy version are bound in controlled metadata and evidence.
- Provider outage or permission failure never triggers fallback to a different algorithm or ephemeral key.

## 4. Proof-Carrying Key Lifecycle (PCKL)

Every lifecycle mutation produces an evidence event containing schema/profile version, globally unique event ID, registry ID, issuer ID, key ID, event type, monotonic sequence, previous-event hash, event hash, actor identity/role, independent approver, approval reference, exact command digest, reason code, effective/recorded times, and trusted-time source where required. Public-key descriptor and fingerprint appear only on registration.

The registry stores public material and metadata only. It MUST reject private keys, seeds, PKCS#8, secrets, credentials, and signing handles. Lifecycle events are append-only and transitions are validated against prior history.

## 5. Cryptographic continuity and agility

Continuity is achieved through explicit, versioned migration records—not by rewriting historical signatures.

- Preserve old public keys and verification rules for the declared retention period.
- Introduce a new key generation/profile, verify it independently, then activate it through approved lifecycle events.
- Define overlap windows and verifier policy for old/new generations.
- Record provider migration, algorithm migration, trust-root changes, and policy changes as independently auditable events.
- Historical verification evaluates key and policy state at relevant trusted time, including later compromise declarations and their effective times.
- Never re-sign old evidence and represent it as if originally signed by a new key.

## 6. Hybrid and post-quantum policy

ML-DSA-65 is the initial post-quantum signature profile under Q0.4.4, subject to provider interoperability and independent verification. Existing Ed25519 AUPC/DC-1 remains unchanged.

Where hybrid assurance is required, use separately identified signatures over the same canonical payload, each independently verified under an explicit policy. Do not invent a combined signature primitive, custom key combiner, or silent downgrade. Policy must state whether both signatures are required, how historical acceptance works, and how verifier failure is represented.

Use of a standardized PQC algorithm does not prove FIPS-validated module status, complete quantum security, or deployed production readiness.

## 7. Independent verification and trust distribution

The independent verifier must be deployable without access to the signing service. It consumes authenticated trust bundles containing versioned issuer/key metadata, policy identifiers, lifecycle evidence, and integrity/authenticity proofs.

- VALID: all required cryptographic, identity, tenant, purpose, policy, lifecycle, and time checks pass.
- INVALID: malformed data, signature mismatch, prohibited scope, or policy violation.
- INDETERMINATE: required trust source, timestamp, key history, or policy cannot be established.

Unknown or unavailable trust data must never be treated as success. Offline verification must disclose trust-bundle freshness and limitations caused by unavailable revocation updates.

## 8. Integration boundaries

Q0.5 provides trust services to PCE/AUPC and related consumers through narrow, versioned interfaces. It does not replace Control Gate authorization, SafetyInterlock and human approval, AUPC evidence requirements, tenant-scoped application authorization, or existing Ed25519 verification for legacy artifacts.

Each consumer integration is separately reviewed with compatibility tests and rollback strategy. No broad search-and-replace migration is allowed.

## 9. Delivery sequence and exit gates

| Gate | Deliverable | Required evidence |
|---|---|---|
| Q0.4.4 | Durable ML-DSA-65 issuer/key identity | Provider adapter contract, PQ registry lifecycle, exact-profile verifier, tenant isolation tests |
| Q0.5.1 | Issuer and tenant identity plane | Enrollment contract, delegation policy, negative cross-tenant tests |
| Q0.5.2 | Proof-Carrying Key Lifecycle | Append-only events, approvals, hash-chain verification, tamper tests |
| Q0.5.3 | Cryptographic continuity | Rotation, retirement, revocation, compromise and provider-transition rehearsals |
| Q0.5.4 | Trust policy and bundles | Signed/versioned bundles, freshness and offline verification semantics |
| Q0.5.5 | Hybrid and crypto agility | Separate signature verification, policy vectors, no-downgrade tests |
| Q0.5.6 | PCE/AUPC integration | Consumer-specific end-to-end evidence and regression suites |
| Q0.5.7 | Independent assurance | Threat model, reproducible test vectors, benchmark report, external review findings |

Q0.5 is not complete until all applicable gates have implementation evidence, CI results, threat-model review, and independent verification evidence. Documentation or fake-provider tests alone do not satisfy production readiness.

## 10. Security invariants

1. No private key material in Worker code, D1, R2, logs, registry, certificates, or Git.
2. No key lookup or authorization by key_id alone.
3. No cross-tenant signing, verification trust, or evidence authorization.
4. No automatic algorithm/provider fallback.
5. No lifecycle mutation without authenticated actor, independent approval, and exact command digest.
6. No historical trust claim without authenticated key history and trusted-time policy.
7. No production enablement while provider custody, recovery, rotation, revocation, monitoring, and incident procedures remain unverified.
8. No custom cryptographic primitive or unsupported security claim.

## 11. Intellectual-property and claims discipline

The architecture may create protectable implementation know-how, but novelty, patentability, freedom to operate, and ownership are not established by this charter. Preserve dated design records, implementation provenance, authorship/assignment records, and prior-art research. Obtain specialist IP counsel before patent, exclusivity, or valuation claims. Do not disclose sensitive implementation details publicly before an IP strategy is approved.

## 12. Non-goals and authorization boundary

This charter does not provision AWS KMS/HSM resources, create IAM roles, store credentials, connect live providers, modify production, deploy Workers, change Shopify, migrate repositories, or authorize irreversible actions. Those require separate explicit approvals and operational readiness gates.

It does not claim ML-DSA-65 is invulnerable, that ASTON is quantum-proof, that a QPU is in use, or that Q0.5 is implemented.

## 13. Immediate next implementation slice

After Q0.4.4 scope is confirmed, the first code slice should be a separately named PQ public-key registry contract and test suite. Keep the current Ed25519 SovereignKeyRegistry unchanged. The PQ registry must validate the exact ML-DSA-65 profile, canonical SPKI encoding and fingerprint, issuer/key scoping, append-only lifecycle, and rejection of private material. Only after those tests pass should a real Durable Object implementation be considered.


## 14. Implementation evidence ledger

### Q0.5.1 — issuer identity contract (first implementation slice)

**Status:** Implemented as a versioned validation contract and automated tests on branch `feat/q05-1-issuer-identity-contract`; awaiting CI and review. This is not yet a durable enrollment service or production authorization path.

The first slice defines:
- Stable tenant-scoped issuer identity descriptors with immutable issuer identifiers, explicit lifecycle status, activation time, and allowlisted environment/workload/purpose scopes.
- Fail-closed scope checks that bind tenant, issuer, environment, workload, and purpose.
- Explicit issuer delegation grants constrained to a subset of the delegator's existing scope, with approver and approval reference.
- Strict field allowlists, duplicate-scope rejection, canonical descriptor serialization, and negative tests for tenant substitution and scope escalation.

**Not yet implemented:** durable identity enrollment/storage, globally enforced issuer uniqueness, authenticated lifecycle mutations, append-only identity/delegation evidence, delegated signer runtime enforcement, independent trust bundle distribution, and AWS KMS/HSM integration. These remain separate implementation slices and must not be inferred from this contract-only milestone.

CI command: `npm run test:issuer-identity`. The Cloudflare CI workflow runs this targeted suite alongside Q0.4.4 tests.


## 15. Q0.5.2 — durable issuer identity ledger (implementation slice)

**Status:** Implemented on branch `feat/q05-2-durable-issuer-identity-store`; awaiting automated CI execution and review. This is an isolated Durable Object implementation and local Miniflare test configuration, not a production binding or public API.

The slice adds:
- SQLite-backed append-only issuer lifecycle events for enrollment, activation, suspension, and revocation.
- Global monotonic event sequence and SHA-256 hash chaining with full-chain verification on reads and writes.
- Tenant + issuer scoped resolution and history; duplicate enrollment is rejected by a partial unique index.
- Strict event field validation, actor/approver separation, approval command-digest validation, and private-key/secret material rejection.
- Miniflare test worker designed to verify lifecycle transitions, restart persistence, and cross-tenant non-disclosure.

**Security boundary:** the Durable Object is deliberately not bound to a public Worker route in this slice. Its future caller must authenticate the actor, independently authorize the approver, derive tenant context from trusted identity, and enforce authorization before invoking mutations. Actor/approver fields and a digest are audit assertions, not proof of authentication. No production configuration, KMS resource, IAM role, credential, or deployment is changed.

**Remaining before runtime enablement:** authenticated enrollment/mutation facade, policy enforcement for activation and revocation, delegation persistence and revocation, idempotency/replay handling, integration with AUPC/PCE and ML-DSA registry, independent verifier, threat-model review, and verified production provider custody.
