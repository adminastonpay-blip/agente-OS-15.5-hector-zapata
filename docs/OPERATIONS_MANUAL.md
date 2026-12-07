# ASTON OS — Operations Manual

**Status:** Draft for internal review  
**Owner:** Founder / accountable service owner  
**Applies to:** ASTON OS 15.5, ASTON Command Center, supporting Cloudflare resources and customer pilots  
**Last reviewed:** 2026-12-07

> This manual defines operating intent and safe procedures. It is not evidence that a control, alert, backup, rollback, SLO, or deployment path is already configured or tested. Mark each procedure **verified** only after a rehearsal and retain the evidence.

## 1. Mission and operating principles

ASTON exists to provide governed execution, traceability and independently verifiable evidence for AI-assisted and autonomous operations.

The operating objective is to preserve customer trust and evidence integrity while limiting the impact of failures.

Principles:

1. **Safety before availability:** sensitive actions fail closed when identity, authorization, policy, approval, or required evidence cannot be established.
2. **Least privilege and tenant isolation:** never bypass tenant boundaries to restore service.
3. **You build it, you run it:** the change author owns operational readiness, monitoring, rollback instructions and follow-up.
4. **Fail small:** changes are tested locally, in CI, then in isolated staging and limited cohorts before any production exposure.
5. **Blameless learning:** investigate system conditions and control gaps, not personal blame.
6. **Evidence over assertion:** record what was observed, timestamps, versions, approvals and verification results. Never label an untested control as operational.
7. **Human approval:** production, key-management, customer-impacting and irreversible actions require explicit authorization.

## 2. Roles and decision rights

For the current founder-led operating model, one person may hold several roles, but the responsibilities remain distinct:

- **Service Owner:** accountable for service health, SLOs, customer commitments and risk acceptance.
- **Incident Commander (IC):** coordinates an incident, sets severity, assigns tasks, maintains the timeline and decides when to escalate. The IC avoids making unrelated code changes during response.
- **Technical Lead / Operator:** investigates, mitigates and validates the technical recovery.
- **Customer Communications Owner:** sends factual, approved customer updates and tracks commitments.

For a one-person incident, the founder may act as IC and operator. Record the role switch and decisions. For a material SEV1, security incident or suspected evidence compromise, request a second-person review from a qualified independent engineer or security advisor as soon as practical.

No single role may silently waive tenant isolation, signature verification, approval requirements or evidence-retention controls.

## 3. Service levels and error budget

### 3.1 Pilot availability objective (proposed)

Initial pilot objective: **99.5% monthly availability**, subject to baseline measurement, architecture validation and explicit inclusion in the pilot agreement. This is an engineering target, not a customer SLA until contractually approved.

Availability formula:

`Availability = (Eligible requests - failed eligible requests) / Eligible requests × 100`

Define the measurement window, endpoint set, synthetic checks, maintenance treatment and exclusions in the pilot service description before reporting a contractual figure. Report raw counts as well as percentages.

A 99.5% objective over a 30-day month corresponds to approximately **3 hours 36 minutes** of error budget. This is a planning calculation, not a promise that the system currently meets the objective.

### 3.2 Error-budget policy

- At 50% budget consumed: review incidents, error rates and recent changes; increase monitoring.
- At 75%: pause nonessential releases and prioritize reliability work.
- At 100%: freeze feature releases. Permit only reviewed reliability, security or incident fixes until the budget is restored and the Service Owner records the decision.
- Any safety, tenant-isolation, signing-key or evidence-integrity incident triggers a release freeze regardless of remaining budget.

### 3.3 Other SLOs

Do not invent targets for latency, evidence durability, recovery time (RTO), recovery point (RPO), support response or verification time. Establish baselines in staging and the pilot, then approve targets with the customer. Publish measurement method and known limitations alongside each target.

## 4. Incident severity and response

| Severity | Definition | Initial action |
|---|---|---|
| SEV1 | Broad outage; confirmed cross-tenant exposure; unauthorized sensitive action; signing-key compromise; evidence integrity at risk | Declare incident, freeze releases and sensitive actions, preserve evidence, notify affected stakeholders through the agreed channel |
| SEV2 | Major customer workflow unavailable or materially degraded; critical control unavailable with safe fallback | Assign IC, mitigate or isolate affected capability, provide customer update |
| SEV3 | Limited feature degradation with safe workaround; isolated noncritical errors | Record ticket, assess scope and schedule fix |
| SEV4 | Cosmetic issue, documentation gap or low-risk defect without material customer impact | Backlog and resolve through normal review |

Severity is based on impact and risk, not on how difficult the bug is to fix. Raise severity when new evidence shows broader impact.

### Incident command checklist

1. Declare incident and assign severity, IC and technical operator.
2. Open a timestamped incident record. Record detection source, affected service, tenant scope and known facts.
3. Stop unrelated deployments and risky changes.
4. Preserve relevant logs, request IDs, audit events, deployment identifiers and evidence digests. Do not copy secrets or unnecessary personal data into the incident record.
5. Contain first; restore service only when the safety boundary is understood.
6. Communicate confirmed facts, impact, mitigation and next update time. Do not speculate.
7. Validate recovery with health checks and customer-relevant synthetic tests.
8. Close only after the Service Owner accepts residual risk and follow-up actions have owners and due dates.
9. Complete a blameless postmortem for SEV1/SEV2 and recurring SEV3 incidents.

## 5. Emergency runbooks

### 5.1 Cloudflare service or edge outage

1. Check Cloudflare's official status and ASTON's independent synthetic checks.
2. Determine whether the failure is global, account-specific, zone-specific, Worker-specific or isolated to a dependency.
3. Do not repeatedly redeploy or rotate secrets during a provider incident without evidence that the action is relevant.
4. If safe, activate a previously tested customer communication and degraded-mode procedure. Do not route around Access, authentication or tenant controls.
5. Preserve timestamps, affected routes, request IDs and provider incident references.
6. When service recovers, verify authentication, tenant isolation, health endpoints and evidence issuance/verification before resuming releases.
7. Record the provider event and any ASTON-specific contributing factors.

**Never:** disable authentication, expose the internal Command Center, or accept unverified operations as a workaround.

### 5.2 SafetyInterlock unavailable, inconsistent or suspected bypass

1. Treat the control as unavailable and fail closed for protected actions.
2. Stop or isolate the affected action path. Do not replace the interlock with a permissive fallback.
3. Preserve policy version, request/operation ID, decision metadata and relevant audit evidence.
4. Verify whether any protected action executed while the control was unavailable or inconsistent.
5. Resume only after a reviewed fix, regression tests, tenant-isolation checks and an explicit release decision.
6. If unauthorized execution is suspected, classify at least SEV1 pending scope assessment.

### 5.3 Customer reports HTTP 503

1. Capture UTC time, endpoint, request/correlation ID, tenant reference and response code. Do not ask for credentials or secret-bearing headers.
2. Check health dependencies and recent deployments.
3. Identify whether the response is an intentional fail-closed response (for example, missing proof source, trust registry or timestamp verifier) or an unexpected outage.
4. Do not convert an indeterminate verification result into VALID, or retry a sensitive action blindly.
5. If retry is safe, use the documented idempotency key and confirm the previous operation's state first.
6. Communicate scope, workaround and next update. Record the root cause after evidence is available.

### 5.4 Signing-key compromise or suspected exposure

1. Declare SEV1 and freeze receipt issuance using the affected key.
2. Preserve key ID, validity window, relevant deployment references and audit records; never paste private key material into tickets or chat.
3. Follow the approved key-registry revocation and rotation procedure. If that procedure has not been rehearsed, do not improvise a trust-state change.
4. Determine which receipts and time ranges may be affected. Preserve historical public keys and revocation metadata for offline verification.
5. Notify affected customers according to contractual and legal requirements.
6. Resume issuance only after independent review, verification tests and explicit approval.

### 5.5 Audit archive or evidence pipeline failure

1. Determine whether evidence is delayed, unavailable, incomplete or potentially altered.
2. If policy requires durable evidence, block the protected operation rather than silently dropping evidence.
3. Preserve local diagnostic metadata and queue state without weakening tenant isolation.
4. Reconcile source records, receipt digests and archive objects after recovery.
5. Never recreate historical evidence as though it had been captured at the original time. Mark backfilled records clearly.

## 6. Fail Small — change and release policy

No direct, unreviewed production changes.

1. **Local:** implement the smallest coherent change; add or update tests; run relevant tests and type checks.
2. **Pull request:** document scope, risk, rollback, data/schema impact, security impact and evidence. Require CI to pass.
3. **Staging:** deploy to an isolated staging environment with non-production data and separately scoped credentials/resources.
4. **Rehearsal:** test health, tenant isolation, authentication, authorization, safety controls, evidence generation and verification, plus rollback.
5. **Canary:** if the product architecture supports safe cohorting, expose to an internal cohort first, then a limited consenting pilot cohort. Do not assume Cloudflare or the application currently implements automatic cohort progression.
6. **Observe:** compare error rates, latency, safety denials, evidence completeness and customer outcomes against the pre-change baseline.
7. **Promote:** expand only after an explicit human decision and recorded evidence.
8. **Rollback or contain:** use a rehearsed rollback. For schema changes, prefer backward-compatible expand/migrate/contract steps; do not run destructive migrations as an emergency shortcut.

### CI provider billing / workflow execution blockage

A workflow that cannot start or whose logs/artifacts cannot be retrieved because of a GitHub Actions billing or platform-account restriction is **blocked / unverified**, not automatically a code failure and not a passing check. Record the affected workflow names, run IDs, timestamps, exact platform error (for example `BlobNotFound` where observed), account/billing ticket or remediation owner, and the commit SHA. Do not infer code correctness from missing logs.

Recovery sequence:
1. Resolve the GitHub Actions billing/account restriction through the account owner and retain confirmation.
2. Re-run the required workflows against the exact candidate commit; retrieve job logs and inspect the actual failing step if any.
3. Classify each result as passed, failed, cancelled, skipped or still blocked. Treat required checks as unresolved until they complete successfully.
4. Keep the repository private by default. Making it public temporarily is a separate security decision, not a routine CI workaround: first review secrets, Actions permissions, workflow triggers, history, artifacts, dependency access and exposure of proprietary code; require explicit founder approval and define a time-bounded rollback to private.
5. Do not merge or promote a release while required checks remain blocked or unverified.

The current billing explanation is an operator-provided diagnosis; it must be confirmed by the GitHub account owner. A `BlobNotFound` response alone does not prove billing is the cause.

### Release stop conditions

Stop promotion if any of the following occurs:

- CI, security checks or required provenance verification fails.
- Authentication, tenant isolation or SafetyInterlock regression is detected.
- AUPC issuance or independent verification becomes unexpectedly INDETERMINATE.
- Error-budget thresholds are crossed.
- Evidence is missing, inconsistent or not reproducible.
- Rollback has not been rehearsed for a high-risk change.

Automatic rollback is a future capability unless a specific workflow has been implemented and tested. Do not describe it as active by default.

## 7. Operational hygiene and toil

- Automate repeatable, low-risk checks only after documenting their expected behavior and failure modes.
- Keep a short weekly review of alerts, manual interventions, recurring incidents, expiring credentials and open reliability work.
- Every recurring manual task should be assessed for automation; automation must preserve approval gates and audit trails.
- Maintain an asset and dependency inventory, service owners, environment boundaries and recovery contacts.
- Keep production secrets in the approved secret manager. Never commit credentials, private keys, customer data or raw access tokens.
- Test backup restoration and evidence retrieval periodically; a successful backup job alone does not prove recoverability.

## 8. Onboarding an engineer

1. Obtain least-privilege repository and environment access with individual credentials.
2. Read this manual, the architecture overview, security policy and relevant runbooks.
3. Use the supported Node.js version and package manager recorded in the repository.
4. Clone the private repository and run `npm ci`.
5. Run `npm run check` and the relevant unit/security/observability tests as documented in `package.json`.
6. Use local or staging resources only; never point local tests at production data.
7. Open a small pull request with tests, risk notes and rollback instructions.
8. Do not receive production secrets until access is approved and the operational need is documented.

## 9. Customer support and communications

- Establish and test a monitored support address or agreed ticket channel before the pilot begins.
- Publish support hours, severity definitions, response targets, escalation path and maintenance communications in the pilot agreement.
- Do not promise 24/7 support or response times until staffing and escalation coverage exist.
- Send customers concise, factual updates. Separate confirmed facts, current hypotheses and next actions.
- Share customer evidence bundles through an approved channel with access controls and integrity verification; never provide internal operator-console access by default.

## 10. Required operating records

Maintain, at minimum:

- Service and dependency inventory.
- SLO dashboard and monthly error-budget report.
- Deployment/change log with commit, workflow, environment and approver.
- Incident register and postmortems.
- Access and key-rotation records.
- Backup/restore and disaster-recovery rehearsal records.
- Customer support register and pilot acceptance evidence.
- Risk register with owner, mitigation and review date.

## 11. Readiness checklist

A capability is **operationally verified** only when there is dated evidence of a successful test or rehearsal.

- [ ] Health checks and alert routing tested.
- [ ] Staging environment isolated from production.
- [ ] Deployment and rollback rehearsed.
- [ ] Tenant-isolation and authorization regression tests pass.
- [ ] SafetyInterlock fail-closed behavior tested.
- [ ] AUPC issuance, trust resolution and independent verification tested end-to-end.
- [ ] Evidence archive retrieval and integrity checks rehearsed.
- [ ] Backup restoration and recovery objectives measured.
- [ ] Incident contact and customer communication channels tested.
- [ ] Pilot SLO method and contractual scope approved.

**Document owner:** Service Owner. Review after every SEV1/SEV2, material architecture change, new customer pilot, or at least quarterly.
