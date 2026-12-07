# ASTON OS 15.5 — Authenticated Health & SAFETY Release Gate v1

**Status:** operational procedure; not evidence of a successful production health check.  
**Scope:** existing Worker `agente-os-15-5-hector-zapata`; no migration, deployment, binding change, secret change, database mutation, or infrastructure change.

## 1. Purpose

Define the minimum evidence required before starting new runtime work on the ASTON Global Trust Fabric (AGTF). This gate prevents a successful local CI run, an HTTP authentication response, or a D1-only probe from being misrepresented as proof that the complete production platform is healthy.

## 2. Current verified code contract

The current route implementation is `src/routes/engineering-health.ts` and its tests are `tests/engineering-health.test.mts`.

- Route: `GET /v1/engineering/health`.
- Access is private. The handler requires a verified identity whose method is not `public` and whose role includes `admin` or `executor`.
- The probe executes read-only `SELECT 1 AS probe` against D1.
- A healthy D1 result returns HTTP 200; missing or failed D1 returns HTTP 503; non-GET returns HTTP 405; an authenticated identity without the privileged role returns HTTP 403.
- The response explicitly declares `scope: "d1_only"`.
- Evidence is an ephemeral SHA-256 fingerprint; it is not persisted or signed.
- The route does **not** establish SAFETY Durable Object health, AUPC receipt-store health, end-to-end action execution, cross-organization trust, or overall platform health.

Authentication is resolved in `src/auth.ts`:
- Cloudflare Access JWTs are checked for RS256 signature, issuer, configured audience, expiration and not-before time.
- The resulting Access identity receives roles from the verified JWT's `custom.roles` claim; the health handler requires `admin` or `executor`.
- A configured API key is also accepted as a privileged fallback by the current code. Treat it as a sensitive credential; never paste it into chat, logs, tickets, shell history, screenshots, or this repository.

## 3. Safe validation sequence

Run only through the already-existing protected Worker URL and an operator-controlled authenticated session. Do not change Access policies or Worker configuration as part of this procedure.

1. Confirm the target is the existing Worker `agente-os-15-5-hector-zapata`. Do not use a staging substitute or create another Worker.
2. Confirm the operator is already authenticated through the organization's existing Cloudflare Access policy.
3. Confirm the verified Access identity is provisioned with the intended privileged role (`admin` or `executor`). Do not add roles or weaken policy just to make the probe pass.
4. Request `GET /v1/engineering/health` through the protected route. Do not place a JWT or API key in a shared document or send it to ChatGPT.
5. Record only non-secret evidence: UTC timestamp, HTTP status, `service`, `mode`, `scope`, `status`, dependency status, latency, trace ID, operation ID, and whether the response was complete. Redact email/actor identifiers and all credentials.
6. Repeat once only if the first result is ambiguous or interrupted. Avoid repeated probing that could create unnecessary account activity or cost.

## 4. Interpretation

| Observation | Meaning | Required response |
|---|---|---|
| 200 + `status=healthy` + `scope=d1_only` | Authenticated D1 probe succeeded at that moment | Record D1-only evidence; do not label the whole platform healthy |
| 401 `authentication_required` | No verified identity reached the private route | Stop; verify existing Access session and route protection outside chat |
| 401 `invalid_credentials` | Credentials were presented but not accepted | Stop; do not retry with alternate or shared secrets |
| 403 | Identity is verified but lacks the required privileged role | Stop; request an authorized operator to review identity provisioning |
| 405 | Wrong HTTP method | Use GET only |
| 503 + `unknown` | D1 binding unavailable to the route | Treat as unverified; investigate through approved operator process |
| 503 + `unhealthy` | D1 probe failed | Treat as unhealthy; preserve sanitized evidence and investigate |

An earlier `authentication_required` response is not evidence that D1 or SAFETY is unhealthy. It only shows that the request did not satisfy the private route's authentication boundary.

## 5. SAFETY is a separate gate

The health route currently proves D1 only. It must not be described as a SAFETY health check. Before any new AGTF runtime implementation, require separate, approved evidence that the existing SAFETY Durable Object is operational and that its authorization/approval boundary behaves correctly.

Acceptable evidence should identify:
- the exact existing SAFETY path or approved operator check;
- authenticated operator identity and authorization outcome (without exposing identity secrets);
- read-only or explicitly approved test scope;
- successful expected behavior and fail-closed behavior;
- traceable CI evidence and, if production is involved, separately authorized production evidence.

Do not invent a SAFETY endpoint, call a mutating route, create test approvals in production, or change production bindings to satisfy this gate.

## 6. Release gate for the next AGTF runtime stage

Proceed to a local synthetic one-action proof-boundary prototype only after all conditions are met:

- [ ] Current `main` Cloudflare CI, including TypeScript, security regressions, adversarial tests and Wrangler dry runs, has completed successfully.
- [ ] Existing Worker authenticated Health Check has a captured, sanitized result; D1 scope is stated accurately.
- [ ] SAFETY has separate evidence from an approved check or test; no assumption is made from D1 health.
- [ ] No unresolved critical/high security finding blocks the proposed scope.
- [ ] The prototype uses synthetic tenants, actors, keys and data; local Miniflare only.
- [ ] External side effects are mocked; no production action, deployment, credential rotation, schema migration, or Shopify publication.
- [ ] The prototype includes negative cases: wrong tenant, wrong audience/scope, expired authority, digest mismatch, revoked key, unavailable trust source, and missing evidence.
- [ ] An independent read-only verifier returns `VALID`, `INVALID`, or `INDETERMINATE`; uncertainty fails closed.

## 7. Explicit non-goals

This procedure does not authorize deployment, production writes, changes to Cloudflare Access, secrets or bindings, D1 migrations, Durable Object migrations, external service contracts, Shopify publication, or migration to `aston-sovereign-core`. ASTON OS 15.5 and its existing Worker remain the only active baseline.

## 8. Evidence record template

- Target Worker:
- UTC timestamp:
- Route:
- HTTP status:
- Authenticated method (e.g. Access; no token or email):
- Privileged role verified: yes/no
- Health scope:
- D1 status and latency:
- Trace ID:
- Operation ID:
- SAFETY evidence reference (separate):
- CI run reference:
- Operator conclusion:
- Known limitations:

**Decision rule:** If any required evidence is missing, stale, contradictory, or unauthenticated, the gate remains **NOT ESTABLISHED** and runtime expansion does not proceed.


## 9. Read-only production configuration snapshot (2026-12-05)

A read-only Cloudflare account inspection of the existing Worker configuration and deployment history observed:

- The active Worker configuration includes the `SAFETY` Durable Object binding.
- The active Worker configuration does not include an `AUPC_RECEIPTS` binding.
- The latest deployment listed at inspection time was created on 2026-12-04. A successful local CI or merged source change does not mean those changes are deployed to this Worker.
- The Worker settings response exposed an `API_KEY` binding as `plain_text`, rather than `secret_text`. Its value is intentionally not recorded here.

### Security handling for API_KEY

Treat the observed plain-text API key binding as potentially exposed. This is a configuration finding, not proof that an unauthorized party used it.

Required operator-controlled remediation:
1. Do not copy, quote, log, or distribute the value.
2. An authorized account owner should review where the key is used and prepare a controlled rotation to a Cloudflare secret binding.
3. Update dependent clients only through the organization's approved secret-management process.
4. Verify the new secret binding and authentication behavior in an approved non-production or controlled maintenance procedure before removing the old value.
5. Review available audit records for unexpected use, without disclosing credential material.

No rotation, binding update, deployment, or production request was performed as part of this inspection. These actions remain outside this documentation-only change and require explicit operational authorization.

### AUPC deployment gap

The source and CI work for AUPC receipt persistence do not establish that the active Worker has the required binding. Because `AUPC_RECEIPTS` was absent from the inspected active configuration, do not claim production AUPC receipt persistence is active. Any reconciliation of bindings must be separately reviewed, tested, and explicitly authorized; do not change the Worker as part of this release gate.
