# ASTON OS — HTTP Route Authorization Inventory
**Review date:** 2026-12-07  
**Source baseline:** `main` at `803b4152253d70fd865b7a13fbd3fd42371c3d82`  
**Scope:** Worker HTTP dispatch in `src/index.ts`, central policy in `src/security/mvsp-access.ts`, and imported route handlers.  
**Status:** source-derived inventory; not a runtime crawl or production endpoint scan.

## 1. Request pipeline

The Worker request path currently follows this order:

1. CORS `OPTIONS` preflight returns 204 immediately.
2. Normalize URL path and apply the staging-only route allowlist.
3. Offer `/v1/audit-target` to the dedicated staging audit handler.
4. Resolve identity, apply request rate limits, enforce body limits.
5. Call `authorizeApiRequest(req, path, identity)`; reject before ordinary route dispatch if denied.
6. Dispatch to route-specific handlers, which may apply additional role, tenant, approval, token, environment, or binding checks.

**Important exception:** `/v1/audit-target` is intentionally handled before the central API guard. It is not an unauthenticated public route: its handler requires staging profile, `AUDIT_ENABLED=true`, a configured 32+ character `AUDIT_SECRET`, matching `x-audit-token`, an SAFETY Durable Object claim, and an SAFETY policy preflight returning `allowed`. It then invokes chat with a constrained environment and one model-call budget. Keep this exception explicit and separately tested.

## 2. Central policy classification

The central guard implements these classes:

| Request class | Central decision |
|---|---|
| Explicit public GET/HEAD paths | Allow |
| Other GET/HEAD paths | Require a non-public verified identity |
| Explicit public POST paths | Allow |
| `POST /v1/access/policies` | Require `policy_admin` |
| Other POST/PUT/PATCH/DELETE paths | Require authenticated `admin` or `executor` |
| Invalid supplied credentials resolving to public identity | Reject with 401 |
| Other methods | Passed to route dispatch; route handlers must reject unsupported methods without side effects |

A central allow is not a replacement for handler-specific checks. Engineering endpoints, governed-agent approval, proof issuance, recovery delegation, tenant scoping, and safety workflows apply additional controls.

## 3. Explicit public allowlists

### Public GET/HEAD

- `/`
- `/health`
- `/v1/capabilities`
- `/v1/models`
- `/v1/voice/profiles`
- `/v1/risk/status`
- `/v1/defense/status`
- `/v1/infra/status`
- `/v1/economy/status`
- `/v1/provenance/status`
- `/v1/sovereign/status`
- `/v1/sovereign/tenant`
- `/v1/crypto/pq`
- `/v1/ai/routes`

### Public POST

- `/chat`, `/v1/chat`
- `/chat/stream`, `/v1/chat/stream`
- `/v1/solve`
- `/v1/tts`, `/v1/speech`, `/v1/voice`
- `/v1/risk/score`
- `/v1/defense/triage`
- `/v1/constitution/check`
- `/v1/economy/quote`
- `/v1/crypto/identity`, `/v1/crypto/sign`
- `/v1/validate`
- `/v1/proof/verify`

These are intentionally public at the central API boundary. Public status does not imply unlimited use; request rate/body limits and handler-level safeguards still apply. Chat and AI endpoints can incur usage cost and should retain explicit rate/budget controls.

## 4. Route-handler inventory

All route groups below are dispatched after the central authorization check, except the dedicated staging audit exception described above.

| Handler / module | Observed route surface | Additional control evidence to retain |
|---|---|---|
| Core Worker (`src/index.ts`) | health, capabilities, models, chat, chat stream, solve, TTS, speech, voice, voice profiles, validate, ETL ingest, recovery diagnose | Chat Control Gate; staging-only ETL; signed mission token, origin allowlist, actor/tenant/action/payload binding for recovery |
| Proof issue (`src/routes/proof.ts`) | `POST /v1/proof/issue` | Authenticated tenant identity; trusted proof source; actor/tenant/operation match; verified human approval when required; signing and receipt bindings |
| Proof verify (`src/routes/proof-verify.ts`) | `POST /v1/proof/verify` | Public verifier surface; validate input and fail closed when trust/timestamp dependencies unavailable |
| Engineering (`src/routes/engineering.ts`) | `GET /v1/engineering/overview` | admin/executor; read-only configuration snapshot |
| Engineering health (`src/routes/engineering-health.ts`) | `GET /v1/engineering/health` | admin/executor; read-only D1 probe |
| Engineering audit (`src/routes/engineering-audit.ts`) | `GET /v1/engineering/audit/verify` | admin/executor; tenant derived from identity; rejects tenant query override |
| Audit anchor (`src/routes/engineering-audit-anchor.ts`) | `POST /v1/audit/anchor/verify` | admin/executor; tenant derived from identity; bounded event count; external verifier response validation |
| Risk (`src/routes/risk.ts`) | score, assess/assessment, underwrite, envelope, envelopes/list, status | Central policy plus route-specific validation and risk-envelope governance |
| Infra (`src/routes/infra.ts`) | infra status, ledger decision, ledger decisions | Public status only; ledger routes pass central write/read boundary |
| Economy (`src/routes/economy.ts`) | reputation issue/list/get/event, certify, economy quote/status | Public quote/status only; other operations pass central boundary |
| Defense (`src/routes/defense.ts`) | ingest, triage, investigate, incidents, approve, status | Public triage/status only; incident mutation and approval pass central boundary and handler checks |
| Factory (`src/routes/factory.ts`) | generate, tools, dynamic factory GET, run, simulate | Central boundary plus route-specific execution/simulation controls |
| Sovereign (`src/routes/sovereign.ts`) | sovereign status/tenant, crypto PQ/identity/sign, sandbox exec, AI routes | Explicit public reads and crypto POST allowlist; sandbox execution requires central privileged write |
| V21 (`src/routes/v21.ts`) | RAG ingest/query, ontology types/objects/links/impact, graph neighbors/path, lineage, swarm plan, simulation, mission, safety evaluate, PII mask, audit, ETL enqueue, decide | Central boundary plus route-specific tenant isolation, safety, and workflow checks |
| Governed agents (`src/agents/governed.ts`) | agent plans create/list, plan read/approve/execute | Central boundary plus dedicated `agent_approver` for approval operations |

The table is an inventory of route families observed in source, not a promise that every possible dynamic subpath has been enumerated. Dynamic path patterns and all nested handler branches require periodic re-scan when route code changes.

## 5. Staging-only route surface

When `DEPLOY_PROFILE` contains `staging`, the route guard permits only:

- `/`, `/health`
- `/v1/engineering/health`
- `/v1/engineering/audit/verify`
- `/v1/audit-target`
- `/v1/audit/anchor/verify`
- `/v1/etl/ingest`
- `/v1/rag/ingest`, `/v1/rag/query`

ETL ingest additionally checks that the deployment profile is staging. Production routing is not changed by the staging allowlist.

## 6. Regression coverage added in this change

`tests/route-authorization-boundary.test.mts` checks that:
- The central API guard remains before ordinary route-handler dispatch.
- The staging audit endpoint remains the explicit pre-guard exception and retains its independent staging, secret, SAFETY, and policy gates.
- Public read/write routes remain explicit allowlists rather than wildcard grants.

The test is added to `npm run test:security`. It is a source-structure regression test, not a substitute for route-by-route integration tests or a deployed endpoint scan.

## 7. Follow-up assurance work

1. Add request-level tests for every route family and method, including dynamic subpaths.
2. Add handler-level role and tenant-isolation tests for all read and mutation endpoints.
3. Confirm OPTIONS preflight exposes no sensitive response data and keep CORS origin policy aligned with the intended public API model.
4. Review the staging audit's dedicated token lifecycle, rotation and operational ownership.
5. Review whether unsupported HTTP methods should be explicitly rejected centrally or remain handler-owned; preserve current behavior until compatibility is tested.
6. Re-run this inventory whenever route modules or the Worker dispatch pipeline change.

## 8. Safety boundary

This change is limited to a source-derived inventory and regression test. It does not change runtime authorization behavior, route availability, secrets, Cloudflare settings, production/staging resources, databases, Shopify themes, or deployment configuration. No merge or deployment is authorized by this document.


### 6.1 Role matrix and tenant-isolation evidence

The follow-up test `tests/authorization-role-matrix.test.mts` exercises anonymous, viewer, executor, admin, policy_admin, sensor, and API-key identities across private reads, ordinary POST/PUT/PATCH/DELETE writes, policy mutation, explicit public routes, invalid presented credentials, and role-composition boundaries.

Existing `tests/tenant-link-isolation.test.mts` continues to verify cross-tenant ontology link rejection and tenant-scoped impact results. `tests/auth-tenant.test.mts` verifies that missing or malformed tenant claims do not collapse distinct actors into a shared tenant.

These tests validate the central role decision and selected handler-level isolation cases; they are not a live endpoint crawl or a complete integration test of every route family. Remaining handler-level tenant coverage is still required for D1, RAG, audit, and governed-agent paths.


### 6.2 Governed-agent plan tenant isolation

`tests/agent-plan-tenant-isolation.test.mts` adds synthetic D1 coverage for:
- tenant-scoped plan listing;
- plan detail lookup when two tenants could present the same external plan identifier;
- rejection of cross-tenant approval and execution attempts before any write;
- empty/missing tenant scope returning no plan data.

This verifies the current `agent_plans` and `agent_actions` query boundaries using a recording D1 fake. It is not a test against a deployed D1 database or a complete proof of every governed-agent state transition.
