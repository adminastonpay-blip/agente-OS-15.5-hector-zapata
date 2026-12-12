# PROD-002 — isolated audit-only staging

## Scope
This profile creates a new Worker named `aston-os-21x-audit-only-staging`.
It does not repurpose the existing `aston-engineering-api-staging` Worker,
the legacy `wrangler.staging.toml` profile, or any production resource.

## Resource boundary
The profile binds only:
- Workers AI (`AI`);
- a Worker-specific SQLite Durable Object namespace for `SafetyInterlock`;
- the out-of-band `AUDIT_SECRET` Worker secret.

It intentionally has no D1, Queues, R2, Vectorize, Hyperdrive, session,
recovery workflow, or production Durable Object bindings. The new Worker
name creates a distinct namespace for its SafetyInterlock Durable Object.

## Route boundary
The profile identifier is `21.6.3-audit-only-staging`. Its allowlist is:
- `GET /`;
- `GET /health`;
- `POST /v1/audit-target` (requires the staging-only `AUDIT_SECRET`).

ETL, RAG, chat, engineering, recovery, and all other application routes are
blocked by the staging route guard. The legacy integration-staging allowlist
is retained for compatibility but is not used by this profile.

## Deployment gates
The dedicated workflow is manual-only and requires the exact input
`DEPLOY-AUDIT-STAGING`. Before deployment it requires:
- the Cloudflare token and account selector in GitHub Actions secrets;
- an `AUDIT_SECRET` of at least 32 characters;
- `npm run check`;
- the audit-only route-boundary regression test;
- `npm run test:security`;
- a Wrangler dry run using this config.

The workflow contains no D1 migration step and never references
`wrangler.toml` or `wrangler.staging.toml`. It deploys only the new Worker
and installs the audit secret on that Worker.

## Non-goals and deferred work
This is not the integration staging environment. Do not attach the shared
Preview queue, the production queue, production D1, or production storage.
A separate integration-staging profile must be designed only after the
embedding model dimensions, queue ownership/consumer contracts, D1 schema,
and resource isolation have been independently verified.

## Rollback
Rollback is limited to the new Worker deployment. It must not delete or
alter the existing Workers, D1 databases, queues, Durable Objects, secrets,
or production configuration. No rollback action is automated by this workflow.

## Current status
Configuration and workflow are proposed on a feature branch. No Cloudflare
resources have been created, no deployment has been run, and no existing
Worker or resource has been modified.
