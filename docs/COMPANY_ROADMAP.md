# ASTON — Company Roadmap

**Status:** Working plan; not a legal, financial or commercial commitment  
**Owner:** Founder / accountable business owner  
**Last reviewed:** 2026-12-07

## Purpose

Turn ASTON OS 15.5 from a software and evidence project into a responsibly operated company with clear legal ownership, reliable service operations, a controlled sales process and a measurable customer pilot.

This roadmap separates work that can be prepared now from decisions that require professional advice, customer agreement or explicit founder approval.

## Operating assumptions and guardrails

- Continue ASTON OS 15.5 in its existing private repository. No repository migration is implied.
- Preserve working functionality; changes should be incremental, reviewed and reversible.
- The internal ASTON Command Center remains restricted to authorized operators. Customers receive agreed reports and evidence packages, not internal console access by default.
- Do not publish the Shopify theme, deploy production infrastructure, enter paid contracts or make irreversible changes without explicit approval.
- No revenue, valuation, certification, SLO achievement or customer commitment is assumed by this roadmap.
- Legal structure, trademark availability, privacy obligations, export/sanctions considerations and contract enforceability must be reviewed by qualified Argentine counsel and relevant specialists.

## Phase 1 — Legal, ownership and IP foundations

**Target window:** Month 1 after founder approval  
**Outcome:** Clear ownership, entity plan and minimum contract framework.

### Workstreams

1. **Entity selection**
   - Compare SAS, SRL and other suitable structures with an Argentine corporate lawyer and accountant.
   - Review ownership, tax, invoicing, governance, liability, banking and cross-border customer implications.
   - Select and incorporate only after professional review and founder approval.

2. **IP and repository ownership**
   - Inventory source code, documentation, domains, brand assets, third-party dependencies and contributor rights.
   - Confirm the entity or founder has documented rights to all material contributed to ASTON.
   - Review third-party licenses and notices; do not imply ASTON owns upstream components.
   - Keep private repositories and credentials under controlled access.

3. **Brand protection**
   - Conduct availability and conflict searches for ASTON OS and proposed product/service marks.
   - Ask trademark counsel to determine suitable classes, filing strategy and registrability in Argentina and target markets.
   - Do not use “registered trademark” or imply exclusivity before registration is confirmed.

4. **Contract foundation**
   - Prepare NDA, pilot agreement / statement of work, software license or SaaS terms, data-processing terms, acceptable-use policy, support policy and security schedule.
   - Define customer data roles, permitted use, retention/deletion, incident notice, liability, warranty disclaimers, IP, confidentiality and termination.
   - Obtain legal review before sending for signature.

### Exit criteria

- [ ] Entity structure decision documented with professional advice.
- [ ] Ownership and contributor/IP inventory completed.
- [ ] Trademark clearance opinion and filing decision recorded.
- [ ] NDA and pilot contract drafts reviewed by counsel.
- [ ] Third-party license inventory reviewed.

## Phase 2 — Operations, reliability and customer readiness

**Target window:** Month 2  
**Outcome:** A pilot can be operated with explicit limits, incident handling and evidence-backed service reporting.

### Workstreams

1. **Operations manual**
   - Maintain `docs/OPERATIONS_MANUAL.md` as the living source of operating procedures.
   - Rehearse Cloudflare outage, SafetyInterlock failure, 503, signing-key incident and evidence-pipeline failure runbooks.
   - Record which controls are implemented, configured, tested and merely planned.

2. **SLO baseline**
   - Instrument availability, latency, error rates, evidence issuance/verification outcomes and dependency health.
   - Use 99.5% monthly availability as a proposed pilot objective only after measurement validates the scope and method.
   - Define error-budget thresholds and release-freeze rules.
   - Agree RTO, RPO, support hours and response targets only after rehearsals and customer negotiation.

3. **Release and security controls**
   - Confirm GitHub Actions is enabled for the private repository and required workflows execute.
   - **Current CI status (2026-12-07):** the founder/operator reports that the eight previously observed workflow failures are caused by a GitHub Actions billing restriction; logs were unavailable and the connector returned `BlobNotFound`. This is a reported platform/account blockage, not a verified code defect and not evidence that the code passes. The diagnosis remains pending confirmation by the GitHub account owner.
   - Preferred remediation: resolve billing/account access, then rerun the required workflows on the exact candidate commit and review real job logs. Keep the repository private by default. Temporarily making it public is an exceptional alternative requiring a separate secret/history/workflow exposure review, explicit founder approval and a time-bounded return-to-private plan.
   - Resolve any actual CI failures from job logs; do not classify the engineering work as closed while required checks are blocked, unverified or failing.
   - Establish staging isolation, deployment approvals, rollback rehearsals and secret/key rotation procedures.
   - Verify SLSA/provenance claims against the exact workflow and independently verified artifacts. Do not claim L3 unless the applicable requirements are actually met.

4. **Support**
   - Create and test a monitored support address or customer ticket channel.
   - Define escalation owner, support hours, severity levels and customer update cadence.
   - Establish a secure evidence-sharing process.

5. **Pilot readiness**
   - Create a tenant onboarding/offboarding checklist.
   - Define data boundaries, access approvals, test data, acceptance tests and exit/deletion procedure.
   - Produce a customer-facing architecture and limitations brief.

### Exit criteria

- [ ] CI checks pass on the candidate release commit.
- [ ] Staging deployment and rollback successfully rehearsed.
- [ ] Safety and tenant-isolation tests pass.
- [ ] AUPC issuance and offline/independent verification tested end-to-end.
- [ ] Runbooks rehearsed and updated with observed results.
- [ ] SLO measurement method and pilot service boundaries documented.
- [ ] Support channel and secure evidence delivery tested.

## Phase 3 — Commercial validation and pilot agreement

**Target window:** Months 2–3, after Phase 2 readiness  
**Outcome:** A qualified design partner agrees to a bounded, measurable pilot.

### Workstreams

1. **Data room**
   - Prepare an access-controlled data room containing product overview, architecture, threat model, security controls, test summaries, software bill of materials, license inventory, evidence examples, roadmap, pilot scope and company/legal status.
   - Remove secrets, personal data, internal-only operational details and unverified claims.
   - Label every artifact with version, date, owner and status (draft, tested, deployed or independently verified).

2. **Prospect qualification**
   - Identify the buyer, technical evaluator, security/compliance stakeholders, budget owner and procurement process.
   - For any named prospect (including Gustavo, if still relevant), confirm interest and permission before sharing confidential material.
   - Validate the problem, current alternatives, urgency, integration requirements and buying criteria.

3. **Discovery and demonstration**
   - Run a 30-minute discovery/demo meeting: business problem, threat/control model, live or recorded bounded demonstration, independent evidence verification, limitations, pilot scope and next decision.
   - Demonstrate only tested capabilities. Keep simulations clearly labeled as simulations.
   - Capture questions, objections, required integrations and success criteria.

4. **Pilot proposal and LOI**
   - Define a proposed 8–10 week pilot only if both parties agree that the scope and duration are realistic.
   - Specify tenant, use cases, integrations, data classes, responsibilities, support, security requirements, SLO target, fees (if any), deliverables, acceptance tests and exit conditions.
   - Use a non-binding LOI only where counsel confirms its intended effect; place binding commercial, confidentiality and data terms in the appropriate agreement.
   - Do not start processing customer data before the required agreement, approvals and security readiness are complete.

### Exit criteria

- [ ] Qualified buyer and technical sponsor identified.
- [ ] Data room reviewed and approved for external sharing.
- [ ] Discovery completed and requirements documented.
- [ ] Pilot scope, success measures, responsibilities and price model agreed in writing.
- [ ] Legal and security review complete.
- [ ] Pilot agreement signed before onboarding or customer-data processing.

## Phase 4 — Controlled pilot delivery and conversion

**Target window:** Months 3–5, subject to signed agreement and readiness  
**Outcome:** A customer validates a defined use case and makes an informed renewal/expansion decision.

### Pilot sequence

1. **Kickoff and baseline**
   - Confirm objectives, stakeholders, escalation path, tenant boundary, data handling, schedule and acceptance criteria.
   - Record baseline workflow and current operational risks.

2. **Provisioning**
   - Create the tenant and least-privilege identities using the approved process.
   - Validate isolation, access logging, secrets handling and revocation.
   - Use staging or an explicitly approved pilot environment; no unapproved production integration.

3. **Demonstration and training**
   - Demonstrate Control Gate decisions, SafetyInterlock behavior, AUPC receipt issuance, trust-bundle handling and offline verification where those features have passed acceptance tests.
   - Train customer personnel to verify signatures and evidence independently using the supplied trust anchors.
   - Explain that a valid signature proves integrity and key possession, not by itself the truth of an external event.

4. **Operate and measure**
   - Review service health, SLOs, incidents, blocked actions, evidence completeness, verification results and user feedback weekly.
   - Track defects and change requests; use the Fail Small release process.
   - Do not expand scope without written approval.

5. **Acceptance and closeout**
   - Deliver the agreed evidence package, operating report, limitations, unresolved risks and recommendations.
   - Confirm data export, retention/deletion and access revocation obligations.
   - Compare results against the signed success criteria.

6. **Annual conversion**
   - If the customer accepts the pilot, negotiate an annual agreement covering scope, pricing, support, security, service levels, renewal and termination.
   - Do not treat a successful demo, verbal interest or LOI as a paid annual customer.

### Exit criteria

- [ ] Pilot acceptance tests completed and results shared.
- [ ] Customer has independently verified the agreed evidence package.
- [ ] Incidents, limitations and residual risks disclosed.
- [ ] Data and access closeout completed or transition documented.
- [ ] Written renewal, expansion or no-go decision recorded.

## Management cadence

| Cadence | Review | Output |
|---|---|---|
| Weekly | Engineering health, CI, risks, incidents, customer pipeline | Short operating update and prioritized actions |
| Monthly | SLO/error budget, cash/runway, legal/IP, sales funnel | Founder review and decisions |
| Per release | Tests, security, staging, rollback, approval | Release record |
| Per incident | Timeline, impact, root/contributing causes, actions | Blameless postmortem |
| Per pilot milestone | Scope, acceptance, risks, customer feedback | Customer-facing status report |

## Immediate next 30 days

1. Confirm GitHub Actions availability and diagnose current failed workflows from actual job logs.
2. Rehearse the five critical runbooks and mark each verified/unverified.
3. Establish staging isolation and a repeatable release/rollback record.
4. Baseline availability and evidence verification; decide whether the proposed 99.5% pilot objective is realistic.
5. Build a sanitized, versioned data-room index.
6. Schedule legal/accounting consultation on entity, IP and contracts.
7. Qualify the first design partner and document the pilot problem before promising scope or dates.

## Decision register

Record decisions here with date, decision owner, rationale, evidence and review date. No item in this roadmap is approved merely because it appears in this document.

| Decision | Status | Required approver |
|---|---|---|
| Choose legal entity and incorporate | Pending professional advice | Founder |
| File ASTON marks | Pending clearance search and counsel | Founder |
| Approve pilot SLO and support commitments | Pending baseline and contract review | Founder / customer |
| Share data room externally | Pending security and claim review | Founder |
| Deploy to production or publish Shopify theme | Requires separate explicit approval | Founder |
| Sign pilot or annual contract | Requires legal and commercial approval | Founder |
