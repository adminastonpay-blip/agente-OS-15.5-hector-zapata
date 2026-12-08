# ASTON Worker Endpoint Exposure — Read-Only Configuration Inventory

**Date:** 2026-12-08  
**Scope:** Static inspection of tracked Wrangler configuration files on `main`.  
**Disposition:** Evidence inventory only; no live account or DNS inspection.

## 1. Executive summary

The tracked configuration shows:
- Primary Worker `agente-os-15-5-hector-zapata`: `workers_dev = true`.
- Staging Worker `aston-os-21x-audit-staging`: `workers_dev = true`, with a comment stating that a staging route guard limits exposed paths.
- Registry and Miniflare test configurations: `workers_dev = false`.
- The inspected Wrangler files do not declare explicit `routes` or `custom_domains` entries.
- The inspected configurations use `nodejs_compat`; none of the six inspected files declares `webcrypto_modern_algorithms`.

This is a static repository finding only. It does **not** prove that a workers.dev hostname is currently deployed, publicly reachable, indexed, or accessible to unauthenticated users. It does not establish the live Cloudflare zone, DNS, Access policies, account settings, or negotiated TLS groups.

## 2. Files inspected

| File | Worker name | workers_dev | Observed route declarations |
|---|---|---:|---|
| `wrangler.toml` | `agente-os-15-5-hector-zapata` | true | No explicit routes/custom_domains found |
| `wrangler.staging.toml` | `aston-os-21x-audit-staging` | true | No explicit routes/custom_domains found |
| `wrangler.registry.toml` | Not relied upon for production exposure | false | No explicit routes/custom_domains found |
| `wrangler.miniflare.toml` | Local test config | false | No explicit routes/custom_domains found |
| `wrangler.miniflare-aupc.toml` | Local test config | false | No explicit routes/custom_domains found |
| `wrangler.miniflare-key-registry.toml` | Local test config | false | No explicit routes/custom_domains found |

All six files declare `compatibility_flags = ["nodejs_compat"]`. None of these files declares `webcrypto_modern_algorithms`.

## 3. Security interpretation

### `workers_dev = true`

This setting permits a Worker to be addressed through its workers.dev hostname when that feature is enabled for the Cloudflare account and the Worker is deployed. It is not an authentication policy.

For the primary Worker, this deserves a deliberate exposure review because the Command Center and privileged operator surfaces are intended to remain private. The setting alone does not demonstrate an authorization bypass: route-level authentication, central request guards, Cloudflare Access, and account-level controls must be evaluated separately.

For staging, the configuration comment says a route guard limits exposed paths. That comment is not proof of the guard's deployed behavior or completeness.

### No explicit custom routes in the inspected files

Absence of Wrangler `routes` or `custom_domains` declarations means these files do not document a custom hostname mapping. It does not rule out Cloudflare dashboard-managed routes, DNS records, custom domains configured elsewhere, or other Workers.

### PQC transport

Neither `workers_dev` nor `webcrypto_modern_algorithms` tells us which TLS key-exchange group was negotiated. Actual PQC transport coverage must be measured from Cloudflare telemetry for the exact hostname and connection leg.

## 4. Recommended read-only verification sequence

Before changing any configuration, an authorized operator should:

1. In the Cloudflare dashboard, inventory deployed Workers and their actual workers.dev, route, and custom-domain settings.
2. Confirm whether the primary Worker and staging Worker are deployed and whether their workers.dev hostnames are enabled.
3. Inventory Cloudflare Access applications and policies protecting Command Center/operator paths; verify MFA and deny-by-default behavior.
4. Compare deployed route mappings against the intended internal-only Command Center boundary.
5. Review existing request telemetry and security logs for anonymous access attempts and unexpected hostnames.
6. For PQC, inspect `ClientTLSKeyExchangeGroup` telemetry by exact hostname and client cohort; do not infer it from Wrangler flags.
7. Record unavailable telemetry and unverified settings as **UNKNOWN**, not as secure or insecure.

This document does not perform those dashboard/account checks. No account configuration, DNS, Access policy, deployed Worker, secret, key, or traffic was inspected.

## 5. Decisions intentionally deferred

Do not change `workers_dev` to false as an automatic fix. First establish whether existing clients, tests, health checks, or integrations depend on the hostname and identify the supported private ingress path. Any change could disrupt existing operations and requires a separate impact review and explicit approval.

Do not enable strict PQC-only outbound requirements as a test. Unsupported origins may fail TLS handshakes and break Worker `fetch()` calls.

## 6. Non-regression constraints

- No code, runtime, tests, dependencies, secrets, keys, schemas, bindings, or Wrangler configuration changed.
- No Cloudflare account, DNS, Access, TLS, or Worker settings changed.
- No production or staging traffic was generated.
- No migrations, rewrites, deployments, or route changes.
- Existing Control Gate, SafetyInterlock, AUPC, Ed25519 verification, tenant boundaries, and authorization behavior remain untouched.

## 7. Evidence references

Static configuration sources:
- `wrangler.toml`
- `wrangler.staging.toml`
- `wrangler.registry.toml`
- `wrangler.miniflare.toml`
- `wrangler.miniflare-aupc.toml`
- `wrangler.miniflare-key-registry.toml`

Related ASTON documentation:
- `ASTON_CLOUDFLARE_PQC_TRANSPORT_BOUNDARY_ASSESSMENT_2026-12-08.md`
- `ASTON_Q3_INDEPENDENT_CRYPTOGRAPHIC_REVIEW_PACKAGE.md`

**Conclusion:** Static configuration confirms that the primary and staging Wrangler configurations allow workers.dev endpoints. This is an exposure-review item, not proof of a vulnerability. Verify deployed account settings and access controls before deciding whether any change is safe.
