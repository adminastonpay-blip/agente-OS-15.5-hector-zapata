# ASTON Government Assurance Readiness v1

**Assessment date:** 2026-12-05  
**Repository:** adminastonpay-blip/agente-OS-15.5-hector-zapata  
**Target branch:** main  
**Status:** Initial planning and evidence baseline; not a certification, legal opinion, independent audit, or statement of government approval.

## 1. Executive objective

Prepare ASTON OS 15.5 for a credible, evidence-led assessment by public-sector buyers, government integrators, and operators of critical infrastructure.

The proposed product thesis is ASTON GLOBAL TRUST FABRIC (AGTF): an interoperable authority-and-consequence assurance layer for AI agents and automated systems. It should complement—not replace—government identity, endpoint, cloud, SOC, vulnerability-management, and security platforms.

The first objective is not to claim that ASTON is already government-ready. It is to produce a reproducible technical demonstration, a traceable control/evidence matrix, and a remediation plan that an independent assessor can inspect.

## 2. Non-negotiable scope and safety

- Continue on the existing private ASTON OS 15.5 repository and existing Worker.
- No migration to aston-sovereign-core, no replacement Worker, and no parallel production architecture.
- Preserve existing working behavior; implementation must be additive and reviewed.
- This work unit is documentation-only.
- No runtime code, dependency, lockfile, workflow, secret, binding, D1/DO resource, Cloudflare setting, production data, deployment, or Shopify theme is changed.
- Production actions remain separately gated by explicit approval, a reviewed change plan, and rollback evidence.
- Never place secret values, private signing keys, government-sensitive information, or customer data in source control or chat.
- All demonstrations begin with synthetic identities, synthetic data, and isolated local execution.
- Do not claim certification, authorization to operate (ATO), FedRAMP authorization, FIPS validation, government endorsement, or China regulatory approval without the relevant formal process and evidence.

## 3. Evidence language

Every capability must use one of these states:

1. **Designed** — documented architecture or control intent exists.
2. **Implemented** — source code exists in the reviewed repository.
3. **CI-tested** — automated tests passed on a named commit; scope and fixture limits are stated.
4. **Independently assessed** — a qualified external party reviewed the stated scope and issued evidence.
5. **Production-verified** — the exact deployed version, configuration, dependencies, and end-to-end behavior were verified in the target environment.

A state may not be promoted merely because a document, configuration entry, or local test exists. Production readiness requires production evidence.

## 4. Current ASTON baseline

This section uses the repository's Stage 1 readiness baseline (PR #117), company readiness plan (PR #118 draft), and AGTF strategy (PR #116 draft) as current evidence sources.

| Domain | Evidence currently recorded | Initial status | Main gap |
|---|---|---|---|
| Repository security | Private repository; TypeScript strict; SECURITY.md; CI security and supply-chain workflows | Implemented / CI-tested in covered workflows | Independent secure-SDLC assessment and complete artifact review |
| Control Gate | Source and security tests referenced in readiness plan | Implemented / CI-tested in covered paths | Threat-model coverage, bypass testing, independent review |
| SafetyInterlock | Durable Object source and Miniflare test coverage recorded | Implemented / CI-tested locally | Production parity, recovery and operator-separation evidence |
| AUPC issuance | Authenticated proof route and signing design | Implemented in source | Trusted proof-source and signing prerequisites in deployed environment |
| AUPC receipt persistence | SQLite Durable Object and CI/Miniflare test evidence recorded | Implemented / CI-tested locally | Live Worker binding and end-to-end production proof not verified |
| AUPC verifier | VALID / INVALID / INDETERMINATE verifier core | Implemented in source | Trusted key registry, revocation and trusted-time/transparency adapters |
| Key authority | Public-key-only registry and lifecycle design in merged PR #115 | Designed | Reviewed implementation and adversarial tests |
| Tenant isolation | Existing test coverage recorded across several components | CI-tested in covered paths | Independent penetration and cross-tenant authorization testing |
| Observability | Private D1-only engineering health route | Partial | Full service health, alerting, evidence retention and incident runbooks |
| Supply chain | CI workflows for secret scan, dependency audit, Scorecard and supply-chain assurance | CI-tested for reviewed commits | Reproducible build/provenance package and assessor validation |
| Multi-cloud | Strategy and capability hypotheses | Designed | Provider adapters, policy semantics and interoperability tests |
| Government control mapping | This document | Designed | Control-by-control evidence collection and gap closure |

### 4.1 Critical production qualification

The Stage 1 baseline records that the previously inspected live Worker version predated AUPC receipt persistence and did not expose AUPC_RECEIPTS or AUPC_PROOF_SOURCE in its observed binding list. That observation must be refreshed through an authorized, read-only verification process before any production claim is made.

The private engineering health route is a privileged D1-only probe, not a complete platform health check. A request that returns authentication_required has not demonstrated database failure or full platform health.

Cloudflare account limits and billing constraints were previously reported. Until the account owner confirms that remote access is appropriate, avoid repeated remote requests, deployments, or actions that could incur cost. Continue with repository, CI, and local Miniflare evidence.

## 5. United States assurance profile

The following frameworks are assessment references, not automatic product certifications.

| Reference | Relevance to ASTON | Planned evidence |
|---|---|---|
| NIST Cybersecurity Framework 2.0 | Governance, identify, protect, detect, respond, recover | Organizational profile, risk register, control owners, evidence links |
| NIST SP 800-53 Rev. 5 | Security and privacy control catalog for federal information systems | Tailored control crosswalk; applicability and inheritance documented |
| NIST SP 800-218 (SSDF) | Secure software development practices | Secure development policy, reviews, threat modeling, dependency controls, release evidence |
| NIST SP 800-161 Rev. 1 | Cybersecurity supply-chain risk management | Supplier inventory, SBOM, provenance, vulnerability response, supplier risk |
| NIST AI RMF 1.0 and Generative AI Profile | AI risk governance and lifecycle risk management | AI-system context, risk register, measurement, monitoring, human oversight |
| FIPS 140-3 | Cryptographic module validation where required | Identify cryptographic module boundary and validated module requirements; do not imply that using a library equals validation |
| FedRAMP | Cloud service authorization for in-scope federal use | Applicability decision based on deployment/service model; boundary, impact level, sponsor/agency path and assessment plan |
| CISA secure-by-design guidance and applicable directives | Secure defaults, vulnerability handling, federal operational expectations | Vulnerability disclosure/response process, patch SLAs, asset exposure and incident evidence |

### 5.1 Federal procurement boundary

A control mapping is not FedRAMP authorization, FISMA compliance determination, an agency ATO, or acceptance onto a government procurement vehicle. Requirements depend on the buyer, data classification, hosting model, system boundary, contract, and agency risk decision.

A realistic entry route may be a scoped assessment or pilot through an established government contractor or systems integrator. Do not assume direct procurement eligibility.

## 6. China assurance profile — separate workstream

China must be treated as a distinct jurisdictional and commercial profile, not as a copy of the US profile.

Initial legal/standards discovery topics for qualified local counsel and assessors:

- Cybersecurity Law and applicable critical information infrastructure obligations.
- Data Security Law, data classification and cross-border data transfer requirements.
- Personal Information Protection Law and applicable personal-information processing obligations.
- Multi-Level Protection Scheme (MLPS / 等级保护) applicability and required assessment route.
- Applicable national standards, including relevant GB/T information-security and AI standards.
- Rules governing generative AI services and algorithm-related services, where the product's deployment and function fall within scope.
- Procurement eligibility, localization, cryptography requirements, export controls, sanctions, and foreign-investment or data-residency constraints.

No legal applicability conclusion is made here. ASTON must not transmit US government data, Chinese government data, credentials, telemetry, or cryptographic material across jurisdictions without a reviewed legal basis and customer authorization. A China-market product profile may require locally hosted components, local support, and locally approved cryptographic arrangements; these must be assessed, not assumed.

## 7. Proposed ASTON control domains

The control matrix should be built around observable outcomes rather than marketing labels.

1. **Governance and accountability:** system owner, agent sponsor, operator roles, risk acceptance, separation of duties.
2. **Identity and authentication:** workload identity, organization identity, key ownership, credential lifecycle, MFA for privileged human operators.
3. **Authority and policy enforcement:** least privilege, bounded delegation, audience binding, policy versioning, recipient-side enforcement.
4. **Human authorization:** action-specific approval, separation of duties, approval expiry, emergency escalation.
5. **Execution integrity:** anti-replay, idempotency, request/action digest binding, explicit separation of requested/authorized/executed outcomes.
6. **Revocation and containment:** scoped revocation, emergency freeze, safe recovery, propagation freshness and failure semantics.
7. **Cryptography and key management:** key custody, rotation, revocation, compromise declaration, algorithm agility, protected signing material.
8. **Evidence and audit:** append-only records, trustworthy time, signed receipts, independent verification, retention and privacy minimization.
9. **Secure software supply chain:** SBOM, dependency provenance, build integrity, artifact signing, vulnerability response and patch management.
10. **Tenant and data isolation:** authorization boundaries, encryption, data minimization, retention, deletion, cross-tenant adversarial tests.
11. **Resilience and operations:** health, alerting, backup/restore, incident response, disaster recovery, capacity and rollback.
12. **Interoperability and sovereignty:** portable policy intent, provider-specific adapters, customer-controlled trust anchors, jurisdiction-aware data boundaries.

## 8. Flagship acceptance demonstration

Build a local-only **ASTON Cross-Organization Trust Challenge** using Miniflare and synthetic organizations.

### Scenario

- Organization A delegates narrowly scoped authority to Agent A.
- Agent A delegates a strictly smaller subset to Agent B in Organization B.
- Organization B independently evaluates its own receiving-side policy.
- An in-scope low-risk action is allowed.
- An out-of-scope action is denied.
- A high-impact action is held until a human approves the exact canonical action digest, policy version, scope and expiry.
- AUPC produces a receipt that binds actor, delegation chain, policy decision, approval and observed outcome.
- An offline verifier checks signature, trust anchor, time evidence and revocation status.
- A revoked credential is rejected for subsequent operations within the documented revocation freshness bound.
- Missing or ambiguous trust evidence returns INDETERMINATE and prevents high-consequence execution.
- Tenant A cannot read or mutate Tenant B's receipts or authority records.

### Required test cases

1. Valid bounded delegation succeeds.
2. Delegation cannot amplify the delegator's authority.
3. Wrong audience, tenant, actor, resource or action is denied.
4. Expired credential and replay are denied.
5. Human approval for a different digest is rejected.
6. Policy version mismatch is rejected or held according to explicit policy.
7. Revoked/compromised key is not treated as valid.
8. Missing trust registry/time evidence yields INDETERMINATE.
9. Receipt tampering yields INVALID.
10. Receipt storage outage fails closed for protected actions.
11. Durable receipt survives local DO restart.
12. Concurrent duplicate operation preserves idempotency.
13. Cross-tenant read/write attempts are denied.
14. Emergency freeze prevents new protected operations and recovery requires authorized procedure.
15. Offline verification works without calling the issuer's runtime service.

### Demonstration evidence package

- Commit SHA and test command/output.
- Architecture and trust-boundary diagram.
- Threat model and abuse cases.
- Test matrix with expected and actual results.
- Synthetic signed receipts and offline verifier output.
- SBOM and dependency audit artifact.
- Known limitations and non-goals.
- No production secrets, customer records or government data.

## 9. Work plan and exit gates

### Workstream 1 — Evidence baseline
- Map each control to repository path, test, workflow, artifact, owner and status.
- Separate source evidence, CI evidence, external assessment and production evidence.
- Record missing evidence without upgrading status.

**Exit:** reviewed control/evidence register with no unsupported compliance claims.

### Workstream 2 — Local assurance demonstration
- Reconcile existing AUPC, Control Gate and SafetyInterlock interfaces.
- Inspect current tests before adding anything.
- Add only the smallest additive tests or documentation needed.
- Run local typecheck, security tests, AUPC tests and Miniflare tests when a local checkout is available.

**Exit:** reproducible local challenge with explicit pass/fail/indeterminate semantics.

### Workstream 3 — Independent assessment readiness
- Threat model, secure SDLC, vulnerability disclosure, incident response, key management, tenant isolation and supply-chain evidence.
- Define an external assessor scope and remediation workflow.

**Exit:** assessment-ready evidence package; not certification.

### Workstream 4 — Buyer and integrator discovery
- Interview government contractors, public-sector security teams, regulated infrastructure operators and independent labs.
- Validate procurement path, data boundary, deployment model, control requirements and willingness to pay.
- Do not target classified or regulated data in the first demonstration.

**Exit:** one qualified design partner and a bounded pilot statement of work.

### Workstream 5 — Jurisdiction-specific qualification
- US: determine buyer/hosting boundary, NIST control tailoring, FedRAMP applicability and procurement route.
- China: obtain local counsel and assessor review of data, cryptography, localization, MLPS and procurement obligations.
- Keep evidence, data and legal decisions jurisdiction-specific.

**Exit:** written applicability decisions and a lawful pilot route for the chosen jurisdiction.

## 10. Immediate next actions

1. Preserve the current main state and existing draft PRs; do not merge unrelated drafts as a shortcut.
2. Review the existing AGTF strategy and company-readiness documents for consistency with this government assurance profile.
3. Build a control/evidence register as a separate, reviewable documentation artifact.
4. Inspect the actual AUPC and safety test scripts before designing any new test harness.
5. Do not touch production Cloudflare bindings, secrets, D1/DO resources or Worker deployment.
6. Request separate approval before any production verification that requires privileged credentials or changes.

## 11. Decision

ASTON has credible engineering foundations and a focused product hypothesis worth testing. It is **not yet demonstrated to be government-certified, government-authorized, or production-ready for critical infrastructure**.

The next proof point is a reproducible, independently inspectable cross-organization assurance demonstration, backed by a control/evidence register and a transparent gap-remediation plan. Government sales should follow validated security evidence, jurisdictional review, and an authorized pilot—not precede them.

## References

- NIST Cybersecurity Framework 2.0: https://www.nist.gov/cyberframework
- NIST SP 800-53: https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final
- NIST SP 800-218 SSDF: https://csrc.nist.gov/pubs/sp/800/218/final
- NIST SP 800-161 Rev. 1: https://csrc.nist.gov/pubs/sp/800/161/r1/upd1/final
- NIST AI RMF: https://www.nist.gov/itl/ai-risk-management-framework
- NIST Generative AI Profile: https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence
- FIPS 140-3: https://csrc.nist.gov/pubs/fips/140-3/final
- FedRAMP: https://www.fedramp.gov/
- CISA Secure by Design: https://www.cisa.gov/securebydesign
- China Cybersecurity Law: official National People's Congress portal, https://www.npc.gov.cn/
- China Data Security Law and PIPL: official National People's Congress / government legal portals; applicability requires local counsel.
- MLPS / GB/T standards: applicable national standards and competent-authority guidance must be confirmed for the target service and deployment.

---
*Planning and evidence baseline only. Not legal advice, certification, ATO, FIPS validation, independent audit, or government endorsement.*
