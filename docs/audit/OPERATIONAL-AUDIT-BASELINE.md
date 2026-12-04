# ASTON OS 15.5 — Operational Audit Baseline

**Audit baseline:** `7d2432516181678e3a57b35c534ce78e426049ed`  
**Branch:** `audit/aston-15-5-operational-baseline`  
**Scope:** read-only repository inspection and a proposed isolated test programme.  
**Status:** preliminary static audit; no local Miniflare execution is claimed by this document.

## 1. Safety and scope

This audit does not authorize or perform:
- production Worker deployment, production requests, secret changes, billing changes, or Cloudflare account mutations;
- remote D1 migrations, Durable Object namespace changes, binding changes, or staging deployment;
- changes to the request Rate Limiter or any weakening of Fail-Closed behavior;
- migration to another repository, environment, runtime, or architecture.

All runtime experiments must use disposable local state and isolated test fixtures. Any code correction must be a separate, minimal change with regression coverage and review.

## 2. Repository baseline observed

At the audit baseline:
- 439 repository files were enumerated from the recursive Git tree.
- 77 TypeScript source files under `src/`.
- 37 test files matching `tests/**/*.test.mts`.
- `package-lock.json` uses lockfileVersion 3 and records 136 package entries.
- Miniflare appears transitively at `5.20261201.0-beta`; its presence in the lockfile is not evidence that the project currently executes Miniflare tests.
- Wrangler production and isolated-staging configurations are present.
- Seven SQL migration files were enumerated across `migrations/` and `migrations-staging/`.

These counts are an inventory snapshot, not a quality or coverage score.

## 3. CI evidence observed

GitHub Actions push runs associated with this baseline reported:
- Cloudflare CI: success.
- Dependency Vulnerability Audit: success.
- ASTON Supply Chain Assurance: success.
- Secret Leak Scan: success.
- Scorecard supply-chain security: failure.

The Scorecard job log identifies the failure as a GitHub GraphQL permission error:
`Resource not accessible by integration` while listing commits. This is an integration permission limitation in that run, not evidence of a source-code vulnerability. It remains a failed check and should not be represented as passing.

Cloudflare CI success includes TypeScript checking, security/guardrail suites, and Wrangler dry-runs. A dry-run is not a live deployment or a runtime health proof.

## 4. Preliminary findings requiring validation

### F-01 — SAFETY backend and deployment parity
The checked-in Wrangler configuration declares the `SAFETY` binding to `SafetyInterlock` with SQLite storage. The class implementation accesses `state.storage.sql`. This supports the repository-level conclusion that SAFETY is designed for SQLite-backed Durable Objects. It does not prove that the deployed Worker has the same binding, migration history, namespace, plan, or runtime health.

**Required evidence:** compare active Worker service, deployed version/configuration, class migration history, binding name, and account resource status through read-only Cloudflare inspection.

### F-02 — Rate-limit guard precedes route dispatch
`checkRequestRateLimit` fails closed when `env.SAFETY` is missing, when the DO request fails, or when its response is not valid. The request guard is executed before route dispatch in the Worker entrypoint. Consequently, a failure there can prevent the engineering Health Check route from running.

**Required tests:** binding absent; DO throws; non-OK response; malformed JSON; 429; successful response; concurrent requests; ensure fail-closed behavior is preserved.

### F-03 — Health Check scope is narrow
The engineering Health Check performs a D1 probe. Its success cannot be interpreted as proof that SAFETY, other Durable Objects, R2, Queues, Vectorize, Workers AI, or external integrations are healthy.

**Required tests:** D1 success/failure and route behavior when the earlier request guard is unavailable. Preserve the existing endpoint contract unless separately approved.

### F-04 — Version-label mismatch
The package metadata identifies version `15.5.0`, while some runtime/profile identifiers observed in source and configuration use `21.6.3`. This may be intentional component/profile naming, but it requires an explicit versioning convention before any edit.

**Required evidence:** inspect all version references, release tags, deployment metadata, and changelog conventions. Do not normalize version labels as part of this audit.

### F-05 — Miniflare is not yet a verified test harness
The lockfile includes Miniflare transitively, but the current package scripts inspected do not expose a dedicated Miniflare integration-test command.

**Required work:** determine the compatible Miniflare/Wrangler versions and supported API from the installed dependency tree; implement a disposable local harness only after verifying the current package/runtime contracts. No dependency upgrade or package-lock change is authorized by this audit.

### F-06 — Staging workflow has side effects
The workflow named `ASTON OS isolated staging deploy` is manually triggered and contains remote D1 migration, staging deployment, and staging secret installation steps. It is not a harmless test command.

**Control:** do not dispatch this workflow during this audit. Use local-only tests and existing read-only CI evidence.

## 5. Audit and test programme

| Area | Minimum scenarios | Evidence required |
|---|---|---|
| Identity/auth | missing, invalid, expired credentials; role boundaries | test output, expected status |
| Tenant isolation | cross-tenant reads/writes, tenant from trusted identity only | negative tests |
| Request guard | missing SAFETY, DO exception, malformed response, 429, success | deterministic local DO fixtures |
| Control Gate | missing identity, incomplete identity, permit mismatch, expiry, replay | AI invocation count and rejection reason |
| SafetyInterlock | policy allow/deny, human approval, operator provenance, timeout | state transitions and audit evidence |
| Replay Guard | fresh, duplicate, expired, too-long token, concurrent duplicate claims | exactly one successful claim |
| D1/data | migrations on disposable local DB, tenant scoping, constraints | schema and test results |
| Audit integrity | append, tamper, chain verification, checkpoint unavailable | reproducible verification results |
| Observability | telemetry sink absent/throws; no PII or unbounded labels | captured logs and emitted datapoints |
| API/body handling | oversized declared/streamed body, malformed JSON, method/path boundaries | status and resource behavior |
| Dependencies/supply chain | npm audit, lock consistency, SBOM, secret scan | workflow artifacts and logs |
| Wrangler configuration | production/staging dry-run only | dry-run output; no deploy |

## 6. Execution gates

1. Freeze this baseline SHA and inventory test commands.
2. Run the existing test suite from a clean checkout with the lockfile and lifecycle scripts disabled.
3. Record all existing test results without changing source.
4. Build a local Miniflare harness only if the checked-in dependency/runtime combination supports it without upgrades.
5. Run the test matrix with isolated disposable state; never point local tests at production resources.
6. Report failures as reproducible findings with file/line references, severity, impact, and minimal remediation proposal.
7. Only after audit review, create separate correction PRs. No automatic fixes or merges.

## 7. Completion criteria

The audit is complete only when:
- all existing tests have recorded results;
- Miniflare compatibility and actual local execution are demonstrated, or a precise blocker is documented;
- each critical path has positive and negative tests;
- tenant isolation, Fail-Closed, anti-replay, and audit integrity have explicit evidence;
- CI failures are classified using their logs;
- no production/staging resources were mutated;
- residual risks and untested areas are explicitly listed.

## 8. Current status

**Completed:** repository tree inventory, selected source/config/workflow inspection, current-baseline CI run inspection, Scorecard failure log inspection.

**Not yet executed:** clean-checkout install, full existing test suite, Miniflare runtime simulation, adversarial/concurrency suite, deployed Cloudflare resource parity check.

**No code, configuration, dependencies, migrations, secrets, or deployed resources were changed by this audit baseline document.**
