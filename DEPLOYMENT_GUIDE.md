# ASTON OS 15.5 — Production Deployment & Health Check Guide

## Current production target

- Worker: `agente-os-15-5-hector-zapata`
- Production URL: `https://agente-os-15-5-hector-zapata.adminastonpay.workers.dev`
- Health endpoint: `GET /v1/engineering/health`
- Full endpoint URL: `https://agente-os-15-5-hector-zapata.adminastonpay.workers.dev/v1/engineering/health`

This guide documents validation only. It does not authorize a deployment, configuration change, migration, or modification of Cloudflare resources.

## Hito 1 — authenticated runtime Health Check

The endpoint is private and read-only. It requires an authenticated identity with the `admin` or `executor` role. The request must use the existing API credential as a Bearer token. Never commit, print, paste into logs, or expose the credential.

### Exact curl command

In Bash, enter the existing API key without echoing it and run:

```bash
read -rsp "ASTON API key: " API_KEY
printf '\n'
export API_KEY

curl --silent --show-error --include --fail-with-body \
  --request GET \
  --header "Authorization: Bearer ${API_KEY}" \
  "https://agente-os-15-5-hector-zapata.adminastonpay.workers.dev/v1/engineering/health"

unset API_KEY
```

Do not enable shell tracing (`set -x`) while handling credentials.

### Acceptance criteria

- **PASS:** HTTP `200`, response field `ok: true`, `status: "healthy"`, and `dependencies.d1.status: "healthy"`.
- **BLOCKED / NOT PASS:** HTTP `503`, `ok: false`, or status `unknown` / `unhealthy`. Do not advance to AUPC.
- **AUTHORIZATION ISSUE:** HTTP `401` or `403`. Verify the operator identity and existing credential assignment; do not weaken authorization or restore shared-key privileges to bypass the gate.

Record the timestamp, HTTP status, sanitized response, and trace/evidence identifiers. Redact credentials and any sensitive operational data before storing evidence.

## Probe scope and limitations

The current implementation executes only `SELECT 1 AS probe` against the Worker-bound D1 database. It returns HTTP 200 only when D1 returns the exact numeric value `1`; a missing binding or failed/unexpected query returns HTTP 503.

**This endpoint is D1-only.** It does not verify R2, Durable Objects, Queues, AI, Vectorize, or the complete Worker dependency graph. A successful response must not be described as proof that those services are healthy. Validate any additional dependency separately using an approved, read-only probe before claiming whole-platform readiness.

The endpoint is read-only and must remain restricted to privileged authenticated identities. Do not expose it publicly.

## Release gate — no Phase 2 / AUPC yet

Phase 2 (AUPC) remains **HOLD** until the production Health Check returns HTTP `200 OK` and the response meets all acceptance criteria above. A prior 503 caused by account/billing restrictions is not a code-level pass. After the account is restored, rerun the exact command and retain sanitized evidence.

No production deployment, Cloudflare configuration change, secret rotation, resource migration, or AUPC implementation is part of this Hito 1 validation.
