# ASTON — Product Architecture and Surface Separation

**Status:** Target architecture / internal review
**Owner:** Founder / Product & Service Owner
**Applies to:** ASTON OS 15.5, ASTON Command Center, public marketing site and future customer-facing reporting
**Last reviewed:** 2026-12-07

> This document defines the intended product boundaries. Domain names are examples, not claims of ownership, DNS configuration or deployed services. No repository split, domain change, migration or production deployment is authorized by this document. Preserve the existing ASTON OS 15.5 repository and working behavior while validating the target architecture incrementally.

## 1. Architecture decision

ASTON separates its product into independently secured and operated surfaces:

1. **Commercial web — `aston.com` (illustrative):** public marketing, product education, SEO, lead capture and pilot inquiries.
2. **Operator application — `app.aston.com` or `console.aston.com` (illustrative):** private ASTON Command Center for authorized operators and engineers.
3. **Customer evidence delivery — controlled channel:** signed reports, evidence bundles and verification instructions delivered through an approved customer-specific channel. This is not access to the internal operator console.

The public website must not query internal operational databases or expose privileged APIs. The operator application must not be embedded in or exposed through the public marketing site. Customer-facing reports must be explicitly scoped and sanitized.

## 2. Surface responsibilities

### 2.1 Public commercial website

**Audience:** prospective buyers, CISOs, security leaders, partners and the general public.

**Shopify boundary (current operating rule):** Shopify is the public commercial surface only. It may contain marketing, product education, lead capture and demonstrations that are conspicuously labeled **DEMO / NOT AN OPERATIONAL CONTROL PLANE**. It must not present a storefront page as the live ASTON Command Center or expose operator functions. The Shopify page with handle `aston-mod-aston-command-center` has been unpublished as a containment action; keep it unpublished unless a separately reviewed, non-operational public presentation is approved. Existing demo pages may remain public only while their demo status is clear and they contain no privileged data or controls.

**Private NOC boundary:** the real ASTON Command Center is an internal Network Operations Center (NOC) / operator application, reachable only through Cloudflare Access (or an equivalent identity-aware gateway), with MFA and individual identities. Access-gateway protection is necessary but not sufficient: every backend API must still enforce server-side authorization, role and tenant scope. Do not expose the NOC by linking or embedding it from Shopify.


**Responsibilities:**
- Explain ASTON OS, its governance model and verified capabilities.
- Publish product documentation and approved case studies.
- Capture contact, pilot and subscription inquiries through a narrowly scoped public endpoint or trusted form provider.
- Provide SEO, analytics and performance appropriate to a public website.

**Security boundary:**
- No operator login, internal dashboard routes or privileged controls.
- No direct connection to internal D1 databases, Durable Object namespaces, R2 evidence buckets, queues or private service bindings.
- No secrets, internal topology, customer records, raw logs, tenant identifiers or sensitive operational metadata in client-side assets.
- Public form submissions are untrusted input, rate-limited and validated server-side. Store only the minimum information needed for the stated purpose.

### 2.2 Private operator application / ASTON Command Center

**Audience:** approved ASTON operators, reliability engineers and security administrators.

**Responsibilities:**
- Service and dependency health, SLOs, error-budget consumption and operational status.
- Golden Signals: traffic, latency (including p95/p99 where instrumented), errors and saturation.
- Control Gate and SafetyInterlock decisions, policy state and approval queues.
- AUPC proof issuance/verification status and evidence integrity indicators.
- Incident timelines, audit events, traces and authorized diagnostic views.
- Human approval for sensitive actions, release freezes and documented emergency controls.

**Security boundary:**
- Private access through Cloudflare Access or an equivalent identity-aware access gateway, with MFA and individual identities.
- Server-side authorization on every privileged API; UI hiding is not authorization.
- Role-based least privilege, tenant scoping, short-lived credentials and auditable operator actions.
- Default deny for missing identity, policy, approval or required evidence.
- No public indexing, anonymous access or customer access by default.
- Sensitive actions require explicit human approval and an immutable/auditable record appropriate to the system's evidence model.

### 2.3 Customer evidence and executive reporting

The internal Command Center is not a customer portal. A CISO or customer executive may receive an approved report or a future, separately designed customer reporting surface.

A customer report may include:
- Contractually agreed service availability and SLO performance.
- Error-budget status and material service-impact summaries.
- Customer-scoped incidents, remediation status and acceptance evidence.
- AUPC receipts, trust-bundle metadata and independent verification instructions.

It must exclude:
- Other tenants' data or identifiers.
- Internal operator controls, privileged logs, secrets, raw traces and infrastructure details not approved for disclosure.
- Unverified metrics, draft targets presented as contractual commitments, and claims of certification or assurance not independently substantiated.

Any future customer portal is a distinct product surface with its own threat model, authorization model, data projection and release approval. Do not expose the internal Command Center by simply adding customer roles.

## 3. Three operational observability layers

These are views over governed data, not three separate authorization systems. Each view must enforce server-side role and tenant boundaries.

| Layer | Primary user | Main information | Explicitly out of scope |
|---|---|---|---|
| Executive / customer reporting | CISO, buyer, customer sponsor | Agreed SLOs, error budget, service impact, evidence and remediation summaries | CPU-level diagnostics, raw logs, operator controls, cross-tenant data |
| Service operations | ASTON operator / SRE | Golden Signals, dependency health, Control Gate and SafetyInterlock health, proof pipeline outcomes, alerts | Unnecessary secrets, unrestricted customer data, unapproved actions |
| Engineering / debugging | Authorized on-call engineer | Correlated logs, traces, Worker errors, Durable Object and queue diagnostics, deployment metadata | Unscoped production access, secret disclosure, unaudited data exports |

Metrics such as p95/p99 latency, saturation, queue age or Durable Object state must be labeled unavailable until they are actually instrumented and measured. A dashboard placeholder is not a live signal.

## 4. Repository and deployment separation

### 4.1 Target topology

The long-term target is independent build, access and release boundaries:

| Surface | Repository boundary (target) | Deployment boundary (target) |
|---|---|---|
| Public marketing site | Dedicated marketing repository | Public static/site deployment, independent from ASTON runtime |
| ASTON OS runtime and internal Command Center | Existing private ASTON OS 15.5 repository initially; internal app remains a protected surface | Private Worker/API and protected application deployment |
| Future customer reporting portal (if justified) | Separate repository or strictly isolated application package after review | Separate customer-facing deployment and API projection |

Separate repositories and deployments for marketing and the operator application are the desired end state. This avoids coupling marketing edits to operator releases and reduces shared failure modes. However, creating repositories, moving code or changing deployment topology is a separate engineering project requiring dependency inventory, threat modeling, access review, CI validation and explicit approval.

**Current constraint:** continue in `adminastonpay-blip/agente-OS-15.5-hector-zapata`, keep it private, do not migrate ASTON OS 15.5 to `aston-sovereign-core`, and do not restructure working code merely to satisfy a diagram. The present repository may contain the runtime and internal Command Center while the public marketing site is isolated as an independently deployed surface. Validate the actual Shopify/site setup before deciding whether it remains the marketing frontend or is replaced.

### 4.2 Failure isolation goals

- Marketing build or content failures must not interrupt ASTON runtime or operator access.
- Operator UI failures must not take down the public marketing site.
- Public website compromise must not grant a path to internal APIs, secrets or data stores.
- Customer report generation must not create a path to cross-tenant data.
- Shared identity, DNS, CI or provider dependencies must be documented as residual common-mode risks; separate repositories alone do not guarantee isolation.

## 5. Network, identity and data-flow rules

1. Public browsers communicate only with public website assets and explicitly approved public form endpoints.
2. Operators authenticate through the identity-aware access layer before reaching the private application.
3. The private application calls backend APIs that independently authenticate and authorize each request.
4. Runtime services access D1, Durable Objects, R2 and queues through narrowly scoped bindings and service identities; the browser never receives binding credentials.
5. Customer evidence is produced from an approved, tenant-scoped projection and delivered through a controlled channel.
6. Offline verification should be possible using the customer's independently held trust material where the supported evidence format permits it; verification must not depend on trusting the ASTON dashboard.
7. No public route may proxy arbitrary internal URLs or expose raw diagnostic endpoints.

## 6. Availability, security and release boundaries

- Maintain separate health checks and SLO measurement for public marketing, private operator access and core ASTON runtime. Do not combine them into one availability number.
- Public-site uptime does not prove the runtime is healthy; operator-console uptime does not prove AUPC evidence is valid.
- A private dashboard may be unavailable while core governed execution remains safe; sensitive actions must still fail closed if required controls are unavailable.
- Release marketing content independently from runtime releases.
- Release operator application changes through review, CI, isolated staging, security checks, rehearsal and explicit promotion.
- Do not claim canary percentages or automatic rollback until the routing, telemetry and rollback mechanisms exist and have been tested.
- Log operator actions and access decisions with tenant scope and correlation identifiers; protect logs against unauthorized alteration and excessive retention.

## 7. Migration and implementation sequence

This is a staged target plan, not authorization to execute structural changes.

1. **Inventory:** map the current website/theme, Shopify assets, Worker routes, APIs, data bindings, authentication and deployment pipelines. Identify which elements are public, private or shared.
2. **Boundary verification:** test that public pages cannot reach internal endpoints or data, and that private routes deny anonymous and unauthorized identities.
3. **UI separation:** keep public marketing content separate from internal Command Center navigation and assets. Preserve the current visual identity and working behavior while improving the dashboard incrementally.
4. **Independent release paths:** document and test separate build/deploy workflows for marketing and operator application without changing production.
5. **Repository separation decision:** only after dependency and ownership review, propose a dedicated marketing repository and any further repository split. Preserve history and rollback path; obtain explicit approval before moving code.
6. **Operational proof:** run negative access tests, tenant-isolation tests, deployment-failure drills and recovery rehearsals. Record evidence and unresolved risks.
7. **Customer reporting:** design a separate customer-safe report or portal only when a real pilot requirement justifies it.

## 8. Acceptance criteria

- [ ] Public site contains no internal operator routes, secrets or direct data-store access.
- [ ] Anonymous users cannot access the Command Center or privileged APIs.
- [ ] Operator authorization is enforced server-side and audited.
- [ ] Tenant isolation is tested for dashboard queries, reports and evidence delivery.
- [ ] Executive reporting exposes only approved, customer-scoped information.
- [ ] Service and debugging views distinguish measured signals from placeholders.
- [ ] Marketing and operator application have independently testable release paths.
- [ ] Failure of one surface does not unintentionally expose or disable another.
- [ ] Repository/deployment topology is documented from actual infrastructure, not assumed from this target design.
- [ ] No migration, production deployment or public release occurs without explicit approval.

## 9. Architecture decision record

**Decision:** separate public commercial, private operator and customer evidence/reporting surfaces.

**Rationale:** reduce attack surface, prevent accidental disclosure, isolate failures and allow independent product/release evolution.

**Trade-offs:** additional repositories and pipelines increase maintenance overhead; shared identity, DNS and cloud-provider dependencies can still create common-mode failure.

**Status:** target architecture accepted for design discussion; implementation status must be verified against the live repository, domains and Cloudflare configuration.

**Review triggers:** new customer portal, domain change, repository split, authentication-provider change, new data store, major tenant model change or material security incident.
