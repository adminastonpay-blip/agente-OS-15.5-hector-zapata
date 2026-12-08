# ASTON Sovereign 2030 — Technical Traceability Audit

**Review type:** Read-only source, tests, and documentation inspection.  
**Status:** Preliminary engineering assessment; not a penetration test, runtime test, production verification, certification, or legal review.  
**Change scope:** This report only. No runtime code, workflows, dependencies, configuration, secrets, D1/DO resources, migrations, deployments, or Shopify surfaces were changed.

## 1. Executive finding

ASTON OS 15.5 has meaningful foundations for a sovereign verifiable-action platform: tenant-aware identity and RAG paths, Control Gate inference permits, SafetyInterlock with human approval, signed AUPC receipts, tenant-partitioned receipt storage, a read-only verifier, offline evidence/trust-bundle code, and a Bitcoin/OpenTimestamps verification adapter.

The inspected evidence does **not** establish the complete ASTON 2030 proposition end-to-end. The most consequential gap is the protected external side-effect boundary: the governed agent execution path inspected is marked `simulated: true`; this review did not establish a general external action adapter with independently sourced outcome attestation. AUPC key authority is described in design documentation; operational registry and production trust resolution remain unverified. The OTS/Bitcoin verifier defines a strict adapter contract and verification logic, but relies on injected verifier and Bitcoin Core reader implementations.

Government, defense, public agencies, critical infrastructure, national deployments, and quantum/PQC readiness remain architecture roadmap items—not verified product capabilities.

**Overall assessment:** useful technical foundation; partial implementation; no proven end-to-end moat or sector-ready sovereign platform yet.

## 2. Evidence labels

- **Implemented + targeted tests present:** source and relevant automated test files exist. This audit did not execute them.
- **Implemented, verification incomplete:** source exists, but live integration, external trust, deployment, or end-to-end evidence is missing.
- **Design only:** contracts or architecture documents exist without operational implementation evidence.
- **Not evidenced:** no adequate source/test/deployment evidence was located in reviewed paths.

A test file existing does not mean it passed in the current commit. A past CI pass does not prove current production behavior.

## 3. Capability traceability matrix

| ASTON 2030 capability | Inspected evidence | Classification | Remaining proof |
|---|---|---|---|
| Authenticated identity and tenant context | `src/routes/defense.ts`, `src/routes/v21.ts`, identity/auth source and tenant tests | Implemented + targeted tests present | Full issuer-to-organization federation and adapter-wide tenant penetration coverage |
| Control Gate | `src/core/control-gate.ts`; `tests/control-gate.test.mts` | Implemented + targeted tests present | General delegated permit for external side effects; current permit is inference/action-scope oriented |
| Permit expiry and one-use behavior | Control Gate source and expiry/replay/payload-binding tests | Implemented + targeted tests present | End-to-end tests at each protected external adapter |
| SafetyInterlock and human approval | `src/do/safety-interlock.ts`; `src/routes/defense.ts`; direct and Miniflare tests | Implemented, verification incomplete | Production bindings, role separation, and approval preventing real external side effects |
| Defense triage and mitigation proposal | `src/routes/defense.ts` | Implemented, verification incomplete | Detection-quality validation and real operational integrations |
| Tenant-isolated RAG | `src/routes/v21.ts`; authenticated namespace applied to D1/Vectorize | Implemented + targeted tests present | Adversarial cross-tenant coverage across all routes and live deployment validation |
| Governed plan approval | `src/agents/governed.ts`; governed approval tests | Implemented, verification incomplete | Behavioral proof that mismatch/expiry/replay prevents a real adapter call |
| External side-effect execution | Governed execution code emits `simulated: true`; no general protected external adapter established | Not evidenced for real execution | Adapter contract, fencing, idempotency, timeout-after-effect semantics, and independently sourced outcome |
| AUPC issuance | `src/routes/proof.ts`; proof issuance tests | Implemented, verification incomplete | Production bindings/signing config, trace correlation, and real executed-action evidence |
| Durable AUPC receipt storage | `src/do/aupc-receipt-store.ts`; Miniflare receipt test harness | Implemented + targeted tests present | Current CI and production DO persistence; receipt idempotency is not side-effect idempotency |
| AUPC verifier | `src/core/aupc-verifier.ts`; `tests/aupc-verifier.test.mts` | Implemented + targeted tests present | Independently operated package and production trust/timestamp resolver |
| Trust bundle verification | `src/core/aupc-trust-bundle.ts`; regulator SDK/tests | Implemented, verification incomplete | Independently provisioned trust roots, lifecycle authority and rollback-resistant registry |
| AUPC key authority | `docs/ASTON-AUPC-PHASE-3-KEY-AUTHORITY-DESIGN.md` | Design only for operational registry | Registry implementation, authenticated lifecycle writes, human approval and append-only events |
| Offline independent verification | `src/sdk/independent-regulator.ts` | Implemented, verification incomplete | Reproducible standalone packaging and independently provisioned trust/timestamp material |
| OTS / Bitcoin anchoring verification | `src/sdk/ots-verifier.ts`; `tests/ots-verifier.test.mts` | Implemented, verification incomplete | Pinned audited OTS engine, production Bitcoin Core reader, trusted checkpoint/policy and operational tests |
| Bitcoin analytics/compliance product | No complete analytics/compliance product established in reviewed paths | Not evidenced | Lawful sources, attribution safeguards, validated workflows and regulatory review |
| Global trust federation | Global Trust Fabric traceability docs/contracts | Design only / partial components | Participant registry, issuer/relying-party policy, bilateral trust, cross-org delegation and revocation |
| Sovereign multi-country deployment | Architecture documents | Design only | Per-jurisdiction legal/threat model, residency, key ownership and deployment evidence |
| Military-grade certification | Some security controls in code/docs; no certification evidence inspected | Not evidenced as certification | Independent assessment and applicable formal certification |
| PQC / quantum readiness | No implemented PQC migration path established in reviewed scope | Not evidenced | Crypto inventory, algorithm agility, standards-based tests and migration plan |
| Government/public-sector applications | Architecture proposal | Design only | Authorized datasets, procurement, privacy/legal basis and customer evidence |
| Critical infrastructure / OT | Architecture proposal | Design only | Read-only pilot, OT segmentation, hazard analysis and manual fallback |
| Civil protection / emergency response | Architecture proposal | Design only | Validated data, agency workflow, safety review and operational exercises |
| Command Center | Existing architecture describes restricted operator interface | Design / partial; live integration unverified | Live connections, enforced auth, freshness/source labels and operational validation |

## 4. Important code-level observations

### Positive foundations
- `src/core/control-gate.ts` binds inference permits to action, payload, model, and expiry; issued permits are tracked and validated before use.
- `src/routes/defense.ts` derives approver identity from authenticated context rather than caller-controlled actor input, and routes decisions to tenant-scoped SafetyInterlock.
- `src/routes/v21.ts` derives RAG namespace from authenticated identity and applies tenant constraints to vector queries.
- `src/routes/proof.ts` rejects public identity, does not trust caller-supplied tenant/actor/policy/outcome claims, validates the trusted proof record against authenticated tenant/actor, and requires adapter evidence for executed outcomes.
- `src/do/aupc-receipt-store.ts` uses tenant partitioning and tenant/operation uniqueness for receipt persistence.
- `src/core/aupc-verifier.ts` distinguishes VALID, INVALID, and INDETERMINATE; trusted timestamp evidence is mandatory for VALID. Its documentation explicitly says a valid signature does not prove an external action occurred.
- `src/sdk/ots-verifier.ts` checks proof digest, Bitcoin network, trusted checkpoint, chain state, confirmations, and anti-rollback inputs. Bitcoin header time is treated as approximate.

### Main gaps
1. **No demonstrated real side-effect boundary:** governed plan execution is still simulated. ASTON must prove the adapter checks the permit immediately before effect and that no bypass route exists.
2. **No independent outcome attestation:** external outcome evidence must be authenticated and bound to the actual external system; an ASTON-generated claim alone is insufficient.
3. **Key authority is not operationally proven:** design exists, but production enrollment, rotation, revocation, and historical trust are unverified.
4. **Trace correlation is incomplete:** the assurance pipeline documentation notes the current AUPC receipt does not bind operation `trace_id`; an additive schema revision is proposed.
5. **OTS engine is an injected dependency:** SDK requirements describe a pinned/audited OpenTimestamps verifier, but its implementation and Bitcoin Core reader must be supplied and operationally verified.
6. **Sector deployments are not evidenced:** no government, military, OT, country-specific, or PQC deployment evidence was inspected.
7. **No tests were run in this audit:** package scripts and test files were inspected; no local run or new CI run was triggered.

## 5. Priority engineering sequence

### P0 — Prove one complete governed action in a sandbox

Use one harmless, reversible action in a disposable sandbox. Demonstrate:
1. Authenticated workload and tenant identity.
2. Purpose-bound delegated authority.
3. Deterministic policy decision.
4. Human approval where required.
5. One-use, short-lived permit bound to canonical action digest.
6. Permit enforcement by the adapter immediately before side effect.
7. External operation ID and authenticated result.
8. Timeout-after-possible-effect => UNKNOWN until reconciled; no blind retry.
9. AUPC receipt binding actor, delegation, policy, approval, action digest, adapter result, evidence digest, and correlation ID.
10. Separate verifier validates signature, trust bundle, timestamp, tenant and outcome evidence.

Negative cases: wrong tenant/actor/purpose, modified payload, expired permit, revoked authority, approval digest mismatch, replay, concurrent execution, timeout before effect, timeout after possible effect, unavailable trust registry/timestamp, and missing outcome evidence.

**Exit gate:** test evidence proves denied/unknown cases cannot silently create unauthorized effects or fabricate success.

### P1 — Operational key authority
Implement only after design review: public-key-only registry, append-only lifecycle events, authenticated enrollment, privileged writes, human approval, historical verification semantics, fail-closed unavailable/ambiguous states, backup and anti-rollback tests.

### P2 — Standalone verifier and OTS integration
Package the verifier outside the Worker; provision trust roots out-of-band; pin and audit the OTS engine; verify against separately operated Bitcoin Core and checkpoints; test reorg, stale node, wrong network, insufficient confirmations, invalid proof, and rollback.

### P3 — Sector adapters
Start with low-risk read-only or sandbox workflows. Do not begin with defense operational control or OT write access. Each sector needs legal data access, threat model, privacy review, safety assessment, customer authorization, and acceptance criteria.

## 6. Claims supported today — and claims not supported

Subject to checking current CI before external publication, reviewed source supports careful statements that ASTON OS 15.5 contains tenant-aware identity/data paths, Control Gate and SafetyInterlock code paths, AUPC issuance/storage and verifier core, and an SDK architecture for offline evidence and Bitcoin/OpenTimestamps verification.

Do **not** claim complete Proof-Carrying Execution in production, universal AI control, government/defense/critical-infrastructure readiness, military certification, live global trust federation, production PQC readiness, quantum computing capability, government partnerships/access, full Bitcoin analytics/custody, or independently certified evidence chain.

## 7. Source review manifest

The following file snapshots were inspected from the repository default branch; blob SHAs identify the reviewed versions.

| Path | Blob SHA |
|---|---|
| `src/routes/defense.ts` | `67a126c3494ae8ebb213a78d5e9959d5a11bb79e` |
| `src/routes/v21.ts` | `248d3958f1e206ea658be6329b14b65fce8b99e5` |
| `src/do/safety-interlock.ts` | `2e37058d15f89b85bb6daf21f4c5ee739a8f1904` |
| `src/do/aupc-receipt-store.ts` | `73487932ee1f65c292a824555703de010f91ff3a` |
| `src/core/control-gate.ts` | `99dfe2e1b24527cc273ed3e922c2fa6130e3040a` |
| `src/routes/proof.ts` | `f6b62b21ad9977cc02d3cd5d608d0d24ad190c0f` |
| `src/core/aupc-verifier.ts` | `0c0a9b9a4661ae8cd54313899f3e89d2cb64f340` |
| `src/core/aupc-trust-bundle.ts` | `a237a7cadae79e3c8fd0f46487f628c1f5f660e8` |
| `src/sdk/ots-verifier.ts` | `76eaa92a9e02794ef62f815939c7d91079b9f1de` |
| `src/sdk/independent-regulator.ts` | `73c10ad1b683990ef569603f7e7f3bfe1712b5db` |
| `src/agents/governed.ts` | `a9e7cf5656dcd39c3abe3134efd81f2fe999e861` |
| `docs/ASTON-AUPC-PHASE-3-KEY-AUTHORITY-DESIGN.md` | `02de4ce534022f4ca294fc2eb368eeef4c35b5f7` |
| `docs/ASSURANCE-EVIDENCE-PIPELINE-AND-INDEPENDENT-VERIFIER.md` | `8a210b940aa65ce5043260b4a3f92d2f5ba112dc` |
| `docs/global-trust-infrastructure/ASTON-GLOBAL-TRUST-FABRIC-SOURCE-TEST-TRACEABILITY-v1.md` | `5f815bdc36898e812229be7d0e9240e00d2df0d7` |
| `tests/control-gate.test.mts` | `8d07f782cb04f2c076138da9a81b3a5c5dd9c5bb` |
| `tests/aupc-verifier.test.mts` | `0f4eebb53a26a10212a7bee7c49d995cc65fc800` |
| `tests/ots-verifier.test.mts` | `9ae465b78f51c87212e614356d69f3b2c70fff77` |
| `package.json` | `848862eac252712def1bf9a5461f69bbb36238e8` |

## 8. Decision and change boundary

**Recommendation:** P0 sandboxed Proof-Carrying Execution demonstrator is the next engineering milestone. Do not start country, defense, OT, or PQC product claims until the shared control/evidence chain is proven.

**Preserved constraints:** no migration to `aston-sovereign-core`; no rewrite or replacement of ASTON OS 15.5; no production changes; no secrets access; no merge/deploy without separate explicit approval; no Shopify publication.

This report is an engineering assessment based on inspected source and documentation, not a security certification, penetration-test report, legal opinion, or proof of production readiness.
