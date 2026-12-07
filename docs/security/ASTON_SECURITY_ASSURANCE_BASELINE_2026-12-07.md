# ASTON OS — Security Assurance Baseline
**Review date:** 2026-12-07  
**Review scope:** repository-visible controls on `main`  
**Change class:** documentation only; no runtime, dependency, workflow, secret, Cloudflare, Shopify, database, or deployment changes.

## 1. Executive assessment

ASTON OS has meaningful security foundations in the reviewed source tree: centralized API authorization, explicit public-route allowlists, role separation for policy mutation, tenant identity normalization, dedicated sensor-key support, fail-closed policy checks, security regression tests, dependency scanning, SBOM generation, and signed build provenance.

This is a repository review, not an independent penetration test, certification, production configuration audit, or proof that every deployed environment matches the repository. Controls marked as implemented below are only evidenced in the inspected source and tests.

## 2. Verified repository evidence

| Area | Evidence observed on main | Assessment |
|---|---|---|
| Central API authorization | `src/security/mvsp-access.ts` | Public reads and writes are explicitly allowlisted; private reads require identity; ordinary writes require admin/executor; policy creation requires `policy_admin`. |
| Invalid credential handling | `src/security/mvsp-access.ts` | A request carrying credentials that resolve to public identity is rejected rather than silently treated as anonymous. |
| Identity and tenant claims | `src/auth.ts` | Cloudflare Access JWT validation checks RS256, issuer, audience, expiry and signature; missing tenant claims receive an actor-derived unassigned tenant identifier. |
| Sensor credential separation | `src/auth.ts`, `tests/auth-sensor-key.test.mts` | Dedicated `SENSOR_API_KEY` is supported and cannot be reused as the privileged Bearer key; a legacy fallback remains when the dedicated key is absent. |
| Policy mutation separation | `src/security/mvsp-access.ts`, `tests/mvsp-security.test.mts` | Only `policy_admin` can create access policies; this role does not automatically grant ordinary operational writes. |
| Fail-closed governance | `tests/governed-access-fail-closed.test.mts`, `tests/access-explicit-allow.test.mts` | Tests verify that `require_approval`, deny, and missing/unknown effects are not treated as grants in the tested paths. |
| Security CI | `.github/workflows/cloudflare-ci.yml` | Includes typecheck, security suites, observability/control-gate/recovery/proof tests, local Miniflare checks and Wrangler dry-runs. |
| Supply-chain assurance | `.github/workflows/supply-chain-assurance.yml` | Includes dependency audit, SPDX SBOM, dry-run Worker bundle, SLSA provenance and independent verification on main push. |
| Vulnerability reporting policy | `SECURITY.md` | Private reporting and non-destructive testing guidance exist; safe-harbor terms and accountable external contacts remain explicitly pending. |

## 3. Findings and priority

### S1 — Confirm complete route-to-policy coverage
**Priority:** High assurance priority; exploitability not established.  
The central guard contains explicit public allowlists and generic write protection. The inspected unit tests exercise representative cases, but this review did not enumerate every route registered by the Worker and prove that every route passes through the central guard before its handler executes.

**Required evidence**
- Generate a route inventory from the actual Worker entrypoint and imported routers.
- Map every method/path to public, authenticated-read, privileged-write, policy-admin, or human-approval class.
- Add a regression test that fails when a new route is registered without an explicit classification.
- Verify route dispatch order so no handler bypasses the guard.

### S2 — Retire the legacy sensor credential fallback safely
**Priority:** Medium.  
When `SENSOR_API_KEY` is absent, `src/auth.ts` still accepts `API_KEY` through `X-Sensor-Key` for compatibility. The existing test explicitly preserves this behavior. This increases credential coupling until rollout is completed.

**Required evidence before removal**
- Inventory actual sensor clients and deployment environments without reading or exposing secret values.
- Confirm a dedicated sensor credential is configured in every required environment.
- Validate sensor-only role and tenant behavior end-to-end in isolated staging.
- Obtain explicit operational approval for the cutoff; do not remove fallback speculatively.

### S3 — Complete external vulnerability disclosure operations
**Priority:** Medium (customer-readiness).  
`SECURITY.md` says safe-harbor terms are not yet granted and external security contacts must be published before customer onboarding if private reporting is unavailable. The response targets are described as proposed, not an SLA.

**Required evidence**
- Name an accountable security contact and backup.
- Confirm private advisory intake is enabled and monitored.
- Approve and publish safe-harbor scope before inviting external testing.
- Approve severity, acknowledgement, remediation and customer-notification procedures.

### S4 — Verify GitHub and Cloudflare controls outside source code
**Priority:** Medium (configuration assurance).  
Workflow YAML demonstrates repository-defined permissions and checks, but it does not prove organization/repository settings, branch protection/rulesets, required reviewers, environment approvals, secret access restrictions, Cloudflare Access policies, or Preview VPC authorization.

**Required evidence**
- Capture read-only settings evidence for branch protection/rulesets and required status checks.
- Verify workflow permissions and environment protection in GitHub settings.
- Verify Cloudflare Access roles and Workers Builds credential/VPC access separately.
- Keep the Preview VPC 10196 issue tracked as a separate infrastructure blocker; do not weaken VPC access to make CI pass.

### S5 — Resolve publication and historical-exposure review
**Priority:** High if any sensitive operational detail or credential was ever committed.  
Open PR #176 states that it sanitizes current documentation paths but does not rewrite Git history or remove prior copies from forks, clones, caches, releases or artifacts. This baseline does not independently establish whether historical secrets or sensitive details exist.

**Required evidence**
- Review the repository's historical-exposure assessment and scan evidence.
- If a credential is suspected exposed, use the approved incident-response and rotation process.
- Do not treat current-tree sanitization as historical remediation.
- Keep PR #176 unmerged until its stated historical-exposure implications are reviewed.

## 4. Existing review items to reconcile

- PR #168: OSPS Baseline Level 1 assessment. Its own scope notes that repository visibility and licensing are blockers and that settings must be verified separately.
- PR #176: public operational documentation sanitization. Its stated limitation about Git history remains material.
- PR #182: policy-admin-only policy mutation work is a separate review item; this baseline confirms the corresponding policy in current `main` only to the extent shown by the fetched source and tests. Do not infer Cloudflare Access custom-role configuration from repository code.

These pull requests are not approved or merged by this document.

## 5. Recommended execution order

1. Build the route inventory and prove guard coverage (S1).
2. Read-only verify GitHub rulesets, workflow/environment controls and Cloudflare Access/VPC configuration (S4).
3. Complete historical exposure assessment and reconcile PR #176 (S5).
4. Plan a controlled sensor-key fallback retirement only after environment/client evidence (S2).
5. Complete vulnerability disclosure contacts and safe-harbor policy before external testing or customer onboarding (S3).

## 6. Release and safety boundary

This baseline does not authorize a merge, production deployment, staging deployment, migration, secret creation/rotation, Cloudflare permission change, Shopify publication, or infrastructure modification. Any such action requires separate explicit approval, a scoped change plan, validation evidence and rollback plan.

**Conclusion:** ASTON has a substantial repository-level security foundation, but it must not be described as fully secure, independently audited, certified, or production-verified on the basis of this review. The next engineering gate is complete route-to-policy coverage plus read-only verification of platform controls.
