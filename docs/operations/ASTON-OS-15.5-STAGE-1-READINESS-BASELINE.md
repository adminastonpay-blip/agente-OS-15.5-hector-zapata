# ASTON OS 15.5 — Stage 1 Operational Readiness Baseline

**Assessment date:** 2026-12-05  
**Repository:** `adminastonpay-blip/agente-OS-15.5-hector-zapata`  
**Reviewed branch:** `main`  
**Reviewed commit:** `07b096c60939dc7cb328d725217d20803af3af70`  
**Production Worker:** `agente-os-15-5-hector-zapata`

## Scope and safety

This is a read-only baseline for Stage 1 (stability, security, and operational continuity).

- No repository runtime code was changed.
- No dependencies, lockfiles, schemas, migrations, secrets, bindings, D1/DO resources, or deployments were changed.
- No production or staging data was written.
- No repository migration or Worker replacement is proposed.
- The active production Worker remains the existing `agente-os-15-5-hector-zapata`.
- Any future production binding or deployment change requires a separate explicit approval and a reviewed rollback plan.

## 1. Repository baseline

The latest `main` commit observed during this assessment is the merge of PR #115 (AUPC Phase 3 key-authority design), SHA `07b096c60939dc7cb328d725217d20803af3af70`.

The following CI workflows for that merge commit completed successfully:

| Workflow | Result |
|---|---|
| Secret Leak Scan | success |
| Scorecard supply-chain security | success |
| ASTON Supply Chain Assurance | success |
| Dependency Vulnerability Audit | success |
| Cloudflare CI | success |

These are GitHub CI results for the reviewed commit. They do not establish that the same code is deployed to production.

The root `package.json` exposes separate scripts for TypeScript checking, safety/security tests, AUPC proof tests, observability/health tests, and D1 schema/migration rehearsals. This assessment inspected the scripts but did not execute them in a local checkout.

## 2. AUPC implementation present in source

The reviewed source includes:

- `src/routes/proof.ts`: authenticated AUPC proof issuance. It requires an authoritative `AUPC_PROOF_SOURCE`, `AUPC_RECEIPTS`, signing configuration, and trusted operation evidence. Missing required dependencies fail closed.
- `src/core/aupc-verifier.ts`: independent verification orchestration with `VALID`, `INVALID`, and `INDETERMINATE` outcomes. It requires a trusted timestamp and an injected read-only resolver.
- `src/types.ts`: declares `AUPC_RECEIPTS`, `AUPC_PROOF_SOURCE`, and AUPC signing configuration in the Worker environment contract.
- `wrangler.toml`: declares the `AUPC_RECEIPTS` SQLite Durable Object binding and class for production configuration and Preview configuration.

The repository configuration is not proof that the live Worker has received those bindings.

## 3. Live Cloudflare observation

A read-only Cloudflare API inspection of the existing production Worker returned:

- Latest observed deployment: `9b1e3003-245a-4e0b-8ad7-b0c70638a4df`.
- Deployment timestamp: `2026-12-04T17:43:53.359821Z`.
- Active version: `db1fa564-9d1f-4f04-b70a-f2de25cb04ae`, serving 100%.
- The live binding list included the existing DB, queues, AI, workflows, and previously established Durable Objects.
- The live binding list did **not** include `AUPC_RECEIPTS`.
- The live binding list did **not** include `AUPC_PROOF_SOURCE`.

The observed production deployment predates the December 5 merge of PR #114 (durable AUPC receipt persistence) and PR #115 (key-authority design). Therefore the merged source and current production runtime are not yet demonstrated to be at the same AUPC capability level.

The Cloudflare settings response did not expose an `AUPC_SIGNING_KEY_PKCS8_B64URL` binding. Secret values were not requested or inspected. The presence and correct configuration of signing material must be verified through the authorized secret-management workflow, without copying secrets into chat or source control.

## 4. Health-check boundary

The repository route `GET /v1/engineering/health` is a private, privileged, read-only D1 probe. It executes `SELECT 1` and returns a short-lived SHA-256 evidence fingerprint.

It is not a complete platform health check. In particular, it does not establish AUPC receipt-store availability, proof-source availability, signing-key readiness, independent timestamp verification, or end-to-end issuance and verification.

An authenticated production request and its response have not been captured as part of this read-only assessment.

## 5. Stage 1 blockers and safe order of work

| Priority | Item | Required evidence | Safety boundary |
|---|---|---|---|
| P0 | Reconcile production runtime with reviewed source | Confirm intended release commit and exact live bindings | No deployment or binding changes without explicit approval |
| P0 | AUPC runtime prerequisites | Verify receipt DO, authoritative proof-source service binding, and signing configuration | Never expose secret values; no production mutation during verification |
| P0 | Authenticated health baseline | Capture status and trace from the private engineering health route | GET only; use authorized identity outside chat |
| P1 | Re-run local acceptance suite against reviewed commit | Typecheck, safety/security, AUPC proof, health/observability, Miniflare restart and tenant-isolation tests | Local/CI only |
| P1 | Deployment/rollback runbook | Version pin, preflight, approval, rollback trigger and evidence | Documentation only until approved |
| P1 | Observability baseline | Confirm useful operational telemetry and alert coverage | Read-only inspection first |
| P2 | Independent security review | Threat model, tenant isolation, auth boundaries, key lifecycle, evidence integrity | No public claims of certification before assessment |

## 6. Explicit release gates

Do not describe AUPC durable issuance or independent verification as production-ready until all applicable gates are evidenced:

1. The intended Worker version is deployed and its deployment identity is recorded.
2. Required production bindings and signing configuration are verified without exposing secret material.
3. The authoritative proof source is authenticated and fails closed.
4. Receipt persistence survives Durable Object restart and enforces tenant isolation and idempotency.
5. Issuance and independent verification are exercised end-to-end against the deployed environment.
6. Unknown keys, unavailable timestamp evidence, revocation ambiguity, and dependency outages produce safe outcomes.
7. The authenticated health check and operational alerts are reviewed.
8. A rollback procedure is approved and tested in a non-production rehearsal.

## Current assessment

**Repository CI:** green for the five workflows listed above on the reviewed merge commit.  
**AUPC source implementation:** present in `main`.  
**AUPC durable persistence in active production Worker:** not verified; the observed live binding list lacks `AUPC_RECEIPTS`.  
**End-to-end production readiness:** not established.  
**Production changes performed:** none.

The immediate next step is a controlled, read-only production readiness verification followed by a proposed, separately approved deployment plan. Do not apply D1 migrations or change the production Worker as part of this baseline.
