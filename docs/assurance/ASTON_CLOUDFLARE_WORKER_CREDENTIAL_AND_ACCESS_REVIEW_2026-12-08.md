# ASTON Cloudflare Worker — Credential and Access Exposure Review

**Date:** 2026-12-08  
**Classification:** Internal security finding — credential material intentionally omitted  
**Method:** Read-only Cloudflare API inspection of account metadata, Worker inventory, Worker subdomain settings, Worker settings metadata, deployment metadata, and Access application metadata.  
**No configuration, secret, route, policy, deployment, or production resource was changed.

## 1. Executive summary

The deployed primary Worker was located in the Cloudflare account named **Adminastonpay Gmail's Account**, not in the separate account whose name resembles the GitHub repository. The account selection was resolved by matching the deployed Worker script name.

Read-only findings:

1. Primary Worker `agente-os-15-5-hector-zapata` exists in Cloudflare and has a 100% deployment in its latest listed deployment record (2026-12-04).
2. Its Worker-specific `workers.dev` subdomain setting is enabled; preview URLs are also enabled.
3. Its Worker settings metadata contains an `API_KEY` binding of type **plain_text**. The API returned the value during inspection; this document deliberately does not reproduce, hash, quote, or store it. Treat this credential as potentially exposed and rotate it through an approved, coordinated process.
4. The Access application found for Worker previews is named `aston-os-final-8-0-1 - Cloudflare Workers` and targets a `preview_worker` destination. Its allow policy includes Cloudflare account members. This is not evidence that the primary Worker's ordinary workers.dev hostname is protected by Access.
5. No Cloudflare zones were returned for this account in the inspected API query. This does not rule out resources in another account or other Cloudflare configuration.
6. The deployed staging Worker found in this account is named `aston-engineering-api-staging`; its Worker-specific workers.dev setting is disabled. The repository's `wrangler.staging.toml` declares a different script name, `aston-os-21x-audit-staging`. This is configuration/deployment drift that needs reconciliation before staging commands or endpoint assumptions are used.

## 2. Severity and response

### P0 — API_KEY stored as plain_text

The primary Worker settings response contained a plain-text variable binding named `API_KEY`, and the value was returned by the Cloudflare API during read-only inspection.

**Required response:**
- Treat the observed value as compromised; do not paste it into tickets, chat, commits, logs, or reports.
- Identify all consumers and dependencies of this key, including deployed Worker code, external callers, CI, staging, Shopify/theme integrations, and operational tooling.
- Prepare a replacement credential with the minimum required permissions and intended tenant/scope.
- Coordinate a controlled rotation so dependent clients are updated before the old key is revoked.
- Store the replacement as a Cloudflare Worker secret (`secret_text`), not a plain-text variable.
- Verify authentication and health checks after rotation; then revoke the old credential.
- Review available audit/authentication logs for unexpected use, without assuming that exposure proves exploitation.

**Do not rotate blindly.** This can interrupt clients and integrations. No secret was modified or rotated during this assessment because that would be a production credential change and requires a coordinated, explicitly authorized operation.

### P1 — Primary Worker workers.dev endpoint enabled

The primary Worker's subdomain configuration reports `enabled: true` and `previews_enabled: true`. The account-level workers.dev subdomain is `adminastonpay`.

This confirms the endpoint feature is enabled in account configuration; it does not prove that an unauthenticated request can invoke privileged functionality. Application-level authentication and route authorization must be evaluated separately.

**Required response:**
- Identify the exact primary workers.dev hostname and all current consumers.
- Confirm which paths are intended to be public and which are operator-only.
- Test anonymous requests against a safe, non-mutating route matrix.
- Confirm the primary Worker's operator-only paths require the intended authentication and fail closed.
- Determine whether preview URLs are needed; if not, disable them only after dependency analysis and separate approval.
- Do not disable the primary workers.dev endpoint until a supported private ingress path and all dependencies are verified.

### P1 — Access application does not establish primary Worker protection

The Access application inspected is scoped to a `preview_worker` destination, with a policy for Cloudflare account members. It does not establish protection of the primary Worker's ordinary workers.dev endpoint. Other Access applications in the account are unrelated (SaaS and WARP) and do not prove protection of the primary Worker.

The account-level Access application inventory was readable, but there was no explicit primary-host Access application identified in the returned records.

**Required response:** create or confirm a dedicated Access application for the exact primary operator hostname and review identity provider, allow rules, MFA requirements, session duration, and default-deny behavior. Do not create or change the policy as part of this report.

### P1 — Staging script-name drift

- Repository config: `wrangler.staging.toml` names `aston-os-21x-audit-staging`.
- Cloudflare account inventory: deployed staging Worker found as `aston-engineering-api-staging`.
- The deployed staging Worker's workers.dev subdomain is disabled.

This mismatch could cause staging deployment or health-check commands to target a different script than expected. Do not deploy until the intended staging script, configuration file, bindings, and endpoint are reconciled.

## 3. Evidence boundaries

The inspection was read-only. It queried:
- Cloudflare account list and selected the account by exact Worker-name match;
- Worker script inventory;
- primary and staging Worker subdomain settings;
- primary Worker settings metadata (credential value intentionally excluded);
- deployment metadata;
- account Access application inventory and the preview application policy;
- account zone inventory.

It did **not**:
- read secret values or private keys by requesting secret endpoints;
- invoke the Worker, send production requests, or test authentication against live routes;
- inspect request logs, audit logs, DNS, TLS negotiation, or external client configurations;
- modify, rotate, revoke, disable, publish, deploy, or delete anything.

The Cloudflare API settings response included a plain-text API key value; that value is intentionally excluded from this artifact and must not be copied elsewhere.

## 4. Required remediation order

1. **Credential containment:** map consumers and prepare a coordinated secret rotation; replace plain-text binding with a Worker secret; validate clients; revoke old key.
2. **Operator access boundary:** confirm exact hostname and routes; ensure operator surfaces are protected by Cloudflare Access with MFA and default-deny, plus application-layer authorization.
3. **Endpoint dependency review:** inventory legitimate workers.dev and preview consumers before disabling any endpoint.
4. **Staging reconciliation:** align Wrangler script name, deployed staging Worker, bindings, and health checks before another staging deployment.
5. **Evidence collection:** after remediation, retain sanitized configuration metadata, change audit record, successful auth/health checks, and negative anonymous-access tests.

## 5. ASTON non-regression constraints

- Do not migrate, rewrite, or replace ASTON OS 15.5.
- Do not modify Control Gate, SafetyInterlock, AUPC, Ed25519 verification, or existing authorization logic as part of this remediation.
- Do not change production or staging settings without a separate explicit authorization.
- Do not paste credentials into GitHub, chat, or documentation.
- Do not disable endpoints before dependency analysis and rollback planning.
- Preserve tenant isolation, least privilege, human approval, default deny, and auditability.

**Current disposition:** credential rotation is the highest-priority operational task. This review identifies a potential exposure, not evidence of unauthorized use. Production changes remain pending an approved, coordinated remediation.
