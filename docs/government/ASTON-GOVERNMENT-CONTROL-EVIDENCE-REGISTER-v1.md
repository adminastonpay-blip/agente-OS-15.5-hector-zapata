# ASTON Government Control & Evidence Register v1

**Baseline date:** 2026-12-05  
**Repository:** adminastonpay-blip/agente-OS-15.5-hector-zapata  
**Baseline:** main, after Government Assurance Readiness PR #119 merge  
**Purpose:** Trace government-assurance control objectives to concrete repository artifacts and identify evidence gaps.  
**Classification:** Internal engineering planning document; no certification or compliance claim.

## 1. Evidence rules

This register distinguishes:

- **Source located:** the referenced file exists on the inspected main branch.
- **Test located:** the named test exists and its assertions were inspected.
- **CI result verified:** a named workflow run for the relevant commit has a successful result. This status is not assigned in this register because no current workflow run was inspected as part of this inventory.
- **Production verified:** exact deployed code, configuration and end-to-end behavior were confirmed. This status is not assigned.
- **Independent assessment:** external assessor evidence exists. This status is not assigned.

A source file or test fixture is not proof that a control is effective in production. Test results must be linked to a commit and workflow run before being reported as passed.

## 2. Repository evidence inventory

| Control objective | Source artifact inspected | Test artifact inspected | Evidence status in this inventory | Gap / next evidence |
|---|---|---|---|---|
| AI inference authorization and least privilege | src/core/control-gate.ts | tests/control-gate.test.mts | Source located; test located | Verify current CI run; add adversarial coverage for malformed identity claims and policy-service timeouts if absent |
| One-use inference permits and payload binding | src/core/control-gate.ts; src/core/model-runner.ts | tests/control-gate.test.mts | Source located; test located | Confirm complete runner coverage and CI result for current main |
| Independent AUPC signature verification | src/core/aupc-verifier.ts | tests/aupc-verifier.test.mts | Source located; test located | Production trust resolver, trusted timestamp/transparency adapter, and key registry remain unverified |
| AUPC proof issuance and trusted-source binding | src/routes/proof.ts | tests/proof-issue.test.mts | Source located; test located | Verify production source binding, signing-key configuration and receipt-store binding through approved read-only evidence |
| Durable AUPC receipt persistence | src/do/aupc-receipt-store.ts | tests/proof-issue.test.mts (route-level fake namespace); dedicated DO/Miniflare test must be located and tied to CI | Source located; partial test evidence located | Confirm exact Durable Object persistence/restart test path, concurrency test and current CI run |
| Human approval for high-impact actions | src/do/safety-interlock.ts | tests/safety-interlock-direct.test.mts | Source located; test located | Test uses a fake SQL storage harness; add/verify real Miniflare SQLite restart and authorization-boundary tests |
| Safety audit-chain integrity | src/do/safety-interlock.ts | tests/safety-interlock-direct.test.mts | Source located; test located | Independent verification, tamper tests and production evidence |
| Mission safety constraints | src/do/mission-brain.ts | tests/mission-brain-safety.test.mts | Source and static guard test located | Static source assertions do not replace runtime adversarial tests |
| Tenant authorization boundary | src/auth.ts and route-specific authorization paths | tests/auth-tenant.test.mts; additional tenant-isolation tests exist in package scripts | Source/test candidates located | Build a control-by-control cross-tenant test map and run the relevant suites on a named commit |
| Private engineering health | src/routes/engineering-health.ts | tests/engineering-health.test.mts | Source and test located; test assertions inspected | Health route is D1-only, not whole-platform readiness; link the test result to a completed CI run |
| Software supply chain | package.json and repository CI/security workflows | workflow files and artifacts require separate inspection | Partial inventory | Capture current workflow names, commit SHAs, run IDs, SBOM/provenance artifacts and dependency audit output |
| Cryptographic key lifecycle | docs/ASTON-AUPC-PHASE-3-KEY-AUTHORITY-DESIGN.md (PR #115) | Adversarial implementation tests not yet evidenced | Design located in prior merged work | Implement only after design review; test rotation, retirement, revocation, compromise timing, immutable events and no private-key persistence |
| Multi-cloud policy interoperability | docs/strategy/ASTON-GLOBAL-BLUE-OCEAN-STRATEGY-v1.md (PR #116) | No provider interoperability tests evidenced in this inventory | Design only | Define provider-neutral policy contract and synthetic adapter conformance tests before provider integration |

## 3. Specific observations from inspected code and tests

### 3.1 ControlGate

The inspected ControlGate implementation:
- Rejects missing, public, or incomplete identity context in the covered inference paths.
- Requires AI and SafetyInterlock bindings.
- Calls SafetyInterlock before model execution.
- Applies rate limiting.
- Issues a short-lived, in-memory, one-use permit bound to action, payload and model.
- Uses the replay guard to consume recovery mission tokens before recovery diagnosis.

The inspected ControlGate tests cover public/incomplete identity denial, missing SafetyInterlock fail-closed behavior, policy denial, rate limiting, payload alteration, permit replay, permit scope and expiry. These are test assertions, not proof of external identity-provider configuration or production behavior.

### 3.2 AUPC verifier

The inspected verifier is a read-only orchestration core over injected resolvers. It requires:
- A receipt matching the requested ID and tenant.
- A public key record.
- An independently validated timestamp whose digest covers the complete canonical envelope.
- Key validity at the timestamp.
- A valid Ed25519 signature.

It distinguishes VALID, INVALID and INDETERMINATE. It does not itself provide a production trust registry, trusted timestamp service, or network/storage adapter. A valid signature alone does not prove that an external action actually occurred.

### 3.3 Proof issuance and receipt storage

The inspected proof route consumes a trusted source record and signs an AUPC envelope. The route test uses synthetic Ed25519 keys, a fake trusted source and an in-memory receipt namespace. The Cloudflare CI workflow separately defines a Miniflare AUPC receipt SQLite Durable Object job intended to verify idempotency, tenant isolation and restart persistence. The job's existence does not prove it passed for the current main commit, and neither local CI nor route fixtures prove production deployment.

The inspected AupcReceiptStore uses tenant and operation uniqueness, validates receipt claims, and installs SQLite triggers against update/delete. Its implementation source exists; this register does not claim that the live Worker has the required binding.

### 3.4 SafetyInterlock

The inspected direct test exercises the actual SafetyInterlock class but supplies a fake SQL storage harness. It checks approval pending/decision/replay behavior and audit-chain verification. The workflow also defines a Miniflare direct SAFETY SQLite Durable Object job for rate-window persistence. These are separate evidence layers: the direct test does not establish SQLite restart semantics, and the workflow definition is not proof of a successful run.

### 3.5 Engineering health

The inspected engineering health route is a privileged, read-only D1 probe. It is not a complete health check for AUPC, Durable Objects, queues, model access, external providers, or all tenant paths. Authentication-required responses must not be interpreted as database failure.

## 4. Priority gaps

| Priority | Gap | Required proof | Safe next action |
|---|---|---|---|
| P0 | Current CI evidence not linked to this baseline | Workflow run IDs, tested commit SHA, job conclusions | Inspect GitHub Actions read-only; do not rerun workflows without reason |
| P0 | Production AUPC prerequisites not confirmed | Worker version and presence/absence of required bindings, without revealing secret values | Only approved read-only configuration inspection; no changes |
| P1 | AUPC Durable Object durability proof | Miniflare SQLite restart, idempotency, concurrency and tenant isolation tests | Locate existing test suite first; add only missing local tests |
| P1 | Key authority implementation | Registry code and lifecycle adversarial tests | Review merged design and existing interfaces before implementation |
| P1 | Human approval security | Approver identity authentication, approval-to-digest binding, expiry, replay and separation of duties | Inspect existing decision route and tests; do not assume test operator string is authenticated |
| P1 | Tenant isolation evidence | Explicit cross-tenant read/write tests for receipt, approval and key-registry boundaries | Build per-boundary test matrix |
| P2 | Supply-chain evidence package | SBOM, build provenance, artifact signatures, vulnerability report, retention policy | Inventory existing workflows and artifacts |
| P2 | Operational resilience | Backup/restore, incident runbooks, alerting, revocation propagation and recovery evidence | Documentation and local failure-injection plan |
| P2 | Multi-cloud neutrality | Provider adapter contract and conformance tests | Start with provider-neutral policy semantics and synthetic adapters |

## 5. Government assurance mapping — initial crosswalk

This is a scoping aid, not a formal NIST assessment or control implementation statement.

| ASTON control domain | NIST CSF 2.0 outcomes to map | NIST SP 800-53 control families to assess | Evidence candidates |
|---|---|---|---|
| Governance and risk | Govern | PM, PL, RA, CA | ownership, risk register, system boundary, assessment plan |
| Identity and access | Protect | AC, IA, PS | identity provenance, privileged access, MFA and lifecycle evidence |
| Policy and authorization | Protect | AC, CM, SC | policy versions, authorization decisions, negative tests |
| Human approval | Govern / Protect | AC, AU, PS | approver authentication, approval binding, separation of duties |
| Audit and evidence | Detect | AU, SI, SC | immutable events, timestamps, receipts, verification reports |
| Cryptography and keys | Protect | SC, IA, CM | key custody, rotation, revocation, module boundary and FIPS applicability |
| Vulnerability and supply chain | Identify / Protect | RA, SA, SR, SI | SBOM, provenance, scanning, patch SLAs, supplier assessment |
| Incident response and resilience | Detect / Respond / Recover | IR, CP, SI, AU | playbooks, alerting, restore tests, incident timelines |
| Tenant and data isolation | Protect | AC, SC, MP, SI | data-flow maps, authorization tests, retention and deletion evidence |
| AI system risk | Govern / Identify / Protect | RA, SA, AC, AU | AI system inventory, model/tool boundary, human oversight, misuse testing |

Formal tailoring must be performed against the actual system boundary, data type, deployment model, customer inheritance and contract.

## 6. Evidence collection format

For every control, future entries must record:

- Control ID and objective.
- Applicable framework and version.
- Repository path and immutable commit SHA.
- Test path, exact command and result.
- CI workflow name, run ID, tested commit SHA and job conclusion.
- Runtime environment and configuration fingerprint (never secret values).
- Production verification date and authorized verifier, if applicable.
- Independent assessor, scope, finding ID and closure evidence, if applicable.
- Known limitations, exceptions, owner and remediation target date.

No green status without a reproducible artifact. No production status from a local test. No certification status without the formal authorization or validation.

## 7. Next execution sequence

1. Inspect current GitHub Actions workflows and latest relevant runs for the current main SHA.
2. Locate the AUPC Durable Object Miniflare tests and confirm exact coverage.
3. Inspect approval authentication and digest-binding paths; the current direct test's operator fixture alone is insufficient evidence of authenticated approver identity.
4. Create a small local-only gap test plan, then implement only confirmed missing tests in a separate reviewed PR.
5. Keep all Cloudflare production bindings, secrets, D1/DO resources and deployments unchanged.

## 8. Scope and safety

This register is documentation-only. It does not change runtime code, dependencies, workflows, secrets, bindings, Cloudflare resources, production data, deployments or Shopify themes. No migration or Worker replacement is proposed.

*Internal engineering evidence inventory. Not a legal opinion, independent audit, NIST attestation, FedRAMP authorization, FIPS validation, ATO, or government endorsement.*
