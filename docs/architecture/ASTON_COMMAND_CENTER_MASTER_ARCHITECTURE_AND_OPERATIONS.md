# ASTON Command Center — Master Architecture & Operations Blueprint

- **Document ID:** ASTON-ARCH-OPS-CC-001
- **Version:** 1.0
- **Date:** 2026-12-07
- **Classification:** Internal — Confidential
- **Status:** Design proposal for review; not an approved production design
- **Owner:** Founder / accountable platform owner
- **Related program:** ASTON Global Assurance, Architecture & Compliance Program (AGAACP)
- **Baseline:** ASTON OS 15.5; existing private repository and runtime are preserved

> This document defines the target operating model for an independent ASTON Command Center. It does not assert that the proposed application, hostname, Access policies, API integrations, metrics, controls or workflows are deployed or operational.

## 1. Confirmed decisions and non-negotiable boundaries

1. The ASTON Command Center is a **separate private application surface** for engineers, SRE, security and authorized operators.
2. The current Shopify website and dashboard are **preserved as they are**. This document authorizes no theme, page, script, endpoint, navigation or publication change.
3. Shopify is not the authoritative operator control plane. It may remain the commercial/customer-facing surface and may later provide a carefully reviewed informational entry point; it must not hold privileged secrets or authorize sensitive operations.
4. Cloudflare is the preferred access/security and potential hosting/connectivity layer, subject to a read-only account and configuration inventory.
5. ASTON OS 15.5 remains in its current private repository and existing runtime. No migration to `aston-sovereign-core`, no duplicate backend, no replacement Worker and no behavior change.
6. The first application deployment may be isolated by hostname and access policy while reusing existing backend APIs. A new repository or separate backend is **not** assumed; decide only after dependency and release-boundary review.
7. No code, infrastructure, DNS, Cloudflare policy, production, Shopify or legal/corporate change is authorized by this document.

## 2. Purpose and outcomes

The Command Center must give an authorized engineer a predictable place to:
- understand service ownership, health, dependencies and operational state;
- investigate incidents using correlated metrics, logs, traces and deployment history;
- find current runbooks and follow approved procedures;
- request and perform only the operations allowed by their role and environment;
- request independent approval for sensitive actions;
- inspect audit events and evidence without weakening their integrity;
- understand what is live, stale, unavailable, simulated or not yet integrated.

The interface must not manufacture a sense of readiness. Every status must identify its source, last update, scope and confidence. Missing telemetry is shown as **unknown / unavailable**, not green.

## 3. Product surfaces and separation

| Surface | Audience | Purpose | Must not do |
|---|---|---|---|
| Existing Shopify site/dashboard | Public visitors and current site users | Preserve current commercial and informational experience | Become the privileged operator plane or expose internal telemetry/secrets |
| ASTON Command Center | Approved engineers, SRE, security and operators | Private operational workspace | Serve anonymous users or customers by default |
| Customer evidence delivery | Customer-specific authorized recipients | Approved, tenant-scoped reports and evidence packages | Expose internal console, other tenants, raw privileged logs or operator controls |
| ASTON OS 15.5 runtime | Governed application workloads and APIs | Existing execution and control services | Be duplicated or migrated to solve a UI problem |

The internal console is not a customer portal. Any future customer portal requires a separate business case, threat model, API projection, tenant authorization model and approval.

## 4. Target architecture

### 4.1 Logical layers

1. **Experience layer:** independent Command Center frontend; Shopify remains separate.
2. **Identity and edge layer:** Cloudflare DNS/TLS and Cloudflare Access (or reviewed equivalent) in front of the private hostname.
3. **Application/API layer:** thin application API or existing authenticated ASTON API routes; no duplicate business logic.
4. **ASTON execution/control layer:** existing Workers, Durable Objects, queues, data stores and ASTON policy components, only where verified.
5. **Assurance/observability layer:** existing logs, traces, metrics, audit records and evidence sources, only where verified.

### 4.2 Request flow

```text
Engineer device
  -> dedicated Command Center hostname
  -> Cloudflare Access identity and policy check (MFA / allowed group)
  -> Command Center frontend
  -> authenticated application/API request
  -> server-side authorization (actor + role + tenant + resource + action)
  -> existing ASTON service / Control Gate / SafetyInterlock / AUPC as applicable
  -> result + correlated audit event + evidence reference
  -> UI displays result and provenance
```

Cloudflare Access is an outer access gate, not a substitute for authorization inside the application. Every backend request must independently verify identity, role, tenant, resource scope, action, policy and required approvals. A forged browser header or hidden UI button is never an authorization control.

### 4.3 Hostname and hosting

A dedicated hostname such as `ops.<ASTON-controlled-domain>` is illustrative only. Do not create DNS records or assume ownership/configuration until the actual domain, Cloudflare zone, registrar, TLS settings and account permissions have been read and verified.

Candidate hosting for a new application surface: Cloudflare Workers with Workers Static Assets, if the selected framework and current repository/runtime support it. This is a candidate, not a final platform decision. Reuse the current Worker/API where appropriate; avoid creating a second backend or changing the existing production Worker.

### 4.4 Trust boundaries

- Internet to Cloudflare edge: TLS, WAF/rate protections where justified, and identity-aware access.
- Access gateway to app: validate the identity assertion using the documented integration; reject missing, invalid, expired or wrong-audience identity.
- App to API: authenticated service-to-service communication; strict server-side authorization.
- API to ASTON resources: narrowly scoped bindings/service identities; secrets remain server-side.
- Sensitive action to approval: explicit approval bound to the exact action, resource, scope, policy version and expiry.
- Audit/evidence: controlled write path, protected retention, export and independent verification where required.

## 5. Command Center modules

| Module | Primary user task | Minimum data and behavior |
|---|---|---|
| Operations Overview | Understand current service state | Service status, last-updated time, dependencies, active incidents, freshness and source |
| Service Catalog | Find owner and operating contract | Service ID, owner, criticality, dependencies, environment, SLO and runbook |
| Observability | Diagnose degradation | Golden Signals where instrumented, logs, traces, request/trace IDs, deployment correlation |
| Incident Center | Coordinate response | Severity, incident commander, technical lead, timeline, impact, actions, communications and postmortem |
| Engineering / Change | Review software changes | PR, CI checks, artifact identity, environment, approvals, rollout and rollback evidence |
| Security Center | Review security posture | Access events, alerts, policy decisions, vulnerability status and restricted controls |
| Assurance / AUPC | Verify operation evidence | Receipt/proof state, trust metadata, verifier result and explicit VALID / INVALID / INDETERMINATE semantics |
| Team & Access | Manage engineering access | Individual identities, groups, role assignments, approvals, expiry and review history |
| Runbooks & Knowledge | Execute known procedures | Versioned instructions, owner, preconditions, expected results, rollback and review date |
| Continuity & Recovery | Assess recoverability | Backup/restore evidence, RTO/RPO targets, dependency failure modes and rehearsal history |

Every dashboard tile must include a metric definition, source, timestamp, environment, tenant scope, owner, threshold and evidence link. Uninstrumented metrics (for example p95/p99, saturation, queue age or DO state) must remain unavailable until measured.

## 6. Identity and role model

Cloudflare Access should admit only named, approved identities through an organization-managed identity provider, MFA and explicit allow policies. Backend authorization remains mandatory.

| Role | Default permissions | Explicit exclusions |
|---|---|---|
| Engineer | Read service data, investigate, run approved non-production tests, propose changes | No production privilege by default |
| SRE / Operator | Operate approved routine workflows, manage incidents and execute authorized reversible actions | No implicit authority for critical actions |
| Incident Commander | Declare severity, coordinate roles, timeline and communications | Coordination role does not grant technical privileges |
| Security Engineer | Review security signals, access and policy state; propose containment | Policy/credential changes require separate authorization |
| Approver | Approve actions within assigned scope | Cannot self-approve an action requiring independent approval |
| Platform Administrator | Manage platform access/configuration under controlled process | Privileged access is time-bound, reviewed and audited |
| Auditor | Read audit records and evidence | No mutation, execution or deletion permissions |

Baseline controls:
- unique individual identities; no shared operator accounts;
- MFA for all operators and stronger phishing-resistant factors for privileged roles where supported;
- least privilege and just-in-time elevation where feasible;
- separate human, service and automation identities;
- short-lived sessions/credentials and immediate offboarding/revocation;
- periodic access recertification by service owner;
- every privileged action attributable to an actor and a traceable decision.

## 7. Operation levels and action safety

| Level | Examples | Required control |
|---|---|---|
| L0 — Read | Health, metrics, logs, audit and evidence views | Authenticated, scoped read access |
| L1 — Diagnose | Queries, safe diagnostics, non-destructive tests | Appropriate role, bounded query, audit event |
| L2 — Controlled operation | Retry, reversible task, staging operation | Specific permission, reason/ticket, idempotency, preconditions and audit |
| L3 — Critical operation | Production changes, IAM/trust-root changes, WRITE FREEZE, KILL SWITCH | Explicit human approval, separation of duties where risk warrants, exact scope, expiry, rollback/containment plan and durable evidence |

The backend—not the frontend—must enforce the action level. If authorization, policy, approver, tenant scope or required evidence is unavailable, protected actions fail closed. Critical actions must not be exposed as active controls until the full authorization and recovery path has been tested.

## 8. Standard engineering operating workflows

### 8.1 Incident response

Alert/detection -> triage -> severity -> assign Incident Commander and technical lead -> establish tenant/customer impact -> preserve evidence -> contain safely -> recover -> validate health and SLO -> communicate confirmed facts -> postmortem -> corrective actions with owner and due date.

### 8.2 Change and release

Issue -> design/risk note -> peer review -> CI and security checks -> artifact/provenance record -> staging -> smoke/security/tenant tests -> approval -> controlled release -> observation -> promote or rollback -> evidence archive.

### 8.3 Privileged action

Named requester -> exact resource/action/scope/reason/window -> backend policy decision -> independent approver where required -> SafetyInterlock preconditions -> idempotent execution -> result verification -> immutable/auditable event -> closure.

### 8.4 Engineer onboarding/offboarding

Manager/service-owner request -> identity and engagement verification -> minimum role -> MFA -> runbook orientation -> environment-specific access -> periodic review -> immediate access/session/credential revocation at offboarding.

## 9. SRE operating model

Adopt publicly documented SRE practices as principles, not claims that ASTON duplicates Google's or Cloudflare's internal operating systems:
- named service ownership and operational readiness;
- define SLIs and SLOs after baseline measurement;
- actionable alerts tied to user or safety impact;
- on-call rotation and escalation appropriate to actual staffing;
- incident command with separate coordination and technical execution;
- blameless postmortems and tracked corrective actions;
- error-budget policy only after reliable measurement;
- toil measurement and safe automation;
- release safety, progressive delivery and rollback only where implemented and rehearsed.

Do not promise 24/7 coverage, SLOs, automatic rollback or global engineering coverage until people, systems and evidence support those claims.

## 10. Audit and evidence contract

Minimum audit event fields, subject to privacy review:
- event ID and UTC timestamp;
- actor ID/type and authentication context;
- tenant ID where applicable;
- action, resource, exact scope and environment;
- reason/ticket/change ID;
- policy decision and policy version;
- approver identity and approval reference where required;
- execution ID, result and error code;
- trace/request correlation ID;
- evidence reference and integrity metadata.

Never log secret values, full tokens, private keys or unnecessary personal data. Distinguish a local hash/fingerprint from a digital signature, trusted timestamp, attestation or external anchor. Define retention, export, access, tamper detection and independent verification before claiming durable auditability.

## 11. Reliability, incident and continuity requirements

- Inventory service dependencies and failure modes, including identity, DNS, Access, Workers, storage, queues, providers and GitHub CI.
- Define RTO/RPO per service only after impact analysis and capability measurement.
- Rehearse backup restore; a successful backup job alone is not proof of recoverability.
- Maintain an out-of-band incident communication method.
- Document WRITE FREEZE / KILL SWITCH authority, preconditions, impact and recovery.
- Do not bypass authentication or tenant controls during provider outages.
- Separate marketing-site, operator-console and core-runtime availability measurements.

## 12. Technology decision register

| Area | Candidate | Decision status |
|---|---|---|
| Frontend | Independent responsive web application | Accepted target direction |
| Hostname | Dedicated ASTON-controlled subdomain | Proposed; actual domain/zone not verified |
| Edge access | Cloudflare Access + MFA + identity provider | Preferred; account policy/configuration not verified |
| Hosting | Workers + Workers Static Assets | Candidate; framework/runtime compatibility not verified |
| API | Existing authenticated ASTON endpoints | Reuse preferred; endpoint-by-endpoint contract/auth review required |
| Backend authorization | ASTON policy enforcement / Control Gate as applicable | Required design; current end-to-end coverage must be verified |
| Storage/queues/DO | Existing ASTON resources | Reuse only after inventory; no new resource assumed |
| Observability | Existing logs/traces/metrics and export paths | Inventory required; no dashboard metric assumed live |
| CI/CD | Existing repository workflows | Inspect exact current branch, required checks, secrets and release boundaries |

No product should be added merely because it is available. Select technology against data shape, consistency, workload lifecycle, security boundaries, operating burden and cost.

## 13. G0 — initial documentary inventory (partial)

This is a repository-document and selected source-code review, not a live Cloudflare, production, Shopify or complete code/security audit. Source files below were read from the repository's default branch during this pass; their presence is not evidence that the same revision is deployed.

### 13.1 Selected source-code findings

| Source | Verified behavior in inspected source | Implication for the Command Center |
|---|---|---|
| `src/index.ts` | Central request flow resolves identity, applies rate/body guards and calls `authorizeApiRequest` before engineering route handlers. The inspected router wires engineering overview and health APIs; no `/command` frontend route was found in this file. | Build a separate UI surface; do not assume the current Worker already serves a complete console. |
| `src/routes/engineering.ts` | `GET /v1/engineering/overview` requires `admin` or `executor` and returns a configuration/binding snapshot. Its response explicitly warns that configured bindings are not proof of runtime health. | Useful read-only inventory source, not a complete live service-health dashboard. |
| `src/routes/engineering-health.ts` | `GET /v1/engineering/health` requires `admin` or `executor` and probes only D1 with `SELECT 1`; it labels its scope `d1_only`. Its SHA-256 evidence fingerprint is explicitly ephemeral, not persisted or signed. | Do not label this endpoint “whole-platform health” or “durable audit evidence”. |
| `src/auth.ts` | Validates Cloudflare Access JWT signature (RS256), issuer, audience, expiry and not-before; it also supports an `API_KEY` Bearer path that maps the caller to `admin` and `executor` roles. | Never expose or embed the API key in browser code, Shopify, frontend configuration or client-side storage. Review the API-key path and identity mapping before connecting a UI. |
| `src/security/mvsp-access.ts` | Uses an explicit public-route allowlist; private reads require a non-public identity; non-public writes require privileged roles; invalid supplied credentials do not silently downgrade to public. | Preserve backend authorization and add per-operation/resource/tenant tests; the outer Access gateway is not sufficient by itself. |

These findings describe the inspected source only. They do not prove live Cloudflare Access policy, deployed Worker version, current secrets, route exposure, production behavior or end-to-end security.

### 13.2 Documentary and repository inventory

| Item inspected | Evidence found | Initial classification | Open question |
|---|---|---|---|
| Six-month master plan | `docs/governance/ASTON_GLOBAL_ASSURANCE_MASTER_PLAN_6_MONTHS.md`; PR #174 merged | Documented; plan itself remains proposed / pending corporate approval | Build the master evidence register and assign owners |
| Product surface separation | `docs/PRODUCT_ARCHITECTURE.md` | Target architecture already specifies public commercial, private operator and customer evidence separation | Reconcile the confirmed choice to preserve current Shopify dashboard without changing it |
| Operations manual | `docs/OPERATIONS_MANUAL.md` | Draft for internal review; procedures require rehearsal evidence | Confirm which runbooks have actually been rehearsed |
| Enterprise build plan | `docs/ASTON_ENTERPRISE_BUILD_PLAN.md` | Internal plan; draft and subject to review | Reconcile roadmap and release gates |
| Engineering health documentation | `DEPLOYMENT_GUIDE.md`, `docs/operations/ASTON-OS-15.5-STAGE-1-READINESS-BASELINE.md` | Documents describe a privileged D1-only health probe | Current deployed version, live auth and response remain unverified |
| Operational audit | `docs/audit/OPERATIONAL-AUDIT-BASELINE.md` | Existing audit baseline document | Refresh evidence and status against current source/runtime |
| Government assurance | `docs/government/ASTON-GOVERNMENT-ASSURANCE-READINESS-v1.md` | Initial planning/evidence baseline, not certification | Reconcile control statuses and evidence links |
| Existing Command UI work | Prior PR #54 describes a read-only `/command` UI in the Worker | Historical PR description; not proof of current deployment. Inspected `src/index.ts` does not wire a `/command` route. | Review PR #54 files and status before deciding whether any design can be reused |
| Cloudflare account | No live account configuration was read in this G0 pass | Unknown | Zone, Access, IdP, Workers, routes, bindings, secret metadata and plan |
| Shopify | No live store/theme/page inspection in this G0 pass | Frozen / unknown current state | Preserve exactly; any future inspection must remain read-only |
| DNS/domain | No live zone/registrar read-back | Unknown | Confirm ASTON-controlled domain and candidate hostname |

### 13.3 Live Cloudflare account metadata — read-only snapshot

A read-only Cloudflare API inspection was performed on 2026-12-07. No settings, resources, DNS records, Workers, secrets, policies or deployments were changed. The connection exposed four Cloudflare accounts.

| Observation | Read-only result | Assessment / follow-up |
|---|---|---|
| Account-level two-factor enforcement | `enforce_twofactor` was reported `false` in all four accessible accounts. | P0 review item before expanding operator access. This setting alone does not prove whether individual users have MFA at their identity provider; verify account-member MFA and identity-provider policy. Do not change settings in this frozen phase. |
| Cloudflare-managed DNS zones | The Zones API returned zero zones for each of the four accessible accounts. | No ASTON-controlled zone/hostname can be selected from this snapshot. Confirm registrar and correct Cloudflare account/zone before choosing an operations URL. This does not prove ASTON owns no domain or that no other Cloudflare account exists. |
| Worker inventory | Two scripts were listed in the account displayed as the personal account: `agente-os-15-5-hector-zapata` and `aston-engineering-api-staging`. The other three accessible accounts returned no Worker scripts. | The active-looking Worker and staging Worker are visible under the personal account, not the account whose display name matches the repository. Confirm intended account ownership and governance before any future deployment decision. |
| Worker static assets and routes | Both listed Workers reported `has_assets=false` and `routes=null`; Logpush reported `false`. | No static frontend assets or custom route association were evidenced by this metadata. Do not assume either Worker already hosts the proposed standalone UI or is mapped to a custom domain. |
| Cloudflare Access applications | One account returned three Access apps. The app named `aston-os-final-8-0-1 - Cloudflare Workers` has a policy named `Cloudflare Workers Preview URLs`, decision `allow`, with inclusion for Cloudflare account members and an empty `require` list. Its app metadata did not return a domain value. | This is not evidence of a dedicated Command Center application or its production hostname. The listed policy has no explicit `require` condition for MFA. Review exact Access app purpose, identity provider and MFA controls before reusing it. |
| Access availability | Access application listing returned `Access is not enabled` in the other three accessible accounts. | Access is not shown as enabled in those accounts by this API. Do not enable it or create an app without a separate approved change. |

**Important security interpretation:** Cloudflare Access and backend authorization are separate controls. The existing ASTON source supports Cloudflare Access JWT verification and also contains a Bearer `API_KEY` path mapped to privileged `admin`/`executor` roles. No API key may be placed in the browser or in Shopify. Before connecting any UI, define an identity model that does not rely on a shared privileged browser secret, verify MFA at the identity/access layer, and test server-side authorization per operation and tenant.

The API snapshot is point-in-time evidence, not a complete audit of Cloudflare account memberships, individual MFA enrollment, identity-provider configuration, DNS at other providers, Worker secrets, live traffic, production bindings or deployed code. Secret values were not requested or read.

**G0 status: PARTIAL — NOT CLOSED.** Repository documents and selected source files were inspected. This is not yet a complete inventory of source code, current branches/PRs, live Cloudflare configuration, Shopify state, identity, data, vendors, personnel or operational evidence.

## 14. Gates and acceptance criteria

| Gate | Scope | Exit criteria |
|---|---|---|
| G0 — Inventory | Repositories, source, APIs, domains, Cloudflare, Shopify, identities, data, vendors, docs and people | Evidence-backed inventory; unknowns and owners recorded; no changes |
| G1 — Architecture | Context/container/deployment/data-flow diagrams, trust boundaries, threat model and ADRs | Engineering/security review; decisions and residual risks recorded |
| G2 — Identity and UX | Login, role model, navigation, error states and permission matrix | Deny-by-default and UX acceptance; no anonymous/private-data exposure |
| G3 — Read-only integration | Connect verified telemetry and service status only | Real source, freshness, scope and tenant isolation proven; no write actions |
| G4 — Controlled operations | Low-risk reversible workflows, approval, idempotency, audit and runbooks | Negative authorization and failure-path tests pass |
| G5 — Production readiness | Security, continuity, restore, on-call, load and operational rehearsal | Critical risks closed/accepted; named owners; separate explicit production approval |

Do not advance a gate because a design exists. A gate closes only with dated, reviewable evidence. If critical evidence is missing or a test fails, stop and keep the gate open.

## 15. Initial risk register

| ID | Risk | Initial treatment |
|---|---|---|
| CC-R01 | Access gateway is mistaken for backend authorization | Enforce and test authorization on every API |
| CC-R02 | UI shows fabricated or stale health | Source, timestamp, freshness and unknown states on every signal |
| CC-R03 | Existing Shopify dashboard is changed or accidentally exposes operator capability | Freeze Shopify; preserve current state; no embedded operator console |
| CC-R04 | Duplicate backend or migration destabilizes ASTON OS 15.5 | Reuse verified APIs; no migration or replacement Worker |
| CC-R05 | Cross-tenant data exposure through diagnostics/reports | Server-side tenant scope and negative tests at each API boundary |
| CC-R06 | Critical action can be triggered without independent approval | Backend policy, exact-action approval, SafetyInterlock and audit |
| CC-R07 | Dashboard unavailable during provider/identity outage | Out-of-band incident procedures; protected actions fail closed |
| CC-R08 | Evidence is incomplete or overclaimed | Evidence contract, explicit status vocabulary and independent verification |
| CC-R09 | Cloudflare cost/plan/product assumptions are wrong | Read plan/usage/limits before committing to product choices |

## 16. Next actions — documentation and read-only only

1. Complete G0 by inspecting current repository source and route/auth contracts without changing files.
2. Inspect Cloudflare account metadata read-only, only where connected and authorized; do not read secret values or change settings.
3. Reconcile the existing `PRODUCT_ARCHITECTURE.md`, `OPERATIONS_MANUAL.md`, `DEPLOYMENT_GUIDE.md` and this blueprint; do not silently overwrite prior decisions.
4. Inventory current Shopify pages/themes in read-only mode only if the available connector supports it; do not edit or publish.
5. Build the master register with evidence IDs, owner, status, dependency, risk and acceptance criteria.
6. Submit this document through a draft PR for review. Do not merge until explicitly approved.

## 17. References

- Cloudflare Access — self-hosted applications: https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/
- Cloudflare Access — MFA requirements: https://developers.cloudflare.com/cloudflare-one/access-controls/policies/mfa-requirements/
- Cloudflare Workers Static Assets: https://developers.cloudflare.com/workers/static-assets/
- Cloudflare Workers best practices: https://developers.cloudflare.com/workers/best-practices/
- Google SRE Workbook: https://sre.google/workbook/index/
- Google SRE Workbook — Monitoring: https://sre.google/workbook/monitoring/

## 18. Document status and approval

- **Design direction:** independent private Command Center; current Shopify dashboard preserved.
- **Implementation:** not established by this document.
- **Cloudflare configuration:** not inspected in this pass.
- **Production readiness:** not established.
- **Shopify:** no changes made.
- **Approval:** pending founder and engineering/security review.

**No implementation, deployment, DNS, Cloudflare policy, Shopify change, migration or production action is authorized by this document.**
