# ASTON OS 15.5 — Production Closure Gap Register

**Document ID:** ASTON-PROD-GAPS-001  
**Version:** 1.0.0  
**Baseline date:** 2026-12-11  
**Status:** OPEN — audit-derived working register; all findings require revalidation before closure  
**Owner:** ASTON Engineering / project owner  
**Repository:** Private; default branch `main`  
**Scope:** Production-readiness closure for the existing ASTON OS 15.5 system  
**Change boundary:** Documentation only. This register does not authorize runtime, infrastructure, credential, database, deployment, merge, or destructive changes.

## 1. Executive decision

**Production closure: NO-GO (as of the baseline date).**

The audit identified unresolved or unverified discrepancies between repository configuration, live Cloudflare resources, deployed runtime state, CI governance, and cryptographic issuance/verification contracts. A successful health response or successful CI workflow is useful evidence, but neither independently establishes production readiness.

This register is a work-control document, not a claim that every finding has been independently reproduced after the audit. Before acting on any item, refresh the relevant live evidence and record the timestamp, resource, command/API view, and result.

## 2. Non-negotiable controls

1. Preserve the existing private repository and current ASTON OS 15.5 implementation. No migration or replacement project.
2. Do not remove, reset, rewrite, or regress functioning code or previously accepted milestones.
3. No production deploy, live binding change, D1 migration/write, secret rotation/revocation, key rotation, resource deletion, PR merge, or irreversible operation without explicit approval for that specific action.
4. Work sequentially: evidence → isolated change → automated tests → independent verification → approval → controlled release.
5. Treat missing, stale, contradictory, or unavailable evidence as **UNKNOWN / NOT VERIFIED**, never as healthy.
6. Preserve fail-closed behavior. Prefer **INDETERMINATE** over an unsupported **VALID** result.
7. Do not begin pilots, commercial rollout, investor launch materials, or ASTON Q-Lock until production closure is accepted.
8. Do not put secret values, private keys, tokens, or sensitive account data in this document, issues, logs, or PR descriptions.

## 3. Priority definitions

- **P0 — Production blocker:** credible risk to credential security, environment isolation, data integrity, or core production execution. Must be resolved or formally shown not applicable before go-live.
- **P1 — Required assurance:** security, cryptographic trust, recoverability, observability, or governance evidence required for a defensible production acceptance.
- **P2 — Operational completion:** documentation, compliance, and operational maturity items that must be completed or explicitly risk-accepted before the applicable launch scope.

## 4. Master register

| ID | Priority | Area | Baseline finding / evidence (2026-12-11) | Required outcome / acceptance criteria | Status |
|---|---|---|---|---|---|
| PROD-001 | P0 | Runtime credentials | Live Worker settings showed `API_KEY` as `plain_text`; `SENSOR_API_KEY` was absent. This conflicts with earlier dashboard confirmations. The live settings response exposed a credential value to the audit process; value is intentionally not recorded here. | Verify credential bindings by **type and presence only** in the intended Worker/environment; install independent secret values through the Cloudflare secret interface; prove Bearer admin auth and sensor header auth with positive and negative tests; confirm separation from `PAYMENT_API_KEY` and `AUDIT_SECRET`; only then plan any old-key revocation with explicit approval. Never paste values into chat or docs. | OPEN — critical contradiction; rotation not confirmed |
| PROD-002 | P0 | Staging / production isolation | Deployed staging Worker `aston-engineering-api-staging` was observed bound to the same D1 database ID as production. The tracked `wrangler.staging.toml` declares a different staging Worker name and a dedicated staging D1 ID. | Reconcile deployed staging identity with source configuration. Prove staging DB, queues, Vectorize, DO namespaces, secrets, and routes are isolated from production. Run a non-destructive isolation test before any staging write/integration test. No staging writes against the shared production DB. | OPEN — critical |
| PROD-003 | P0 | D1 schema / environment drift | Audit observed only two tables in production D1 Studio versus 21 in the dedicated staging D1 Studio; production binding name in `wrangler.toml` also differs from Cloudflare resource display name. Basic `SELECT 1` health is not schema readiness. | Produce a schema inventory for each environment; map migrations to expected tables/indexes; identify authoritative migration history; reconcile drift without destructive reset; validate migration plan on isolated staging; obtain explicit approval before production D1 writes/migrations. | OPEN — schema parity unproven |
| PROD-004 | P0 | Production resource bindings | Live production Worker diagram did not show several source/config-required resources, including Vectorize and selected journal/archive/AUPC/issuer-identity resources. Previous health evidence reported Vectorize and journal unavailable. | Create a binding-to-code dependency matrix. For every required resource, verify account resource, binding name, permissions, namespace/index/bucket identity, and live read/write test appropriate to the resource. Mark optional resources explicitly and prove graceful fail-closed behavior where absent. No live binding changes without approval. | OPEN — partial runtime capability |
| PROD-005 | P0 | Deployed artifact traceability | Active production Worker deployment observed as created 2026-12-04; repository `main` had later commits as of the audit. Exact deployed source commit/artifact mapping was not established. | Establish immutable mapping: repository commit → build workflow/run → artifact digest/provenance → deployment version ID → traffic allocation. Confirm deployed source is the approved release commit and record rollback target. Do not deploy as part of this evidence-gathering step. | OPEN — source-to-runtime chain missing |
| PROD-006 | P0 | CI preview configuration | PR #270 checks all failed; Workers Builds check reported preview creation failure because configured Worker script name did not exist in the account. The check referenced `agente-os-15-5`, while the observed production Worker name differs. This mismatch is confirmed; it is not proven to explain every failing check. | Reconcile CI preview script naming and environment mapping with actual intended Worker resources; run a non-production PR validation; retrieve and classify every failed check log; require green mandatory checks before merge. Do not modify production Worker names to satisfy CI. | OPEN — CI preview blocker |
| PROD-007 | P0 | Branch governance | `main` API inspection reported branch protection as disabled; branch protection endpoint did not provide a verifiable policy. | Configure and independently verify required status checks, review rules, stale approval dismissal, restricted force-push/deletion, and admin bypass policy appropriate to the private repo. Preserve emergency access under documented controls. | OPEN — enforcement unverified |
| PROD-008 | P1 | Durable signer / Decision Certificates | Audit identified a contract mismatch between ML-DSA signing paths and Ed25519 verifier acceptance, plus incomplete durable issuer/key identity linkage. A persistence error path may allow a certificate result without confirmed durable persistence. | Define one explicit versioned signing/verification contract; stable `issuer_id` and `key_id`; persist-before-issue; fail closed on persistence/KMS errors; independent verifier tests for valid, altered, unknown, revoked, expired, and unsupported algorithms; no silent downgrade. | OPEN — trust contract incomplete |
| PROD-009 | P1 | KMS / Q0.5 trust fabric | AWS KMS use was authorized previously, but live production KMS custody/integration was not demonstrated. Q0.5 identity lifecycle code exists in main, but live issuer-identity binding was not observed. | Verify KMS key ownership, policies, signing operation, audit trail, rotation/revocation, recovery and least privilege without exposing key material. Prove issuer identity persistence and trust-bundle distribution end to end. Unit tests alone are insufficient. | OPEN — live integration unverified |
| PROD-010 | P1 | AUPC production path | Prior AUPC adversarial and OTS/Bitcoin regtest milestones are documented, but current live production receipt/proof/identity resource bindings were not all observed. | Prove production issuance, durable receipt storage, proof retrieval, independent verification, key lifecycle and fail-closed behavior using approved production-safe test vectors. Verify all required bindings before declaring AUPC operational. | OPEN — historical tests do not prove live path |
| PROD-011 | P1 | Vector/RAG and ETL | Production Vectorize binding was absent in live binding inventory; code paths for ETL/RAG depend on DB and Vectorize. | Verify index existence, dimensions/model compatibility, binding, ingestion producer/consumer, retries, idempotency, dead-letter handling, retrieval quality and tenant isolation in isolated staging; then obtain approval for production enablement. | OPEN — end-to-end not proven |
| PROD-012 | P1 | Queue / workflow durability | Queue consumers and workflow declarations exist, but end-to-end producer/consumer, retry, DLQ, recovery, and replay evidence was incomplete. JOURNAL binding was not observed in live production. | Test each production-relevant queue and workflow in isolated staging: enqueue, consume, retry, poison message/DLQ, idempotency, lease expiry, worker recovery, cancellation, audit trail and replay. Verify journal persistence where required. | OPEN — integration evidence incomplete |
| PROD-013 | P1 | Backup / archive / disaster recovery | R2 account/resource inventory could not be verified through the available API path (Cloudflare returned feature/account error); no verified backup/restore drill, retention, RPO or RTO evidence was available. | Confirm archive resource availability and permissions; define backup scope, encryption, retention, immutability and restore ownership; execute a documented restore drill in a safe environment; measure and approve RPO/RTO. | OPEN — recovery unproven |
| PROD-014 | P1 | Observability | Logs were enabled, but tracing and observability settings were disabled in the observed production configuration; Analytics Engine binding existed but successful writes/queries were not proven. | Demonstrate correlated structured logs, traces, metrics, alert delivery, retention, access controls and dashboard freshness. Verify Analytics Engine write/query with evidence; ensure sensitive values are redacted. | OPEN — partial |
| PROD-015 | P1 | Security test coverage | A previous security test failure involved issuer identity history authorization: expected 403 but operation was allowed. PR #268 was reported merged as a fix; current main test and runtime behavior must be revalidated. | Run complete current security suite on main; specifically prove role matrix, tenant isolation, issuer-history access, sensor/admin/payment key separation, route boundaries and fail-closed AUPC paths. Preserve test output and commit SHA. | OPEN — revalidation required |
| PROD-016 | P1 | Supply-chain assurance | Supply Chain Assurance workflow succeeded with dependency audit, SBOM, signed provenance and independent verification. Project docs still indicate SLSA Build Level 3 is not achieved; scheduled OTS external anchor run failed and cause was not established. | Preserve successful evidence; establish actual achieved SLSA level from verifier output; resolve scheduled anchor failure from logs; do not claim SLSA L3 unless independently verified. Verify provenance subject matches deployed artifact. | OPEN — partial evidence |
| PROD-017 | P1 | Security assurance / independent test | No completed independent penetration test evidence was established in this audit. | Scope and complete an independent security assessment of external attack surface, authn/authz, tenant boundaries, secrets, data flows and operational controls; triage findings; retest fixes; retain signed report and remediation evidence. | OPEN — external assessment pending |
| PROD-018 | P2 | Incident response | Runbook exists, but named responders/contact paths and a completed tabletop exercise were not verified. | Define on-call roles, escalation paths, severity matrix, evidence preservation, communications, recovery authority and conduct a tabletop exercise with tracked actions. | OPEN |
| PROD-019 | P2 | Privacy / data governance | Data inventory, retention, privacy/DPA and legal/compliance artifacts were incomplete or not verified as final. | Complete data-flow and data-classification inventory, retention/deletion schedule, processor/subprocessor register, DPA/privacy notices and jurisdictional review for the actual launch scope. | OPEN |
| PROD-020 | P2 | Security disclosure / ownership | Safe-harbor/security contact details and some ownership metadata were incomplete or unverified. | Publish an appropriate security reporting channel and safe-harbor policy; assign owners to critical systems and controls; verify contact reachability. | OPEN |
| PROD-021 | P2 | Documentation consistency | Some assurance documentation was stale or contradicted repository evidence (e.g. LICENSE and package-lock presence). | Reconcile assurance documents against repository and live evidence; include version, date, owner, status, evidence link, limitations and acceptance criteria. No unsupported compliance or certification claims. | OPEN |

## 5. Recommended execution sequence

Work one gate at a time. The sequence below is a dependency order, not authorization to make live changes.

### Gate A — Identity and environment safety
1. PROD-001 credential state reconciliation (read-only verification first).
2. PROD-002 staging/production isolation.
3. PROD-003 D1 schema and migration inventory.
4. PROD-004 resource/binding dependency matrix.

**Exit criteria:** no unresolved credential-type contradiction; staging demonstrably isolated; database schema/migration state understood; all required resources classified as present, absent, or intentionally optional.

### Gate B — Release and CI integrity
5. PROD-005 deployed artifact traceability.
6. PROD-006 CI preview configuration.
7. PROD-007 branch governance.

**Exit criteria:** exact deployed source mapping; PR validation succeeds in the intended isolated environment; required branch checks are enforced.

### Gate C — Trust and execution correctness
8. PROD-008 durable signer and certificate contract.
9. PROD-009 KMS and Q0.5 integration.
10. PROD-010 AUPC live path.
11. PROD-011 ETL/RAG.
12. PROD-012 queues and workflows.
13. PROD-015 complete security regression suite.

**Exit criteria:** issuance and execution are durable, independently verifiable, tenant-safe, and fail closed; required asynchronous paths pass integration tests.

### Gate D — Recoverability and assurance
14. PROD-013 backup/restore and RPO/RTO.
15. PROD-014 observability.
16. PROD-016 supply-chain assurance.
17. PROD-017 independent security assessment.

**Exit criteria:** operations can detect, investigate, restore and independently verify the deployed system; unresolved risks are explicitly accepted or closed.

### Gate E — Operational/legal acceptance
18. PROD-018 incident response.
19. PROD-019 privacy/data governance.
20. PROD-020 disclosure and ownership.
21. PROD-021 documentation consistency.

**Exit criteria:** named operational ownership, tested response process, complete launch-scope legal/privacy documentation, and evidence-backed claims.

## 6. Evidence record template

For each register item, append an evidence entry; do not replace historical evidence.

- **Finding ID:**
- **Verification date/time (UTC):**
- **Environment/resource:**
- **Repository commit / deployment version:**
- **Evidence source:** (workflow run, test output, Cloudflare resource view, signed report, etc.)
- **Observed result:**
- **Limitations / unresolved questions:**
- **Change performed:** (none unless explicitly approved)
- **Test and independent verification:**
- **Reviewer / approver:**
- **Acceptance decision:** OPEN / BLOCKED / VERIFIED / RISK-ACCEPTED
- **Evidence links:**

## 7. Production acceptance rule

ASTON OS 15.5 remains **NO-GO** until all P0 items are VERIFIED, all P1 items are VERIFIED or explicitly risk-accepted by the project owner with documented compensating controls, and P2 items required for the intended launch scope are complete. A risk acceptance cannot override a known credential exposure, unsafe environment sharing, failed authorization boundary, or missing data-integrity control.

Final release requires a separate production-readiness review tied to an immutable commit and artifact digest, explicit approval, deployment evidence, post-deployment verification, and a tested rollback path.

## 8. Audit limitations

This register reflects a read-only engineering audit snapshot dated 2026-12-11. It is not a line-by-line certification, formal penetration test, legal opinion, or proof that every issue remains unchanged at the time of execution. Some Cloudflare API surfaces were unavailable or inconsistent; those findings remain unverified rather than being inferred. Re-check current state before taking action.

## 9. Change history

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-11 | Initial master register created from the read-only production-readiness audit. |


## 10. Verification addendum — Gate A (2026-12-11)

**Verification timestamp:** 2026-12-11 11:44–11:45 UTC  
**Method:** Cloudflare API read-only inspection and read-only D1 SQL against `sqlite_master`.  
**No changes:** no secret values were returned in the report; no bindings, secrets, databases, deployments, or Worker settings were changed.

### PROD-001 — credential binding state reconfirmed

Production Worker settings showed:
- `API_KEY`: binding type `plain_text` (not a secret binding).
- `SENSOR_API_KEY`: absent from the Worker bindings and absent from the Worker secret-name inventory.
- `AUDIT_SECRET`: `secret_text`; present in the secret-name inventory.

Only binding names and types were retained. No credential values are recorded. This confirms that credential rotation is **not verified**. Do not revoke or replace credentials until the intended new secret bindings are installed and authentication is validated with positive and negative tests under an explicitly approved change.

### PROD-002 — staging isolation reconfirmed

The deployed staging Worker `aston-engineering-api-staging` is still bound to the production D1 UUID `04ef0fcc-cf13-494c-8752-a300d6e6fe90`. The tracked `wrangler.staging.toml` declares a different Worker name and the dedicated staging D1 UUID `457d72d6-388b-4dad-bdd0-b32d3e905e00`. Staging must not be used for write/integration tests until the deployed/source mismatch and shared DB binding are resolved.

### PROD-003 — D1 schema inventory from direct SQL

A read-only query of `sqlite_master` returned:
- Production D1 (`db1`, UUID `04ef0fcc-cf13-494c-8752-a300d6e6fe90`): two ASTON application tables, `aston_engineering_audit` and `aston_engineering_tasks`, plus Cloudflare internal `_cf_KV`.
- Dedicated staging D1 (`aston-rag-staging-db`, UUID `457d72d6-388b-4dad-bdd0-b32d3e905e00`): 21 application tables, plus Cloudflare/internal SQLite tables.

The D1 list API reported `num_tables: 0` for both databases, which contradicts the direct SQL inventory. Treat the list API table count as unreliable for this account snapshot; use direct read-only SQL/schema evidence for the inventory. No rows from application data tables were queried.

### PROD-003 — migration/source-of-truth reconciliation

Read-only repository inspection on `main` found:
- Root `schema.sql` defines the canonical ASTON application schema (21 application tables).
- `migrations-staging/0001_staging_baseline.sql` bootstraps that broad staging schema as a separate baseline.
- The production `migrations/` directory contains six incremental migrations (agent approvals, tenant-scoped links, document/RAG base+tenant+status, and lineage tenant isolation); it does not contain an equivalent initial baseline migration for the full canonical schema.
- `wrangler.staging.toml` points the dedicated staging Worker at `migrations-staging`; `wrangler.toml` production D1 binding does not explicitly declare a separate migration directory, while the preview D1 points at `migrations`.

This source/config layout is consistent with the observed schema divergence but does not by itself prove which migrations were historically applied. Production D1 currently has only the two engineering-specific application tables observed above, and the canonical schema tables are absent. Applying the existing incremental migrations directly to production could fail or create a partial schema because some migrations alter tables that are not present. **Do not apply `schema.sql`, staging baseline, or any migration to production** until an authoritative migration plan is reconstructed and validated on a truly isolated staging database with data-preservation checks.

### PROD-004 — current production resource inventory

The live production Worker diagram confirms its currently deployed D1 binding and Durable Object/workflow/queue connections. The live binding inventory does not show Vectorize, Journal, R2 archive, AUPC proof/receipt resources, or the sovereign issuer identity namespace. The repository declares some of these in source or staging/preview configuration, but that is not evidence of a live production binding.

### Gate A disposition

- **PROD-001:** BLOCKED — credential binding types/presence fail the required state.
- **PROD-002:** BLOCKED — staging shares the production database.
- **PROD-003:** BLOCKED — canonical schema and deployed production D1 diverge; migration history and target database purpose must be resolved before any writes.
- **PROD-004:** BLOCKED / PARTIAL — live resource dependencies are not all provisioned or verified.

### Next safe action

Continue read-only reconciliation of the expected production D1 purpose, migration history, and the exact deployed staging Worker configuration. Do not write to either database, alter secrets, change bindings, or deploy as part of this gate.


## 11. Verification addendum — Gate A D1 dependency mapping (2026-12-11)

**Method:** read-only GitHub source inspection on `main`, read-only Cloudflare D1 Studio query, and static comparison of SQL declarations/references. No code, bindings, secrets, deployments, or databases were changed.

### Canonical schema vs runtime dependencies

Root `schema.sql` declares 21 application tables:

`documents`, `messages`, `object_types`, `objects`, `links`, `lineage_events`, `swarm_tasks`, `simulations`, `audit_log`, `extraction_certificates`, `object_type_versions`, `data_contracts`, `quarantine_objects`, `access_policies`, `access_decisions`, `decisions`, `decision_evidence`, `decision_feedback`, `agent_plans`, `agent_actions`, and `agent_plan_approvals`.

Static source inspection confirms these D1 dependencies:

| Module | Observed D1 tables / operations |
|---|---|
| `src/routes/v21.ts` | `documents` (insert/update for RAG), `audit_log` (audit persistence); ontology paths also require D1 and GRAPH. |
| `src/lineage.ts` | `lineage_events` (insert and tenant-scoped select). |
| `src/decisions/decisions.ts` | `decisions`, `decision_evidence`, `decision_feedback` (create/read/update). |
| `src/agents/governed.ts` | `agent_plans`, `agent_actions`, `agent_plan_approvals` (plan/action lifecycle and persisted single-use approvals). |
| `src/etl.ts` | `documents` (insert/replace and stale-record selection). |
| `src/provenance/certificate.ts` | `decision_certificates` (insert/replace and read); this table is **not** declared in root `schema.sql` or the six production migration files inspected. |
| `src/routes/engineering-audit.ts` | Performs audit-chain verification through its imported audit-chain implementation; direct table names were not established from this route file alone. |

The above is a verified subset of code dependencies, not a claim that every D1 call in the repository has been exhaustively enumerated.

### Migration history and compatibility finding

A read-only query against production D1 for `d1_migrations` failed with `no such table: d1_migrations`. Therefore, the standard migration ledger is not available in this database snapshot; historical migration application state remains **UNKNOWN**. The absence of this table does not establish that no migration has ever been applied.

A further static compatibility risk was identified: the canonical `schema.sql` already declares tenant-aware `links`, tenant-aware `lineage_events`, and tenant/index-status columns on `documents`; production incremental migrations separately attempt to add some of those same columns. Applying the full canonical baseline and then those incremental migrations in sequence could encounter duplicate-column failures. The actual safe ordering cannot be inferred from filenames alone.

### PROD-003 conclusion and acceptance conditions

The live production D1 inventory (two application tables) is insufficient for the verified runtime dependencies above. The dedicated staging D1 has a broad 21-table application schema, but deployed staging isolation is separately blocked by PROD-002. The repository does not currently establish whether production D1 is intended to be a complete application database or an engineering-only database with other persistence paths elsewhere.

Before any production schema change, require all of the following:
1. Architecture owner confirms the intended production persistence boundary for each module and whether a single D1 or multiple isolated D1 databases are intended.
2. Reconstruct the actual production schema state from direct `sqlite_master` inspection and available deployment/migration artifacts; do not infer history from missing `d1_migrations`.
3. Produce a deterministic, versioned migration plan that accounts for the canonical baseline, incremental migrations, `decision_certificates`, existing data, indexes, and rollback/restore strategy.
4. Validate that exact plan on a genuinely isolated staging Worker and D1 (not the currently shared deployed staging Worker), including schema assertions and module-level integration tests.
5. Obtain explicit approval before any production D1 write or migration.

**Disposition:** PROD-003 remains **BLOCKED**. No migration or D1 write is authorized by this evidence addendum.

| Version | Date | Change |
|---|---|---|
| 1.0.1 | 2026-12-11 | Added source-to-table dependency mapping, missing `decision_certificates` schema declaration, absent production `d1_migrations` ledger observation, and migration compatibility risk. |


## 12. Verification addendum — PROD-004 live infrastructure dependency matrix (2026-12-11)

**Live verification:** Cloudflare Worker architecture/binding inventory refreshed at 2026-12-11 12:01:58 UTC. Deployed Worker: `agente-os-15-5-hector-zapata`. Deployment version `db1fa564-9d1f-4f04-b70a-f2de25cb04ae` at 100% traffic. This is a read-only inventory; no settings or resources changed.

### Binding matrix: code contract vs deployed production

The matrix combines `src/types.ts`, `wrangler.toml`, and the complete deployed resource-binding inventory. “Absent” means the binding was not present in the live inventory at the verification timestamp; it does not prove that the underlying resource does not exist elsewhere in the account.

| Binding / resource | Code purpose / dependency | Declared in production config | Live production | Classification / disposition |
|---|---|---|---|---|
| `AI` | AI inference; chat routes return 503 if missing | Yes | Present | Required for AI/chat features; verify model calls separately. |
| `DB` | D1 persistence used by RAG, audit, lineage, decisions, governed plans, ETL and certificates | Yes | Present, but schema is insufficient (PROD-003) | Critical blocker; binding presence is not schema readiness. |
| `ETL_QUEUE` | Queue producer for ETL | Yes | Present | Required for async ETL path; end-to-end consumer/retry/DLQ behavior still unverified. |
| `SESSION` | Session memory | Yes | Present | Feature resource; validate persistence/isolation separately. |
| `GRAPH` | Graph/ontology operations | Yes | Present | Required by graph/ontology routes; integration not yet proven. |
| `SUPERVISOR`, `AGENT`, `SIMULATION`, `MISSION` | Supervisor, agent, simulation and mission Durable Object functions | Yes | Present | Feature-critical; need path-level integration evidence. |
| `SAFETY` | SafetyInterlock | Yes | Present | Critical control path; presence alone does not prove enforcement. |
| `REPLAY_GUARD` | Tenant-partitioned replay protection | Yes | Present | Security-critical; validate live replay rejection. |
| `AUPC_RECEIPTS` | Durable AUPC receipt store; code comment says absence fails issuance closed | Yes | **Absent** | P0/P1 trust-path blocker; issuance must remain fail-closed. |
| `SOVEREIGN_ISSUER_IDENTITIES` | Sovereign issuer identity lifecycle ledger | Yes | **Absent** | Trust-fabric blocker; do not claim live durable issuer lifecycle. |
| `RECOVERY_WORKFLOW` | Authenticated recovery workflow entrypoint | Yes | Present | Required only for recovery route; signed token and origin restrictions still need integration tests. |
| `OBSERVABILITY` | Analytics Engine sink | Yes | Present | Resource present; data ingestion, dashboards and alerting not proven. |
| `VECTORIZE` | Vector search for RAG | Commented out in production config | **Absent** | RAG vector retrieval unavailable in production until provisioned and explicitly approved. |
| `JOURNAL` | R2 journal persistence | Not declared in production config | **Absent** | Required only if journal persistence is in intended production scope; classify and implement fail-closed behavior before relying on it. |
| `AUDIT_ARCHIVE` | Object-locked R2 audit checkpoint / OTS archive | Not declared in production config | **Absent** | Required for the external audit archive path; archive/anchoring cannot be considered production-ready. |
| `OTS_VERIFIER` | Service binding for OpenTimestamps proof verification | Not declared in production config | **Absent** | Required for independent OTS proof verification path; not live. |
| `AUPC_PROOF_SOURCE` | Authoritative operation/evidence resolver for AUPC | Not declared in production config | **Absent** | Required for that independent verification flow; not live. |
| `AUPC_TRUST_REGISTRY` | Independent public-key registry resolver | Not declared in production config | **Absent** | Required for independent AUPC key resolution; not live. |
| `AUPC_TIMESTAMP_VERIFIER` | Independent cryptographic timestamp/transparency verifier | Not declared in production config | **Absent** | Required for independent AUPC timestamp validation; not live. |
| `DECISION_CERTIFICATE_SIGNER` | Private KMS/HSM-backed DC-1 signing service | Not declared in production config | **Absent** | Critical signer dependency; no live external KMS/HSM signer demonstrated. |
| `DECISION_CERTIFICATE_ARCHIVE` | Dedicated R2 archive required before DC-1 issuance release | Not declared in production config | **Absent** | Issuance release blocker; must not bypass archive requirement. |
| `MISSIONS` | Optional queue binding for mission processing | Not declared in production config | No binding by this name | Intended use and producer/consumer contract need clarification. |
| `HYPERDRIVE` | Optional database connectivity resource | Not declared in production config | Absent | No dependency established in reviewed production path; likely optional/not in scope unless code usage proves otherwise. |

### Additional live topology drift

The live Worker diagram also reports incoming queue triggers for `aston-global-queue-preview`, `aston-cola`, `aston-missions-queue`, and `aston-intent-queue`, alongside the production `aston-global-queue`. Only `ETL_QUEUE` is explicitly declared as an outgoing producer in the reviewed production `wrangler.toml`; the other incoming relationships are not explained by that file. In particular, a production Worker receiving the preview queue is an environment-boundary concern and must be traced to the exact consumer/trigger configuration before any queue message is sent. No queue was triggered or modified during this audit.

The live diagram reports logs enabled and traces disabled. The `OBSERVABILITY` binding being present does not establish that Analytics Engine writes, trace collection, alert delivery, or operational dashboards work.

### PROD-004 disposition

**BLOCKED / PARTIAL.** Core runtime bindings are present, but key trust, archive, RAG and independent verification resources are absent. There is also unexplained queue topology drift, including a preview queue connected to the production Worker. No resource provisioning, binding change, queue message, deployment, or secret update was performed.

### Required next actions (read-only before any change)

1. Trace the incoming queue consumers and producer configuration for all four incoming queues, especially `aston-global-queue-preview`; identify the exact deployed configuration that attaches them to production.
2. Trace source call sites and fail-closed behavior for every absent binding; distinguish endpoints that must return unavailable from endpoints that must reject issuance/execution.
3. Confirm intended production feature scope and whether absent resources are intentionally deferred or represent incomplete production wiring.
4. Build a reviewed resource provisioning/binding plan with isolated staging validation and acceptance tests. Any live changes require separate explicit approval.

| Version | Date | Change |
|---|---|---|
| 1.0.2 | 2026-12-11 | Added live production resource-binding matrix, absent trust/archive/RAG resources, queue topology drift, and observability limitations. |


## 13. Verification addendum — PROD-004/PROD-012 queue consumer topology (2026-12-11)

Read-only Cloudflare Queues API inspection was performed against the account that owns the production Worker. The account inventory returned exactly seven queues (one page; total_count=7). No messages were sent, received, purged, or modified.

### 13.1 Queue inventory and live associations

| Queue | Producers | Consumers | Live consumer / disposition |
|---|---:|---:|---|
| `aston-global-queue` | 1 | 1 | Production Worker `agente-os-15-5-hector-zapata`; matches production `ETL_QUEUE` producer declaration. |
| `aston-global-queue-preview` | 0 | 1 | Production Worker `agente-os-15-5-hector-zapata`; environment-boundary drift. |
| `aston-cola` | 0 | 1 | Production Worker; no producer association visible in account inventory. |
| `aston-intent-queue` | 0 | 1 | Production Worker; no producer association visible in account inventory. |
| `aston-missions-queue` | 0 | 1 | Production Worker; no producer association visible in account inventory. |
| `cola-aston-11` | 0 | 0 | No producer or consumer association reported. |
| `recovery-missions` | 0 | 0 | No producer or consumer association reported. |

All five configured consumers were individually retrieved by consumer ID. Each points to `agente-os-15-5-hector-zapata` and reports `batch_size=10`, `max_retries=3`, `max_wait_time_ms=5000`, and `retry_delay=0`. Consumer API responses did not expose a `dead_letter_queue` value; DLQ configuration therefore remains unverified and must not be assumed absent or present.

### 13.2 Source-to-runtime mismatch

- Production `wrangler.toml` declares only the producer binding `ETL_QUEUE -> aston-global-queue`; it does not declare any `[[queues.consumers]]` blocks.
- `wrangler.staging.toml` declares both a producer and a consumer for `aston-global-queue-preview`, but the live Cloudflare API reports that the consumer is attached to the production Worker, not the staging Worker named `aston-os-21x-audit-staging`.
- `src/index.ts` exports a single `queue(batch, env)` handler and forwards every delivered batch to `handleETLQueue`.
- `src/etl.ts` treats every message as an ETL job requiring `env.DB` and `env.VECTORIZE`, a tenant, text, and actor. It acknowledges success and calls `msg.retry()` on any caught error. There is no queue-name dispatch in the inspected handler.
- Therefore the four queues with zero producer associations but one production consumer are not explained by the tracked production configuration. Their intended contracts and historical origin are unknown. Do not infer that no external producer exists beyond the Cloudflare producer association inventory.

### 13.3 Risk and disposition

**PROD-004 remains BLOCKED / PARTIAL. PROD-012 remains OPEN.** The production Worker is attached to a preview-named queue and three additional queues whose producer/consumer purpose is not represented in production configuration. Since all five consumers route to the same ETL handler, any message delivered to them is processed under ETL validation and persistence semantics. This is an operational and environment-isolation risk, not proof that a harmful message has been processed.

The account inventory confirms a configured retry ceiling of three attempts for each inspected consumer. It does not establish successful retry behavior, poison-message handling, DLQ routing, idempotency, replay safety, or end-to-end processing. Queue retention is reported as 86,400 seconds (24 hours) for all seven queues.

### 13.4 Required next evidence (read-only first)

1. Identify the historical change or deployment action that attached the four unexplained consumers to the production Worker; inspect Workers Builds/deployment history and repository history.
2. Establish intended producer and payload contracts for `aston-cola`, `aston-intent-queue`, `aston-missions-queue`, and `aston-global-queue-preview`.
3. Inspect consumer API responses/configuration for explicit DLQ values and inspect all queue metrics without sending messages.
4. Reconcile the staging Worker identity and preview queue attachment before any integration test.
5. Design isolated staging-only tests for successful ETL, invalid payload, retry exhaustion, DLQ, idempotency, and tenant isolation. No such test was run in production.

No queue, consumer, producer, Worker binding, deployment, message, or secret was changed.


### 13.5 Queue backlog metrics snapshot

A read-only metrics request for all seven queues returned `backlog_count=0`, `backlog_bytes=0`, and `oldest_message_timestamp_ms=0` for every queue at the inspection time. This is a point-in-time backlog observation only; it does not prove historical inactivity, successful processing, or absence of prior failures. No messages were consumed to obtain these metrics.


## 14. Staging identity, deployment history and queue-origin investigation (2026-12-11)

### 14.1 Live staging Worker identity mismatch

Read-only Cloudflare Worker API inspection established:

- The Worker named in `wrangler.staging.toml`, `aston-os-21x-audit-staging`, returns Cloudflare 404 `This Worker does not exist on your account`.
- A different Worker, `aston-engineering-api-staging`, does exist and has one live deployment (100% traffic) created 2026-11-23T15:50:19Z.
- Its only observed resource binding is `DB`, pointing to the production D1 UUID `04ef0fcc-cf13-494c-8752-a300d6e6fe90` (resource `db1`). Its workers.dev endpoint is disabled; logs and traces are disabled.
- The intended staging D1 in the tracked staging config is `aston-rag-staging-db`, UUID `457d72d6-388b-4dad-bdd0-b32d3e905e00`. This does not match the live staging Worker's DB binding.
- The live staging Worker diagram shows no incoming queue or queue-consumer relationship. The production Worker diagram shows the preview queue and three other unexplained queues as incoming consumers.

**Disposition: staging is not an isolated test environment.** Do not use `aston-engineering-api-staging` for integration tests, D1 writes, migration rehearsal, queue tests, or other workloads until its D1 binding is safely separated and verified. Do not deploy `wrangler.staging.toml` until the intended Worker identity and all target resources have been reconciled.

### 14.2 Repository history explains intent, not the live attachment

Read-only Git history for `wrangler.toml` and `wrangler.staging.toml` shows:

- Commit `aa13a17182b3ea09b9b00b70efa507e6b1ad640a` (2026-11-19) added `[[previews.queues.producers]]` to production config, routing the Preview producer binding to `aston-global-queue-preview`. It did not add a production `[[queues.consumers]]` block.
- Commit `9f293f39894a1fa83f5bb2562ae245950d36267b` (2026-11-19) added a consumer for `aston-global-queue-preview` to `wrangler.staging.toml`, whose declared Worker name is `aston-os-21x-audit-staging`.
- The live Cloudflare account has no Worker by that staging name. The actual `aston-engineering-api-staging` has no incoming queue consumer in its current diagram.
- The live production Worker is currently associated with `aston-global-queue-preview` as an incoming consumer, despite the tracked production config declaring only a preview producer for that queue.

This establishes a mismatch between intended repository configuration and live Cloudflare topology. It does **not** establish who created or last changed the live queue-consumer association. The queue API's current consumer object and Worker deployment history do not expose a historical actor for that association.

### 14.3 Deployment and workflow controls

- Production Worker deployment history currently reports active deployment `9b1e3003-245a-4e0b-8ad7-b0c70638a4df`, created 2026-12-04T17:43:53Z, with version `db1fa564-9d1f-4f04-b70a-f2de25cb04ae` at 100%.
- Its recent version history includes dashboard-originated uploads/changes for `API_KEY` on 2026-12-04. This is recorded as provenance metadata only; no secret values were retrieved or copied into this register.
- The staging deploy workflow `.github/workflows/deploy-isolated-staging.yml` is manual-dispatch-only and requires explicit `DEPLOY-STAGING`. It applies remote staging D1 migrations, runs dry-run, deploys `wrangler.staging.toml`, then installs a staging secret. No workflow was triggered during this audit.
- The workflow is a control in the repository, not proof that its configured staging Worker was ever successfully deployed. The live Worker inventory contradicts the configured Worker name.

### 14.4 Updated gate status and safety restrictions

**PROD-004 remains BLOCKED / PARTIAL. PROD-012 remains OPEN. Staging isolation is a production-readiness blocker.**

Before any queue or staging mutation:
1. Reconstruct the intended staging Worker name and resource inventory; reconcile it with the live `aston-engineering-api-staging` identity.
2. Prepare a D1 isolation plan that preserves production data and validates staging database UUIDs before any migration or write.
3. Determine the provenance of the five live production consumers using available Cloudflare audit logs/activity history; current API evidence is insufficient to attribute the change.
4. Produce a queue-by-queue ownership and payload contract, including intended producer, consumer Worker, handler, retry semantics and DLQ.
5. Obtain explicit approval for each proposed live binding/consumer change and each staging migration/deployment.

No production or staging Worker, queue, consumer, binding, database, migration, secret, or deployment was changed in this investigation.


### 14.5 Cloudflare account audit-log attribution — queue consumers

The account's read-only audit log was queried for 2026-11-15 through 2026-12-12 and returned 614 entries. Queue-related records show successful `attach_consumer` actions on 2026-11-19, all in environment `production`, all targeting script `agente-os-15-5-hector-zapata`, with actor type `user`:

| UTC timestamp | Queue | Audit action | DLQ recorded at attachment |
|---|---|---|---|
| 2026-11-19 09:20:58 | `aston-global-queue-preview` | `attach_consumer` | Empty |
| 2026-11-19 09:21:24 | `aston-global-queue` | `attach_consumer` | Empty |
| 2026-11-19 09:21:35 | `aston-cola` | `attach_consumer` | Empty |
| 2026-11-19 09:21:45 | `aston-intent-queue` | `attach_consumer` | Empty |
| 2026-11-19 09:21:53 | `aston-missions-queue` | `attach_consumer` | Empty |

Additional historical records:
- `aston-global-queue-preview` was created at 2026-11-19 08:07:18Z.
- On 2026-11-06, `aston-cola`, `aston-global-queue`, and `aston-intent-queue` each had a successful `detach_consumer` action.
- On 2026-11-19, the temporary script `fix-ast-003-wire-etl-queue-consume` had two successful `script_deploy` audit entries at 08:11:57Z and 08:12:26Z. A successful `script_delete` entry exists on 2026-12-06 05:55:15Z. The audit evidence does not establish that this temporary script caused the later production consumer attachments.
- `aston-missions-queue` was created at 2026-11-07 22:52:18Z.

This closes the earlier gap on *when and under which actor class* the five consumer attachments were made: the account audit log records a user-initiated production attachment sequence on 2026-11-19. The event metadata does not prove the operator's intent, and the audit entries do not provide a complete reason or approved change record. The `dlq_name` field was empty at attachment time for all five queues; current DLQ state remains separately unverified.

No user email, IP address, credentials, or secret values are included in this register. Audit-log IDs are retained in the underlying account record and can be retrieved for deeper forensic review if required.


## 15. Source-level queue producer and retry-safety audit (2026-12-11)

**Method:** read-only inspection of `src/etl-ingest.ts`, `src/routes/v21.ts`, `src/index.ts`, `src/etl.ts`, `src/types.ts`, `wrangler.toml`, `wrangler.staging.toml`, and targeted repository searches. No code, queue, message, binding, deployment, secret, or database was changed.

### 15.1 Producer call sites and payload contracts

Two active source-level producer call sites were found for the same `ETL_QUEUE` binding:

| Producer | Observed route / module | Payload behavior | Assessment |
|---|---|---|---|
| `handleETLIngest` | `src/etl-ingest.ts` | Requires Access identity, admin/executor role, tenant and actor from verified identity; rejects caller-supplied tenant/actor; validates non-empty bounded `text`; normalizes `source` and `kind`; sends `{ tenant, actor, text, source, kind }`. | Stronger local contract; keep as the reference contract. |
| `handleV21` | `src/routes/v21.ts`, `POST /v1/etl/enqueue` | Parses arbitrary JSON and sends `{ ...body, tenant: identity.tenant, actor: identity.actor, ts: Date.now() }`; this local route block does not validate `text`, `source`, or `kind` before enqueueing. | Contract divergence. Upstream route authorization may apply, but it does not remove the missing payload validation in this handler. |

Repository search found no `MISSIONS.send` or source call site for the queue names `aston-cola`, `aston-intent-queue`, or `aston-missions-queue`. This is a bounded source-search result, not proof that no external producer exists. Cloudflare's account inventory previously showed zero producer associations for those queues.

### 15.2 Consumer dispatch and processing semantics

- `src/index.ts` exports one `queue(batch, env)` handler and forwards every received batch to `handleETLQueue`.
- There is no queue-name or message-type dispatch in the inspected queue entrypoint. The five live production consumer associations therefore share the ETL processing path.
- `src/etl.ts` requires `DB`, `VECTORIZE`, a valid tenant, non-empty text, and actor. A message failing any check is caught and sent to `msg.retry()`; success ends with `msg.ack()`.
- The source handler does not distinguish permanent schema/authorization errors from transient dependency failures. Invalid payloads and missing required bindings therefore enter the same retry path.
- The production consumer settings observed earlier allow up to three retries. The API response did not expose a DLQ value, and the audit record showed an empty `dlq_name` at attachment time. Current DLQ routing remains **UNKNOWN / NOT VERIFIED**.
- Targeted repository search did not surface a dedicated queue-consumer integration test file or test that exercises retry exhaustion, DLQ routing, duplicate delivery, or tenant isolation end to end. This is a search observation, not a claim that no indirect tests exist.

### 15.3 Idempotency and partial-write risk

The inspected ETL handler generates fresh random identifiers for the raw lineage object and every chunk/vector ID during message processing. No stable message/job idempotency key or durable processed-message ledger is checked before side effects.

The observed order is:
1. Emit a received-lineage event using a newly generated raw ID.
2. Normalize and chunk the text.
3. Generate embeddings.
4. Upsert vectors using newly generated IDs.
5. Write document rows using `INSERT OR REPLACE`.
6. Emit per-chunk lineage events.
7. Acknowledge the queue message.

If a failure occurs after one or more side effects but before acknowledgement, a retry can create new vector IDs and new lineage IDs for the same logical job. The D1 `INSERT OR REPLACE` does not make the Vectorize writes idempotent because the Vectorize IDs are regenerated. A failure between Vectorize upsert and D1 persistence can also leave vectors without corresponding document rows. These are source-level retry/consistency risks; no message was sent to reproduce them.

### 15.4 PROD-011 / PROD-012 disposition

**PROD-011 remains OPEN — ETL end-to-end integrity is not proven. PROD-012 remains OPEN — queue ownership, dispatch, retry exhaustion, DLQ and replay safety are not proven.**

The evidence establishes a concrete design gap beyond missing operational tests:
- two producer routes do not enforce one common payload contract;
- every live queue consumer reaches the same ETL handler, regardless of queue purpose;
- permanent invalid messages are retried like transient failures;
- processing has no demonstrated stable idempotency key or deduplication ledger;
- partial Vectorize/D1/lineage side effects are possible on retry.

### 15.5 Required safe remediation sequence

1. Define an explicit queue ownership map: queue name, environment, authorized producers, payload version, consumer Worker, handler, retry policy, DLQ and retention.
2. Keep preview/staging queues out of production; do not repurpose or detach any live consumer without a separate approved change.
3. Consolidate ETL producers on one versioned schema and one validation function; add tests for both ingress routes and identity-derived tenant/actor.
4. Add stable job identity and durable idempotency/deduplication before any side effect; define recovery for partial Vectorize/D1 writes and lineage events.
5. Classify permanent vs transient failures; define and verify DLQ routing, poison-message handling, replay controls and operator recovery.
6. Build a truly isolated staging environment first. The currently deployed staging Worker is not isolated from production D1, and the preview queue is attached to production; neither is safe for integration tests.
7. Run deterministic integration tests for success, malformed payload, missing binding, transient failure, retry exhaustion, DLQ, duplicate delivery, partial failure recovery and tenant isolation. Capture logs, state assertions and queue metrics.
8. Only after independent review, request explicit approval for any live queue/consumer/configuration change.

No live changes were made. This addendum does not authorize queue detachment, reattachment, message publication, DLQ creation, deployment, or any production/staging write.

| Version | Date | Change |
|---|---|---|
| 1.0.3 | 2026-12-11 | Added source-level producer contract comparison, shared consumer dispatch, retry/idempotency and partial-write risks, and a safe remediation sequence. |


## 16. Source-level fail-closed audit — trust, archive and certificate paths (2026-12-11)

**Method:** read-only inspection of `src/routes/proof.ts`, `src/routes/proof-verify.ts`, `src/core/aupc-verifier.ts`, `src/routes/issuer-lifecycle.ts`, `src/provenance/certificate.ts`, `src/provenance/durable-decision-certificate.ts`, `src/provenance/replay.ts`, `src/security/audit-anchor.ts`, and targeted call-site searches. No source code, keys, bindings, services, archives, or deployments were changed.

### 16.1 AUPC issuance and independent verification

- `POST /v1/proof/issue` returns HTTP 503 if `AUPC_PROOF_SOURCE`, `AUPC_RECEIPTS`, or AUPC signing configuration is missing.
- Issuance resolves operation evidence from the trusted proof-source service, validates tenant/actor/operation identity and approval/execution state, signs the canonical receipt, and only returns success after the receipt-store response confirms persisted receipt data.
- Receipt-store network failure or unsuccessful/malformed persistence response returns 503 (or 409 for a conflict). The source path is fail-closed for missing persistence/trust inputs.
- `POST /v1/proof/verify` returns `INDETERMINATE` with HTTP 503 if either `AUPC_TRUST_REGISTRY` or `AUPC_TIMESTAMP_VERIFIER` is missing. It does not treat local signature verification as sufficient independent trust.
- `src/core/aupc-verifier.ts` maps unavailable receipt, key registry, timestamp, ambiguous revocation time and other trust-dependency errors to `INDETERMINATE`, not `VALID`.

**Disposition:** source behavior is appropriately fail-closed at these checked boundaries, but the live production bindings were previously absent. This proves a safe unavailable response in source, not a working hosted AUPC service.

### 16.2 Sovereign issuer identity lifecycle

- `handleIssuerLifecycle` returns HTTP 503 `issuer_identity_store_unavailable` before history, approval or commit operations if `SOVEREIGN_ISSUER_IDENTITIES` is absent.
- The live production inventory previously showed that binding absent.
- The source path checks separate approver/admin roles and rejects self-approval before issuer lifecycle commit. Those source checks do not establish live runtime behavior without the binding and integration tests.

**Disposition:** fail-closed on missing identity storage; production issuer lifecycle remains unavailable/unverified.

### 16.3 External audit anchor

- The source verification path checks for both `AUDIT_ARCHIVE` and `OTS_VERIFIER`; if either is absent, it returns HTTP 503.
- The audit-anchor verifier rejects unsuccessful verifier responses and does not confirm a checkpoint without the exact root/receipt evidence.
- Both bindings were absent in the prior live production inventory.

**Disposition:** no production external-anchor verification capability is established. The code's unavailable response is not proof of a live anchor.

### 16.4 Decision Certificate — two distinct issuance paths

The source review found two separate implementations that must not be conflated:

**Legacy/current provenance path**
- `src/provenance/replay.ts` calls `issueCertificate()`; `recordDecision()` embeds the result in the Decision Package, and `POST /v1/provenance/decide` returns it.
- `issueCertificate()` now rejects signing/key-generation failure and rejects missing signature/algorithm before persistence. The older characterization that it can issue unsigned certificates is not supported by the current inspected source.
- However, `persistCertificate()` catches D1 table-creation/insert errors and does not rethrow. Its JOURNAL write is optional and also catches errors. Consequently `issueCertificate()` can still return a signed certificate even when durable persistence did not succeed.
- This legacy path uses `generateAgentIdentity()` / `signAction()` locally. It does not call the declared `DECISION_CERTIFICATE_SIGNER` service binding and does not attach the stable DC-1 `issuer_id` / `key_id` contract.
- Retrieval labels signed legacy certificates `INDETERMINATE`; it does not independently establish trust.

**New opt-in DC-1 path**
- `src/provenance/durable-decision-certificate.ts` defines `issueDurableDecisionCertificate()`, which requires the `DECISION_CERTIFICATE_SIGNER`, pinned public key, D1 and `DECISION_CERTIFICATE_ARCHIVE`; its source contract checks signer identity/algorithm/signature and verifies the signature locally.
- The DC-1 implementation is explicitly separate for compatibility. Targeted call-site search found the function definition and tests, but no production route or runtime caller invoking it. Treat it as implemented code under test, not an active production issuance path.
- Its required signer and archive bindings were absent from the prior live production inventory.

**PROD-008 / PROD-009 disposition:** BLOCKED. The active provenance route still uses the legacy certificate path with swallowed persistence errors. The stronger durable DC-1/KMS/archive path is not demonstrated as connected to production or called by a production route. Do not switch callers or change existing certificate behavior as part of this audit; remediation must be isolated, compatibility-tested, and independently reviewed.

### 16.5 Required remediation gates

1. Preserve existing behavior while designing an isolated compatibility-safe change that propagates legacy certificate persistence failure to the caller (or explicitly marks the result non-issued and non-authoritative).
2. Prove the intended production issuance route uses the durable DC-1 API only after signer, stable issuer/key identity, D1 persistence, archive verification and trust resolution are live and independently tested.
3. Keep AUPC issuance unavailable until its proof-source and receipt-store bindings are live; keep independent verification `INDETERMINATE` until both trust registry and timestamp verifier are live.
4. Keep issuer lifecycle and external anchor endpoints unavailable while their required bindings are absent.
5. Add/retain negative tests for each missing binding and persistence failure; validate exact response status and ensure no success-shaped certificate/receipt is returned.
6. Re-run live binding inventory only after an explicitly approved infrastructure change; no production changes are authorized by this addendum.

No secret, private key, signer service, trust service, archive, binding, database, deployment, or production route was changed.

| Version | Date | Change |
|---|---|---|
| 1.0.4 | 2026-12-11 | Added source-level fail-closed assessment for AUPC, issuer lifecycle and external anchoring; distinguished legacy Decision Certificate issuance from opt-in DC-1 and recorded swallowed persistence errors and missing production call path. |


## 17. PROD-008 isolated remediation proposal — persistence fail-closed (2026-12-11)

A compatibility-first code remediation was opened separately as draft PR [#273](https://github.com/adminastonpay-blip/-hector-zapata/pull/273), branch `fix/prod-008-certificate-persistence-fail-closed`, based on main commit `017c242ce5b2dfadfabd09d46a5c5db54a067af0`.

### Scope of the isolated change

- `src/provenance/certificate.ts`: D1 is now required for the legacy issuer to return a certificate as issued. Missing D1, schema failure, insert exception, or an explicit unsuccessful D1 result rejects issuance.
- `JOURNAL` remains a best-effort secondary copy; it is not made a new production prerequisite.
- `tests/provenance-certificate-characterization.test.mts`: added tests for missing D1, schema/insert exceptions, unsuccessful insert result, and optional JOURNAL failure.
- No caller was switched to DC-1. No signer, key, binding, secret, migration, deployment, production database, or runtime configuration was changed.

### Validation status at review

- PR #273 is open and draft; not merged.
- The initial workflow-run query returned no runs; a subsequent query returned eight completed workflow runs, all with conclusion `failure`: ASTON OS Audit Staging Validation (879), ASTON Observability Anomaly Tests (295), ASTON Supply Chain Assurance (524), RAG Tenant Isolation TDD (484), Secret Leak Scan (1890), ASTON Engineering API CI (498), Dependency Vulnerability Audit (1860), and Cloudflare CI (1126).
- Cloudflare CI's six jobs all concluded `failure`; Supply Chain Assurance's signing and independent verification jobs were skipped after its dependency/SBOM/bundle job failed. The other listed workflow jobs also concluded `failure`.
- The combined commit status contains `security/snyk (adminastonpay-blip)` in state `error`.
- The GitHub job-log download endpoint returned `404 BlobNotFound` for the inspected Cloudflare CI log. Therefore the precise failure causes are **UNKNOWN**; do not attribute them to billing, code, or the new patch without log evidence.
- No successful test or CI result is established. The source and test files were fetched back from the PR branch and the intended changes were confirmed present. This is repository-content verification, not execution of the tests.

**Gate:** PROD-008 remains OPEN pending a successful executable test run, review of the diff, confirmation that existing callers retain intended failure semantics, and explicit approval before merge. No production rollout is authorized.

| Version | Date | Change |
|---|---|---|
| 1.0.5 | 2026-12-11 | Recorded isolated PROD-008 persistence remediation PR and its unverified/failed CI status. |


### 17.1 Additional CI correlation check — same head SHA, push event (2026-12-11)

A second read-only CI correlation check found a push-triggered **Cloudflare CI** run for the exact same PR head SHA `6141fd7c7a15d617a92a8b53b6f8aaac607b6789`:

- Push run **1116** (`48775726359`) also concluded `failure`; all six jobs concluded `failure`: typecheck/Wrangler dry run and the five Miniflare Durable Object test jobs.
- The PR-triggered Cloudflare CI run **1126** (`48785510616`) likewise had all six jobs conclude `failure`.
- The push run job payload exposed `logs_url: null` and `steps: null`; the PR job-log download attempts returned `404 BlobNotFound`. No usable step-level failure message or artifact was available.
- The commit's combined status still reports `security/snyk (adminastonpay-blip)` as `error`.

**Interpretation:** the Cloudflare CI failure is reproducible across push and pull-request triggers for this exact commit; it is not solely a PR-event check. This does **not** establish whether the cause is the patch, another source/configuration condition in the same commit, or runner/dependency infrastructure. The Snyk status error is a separate reported status and is not proven to explain the eight workflow failures.

No workflow was rerun. No code, secrets, bindings, production resources, or deployments were changed. PROD-008 remains OPEN; do not merge until executable validation and the actual failure cause are established.

| Version | Date | Change |
|---|---|---|
| 1.0.6 | 2026-12-11 | Added same-SHA push-vs-PR Cloudflare CI correlation; recorded missing job steps/logs and preserved UNKNOWN root cause. |


### 17.2 Static code and workflow review — PROD-008 (2026-12-11)

Read-only review of the complete PR #273 patch, `src/provenance/certificate.ts`, `src/types.ts`, the characterization test file, `package.json`, `package-lock.json`, and the Cloudflare CI workflow:

- The production D1 type is declared as optional `D1Database`; the new explicit missing-DB rejection is consistent with the Env contract.
- The D1 `run()` result exposes a `success` field; checking explicit `false` for both schema creation and insert is compatible with the Cloudflare D1 result contract. Exceptions are caught and converted into an issuance-denied error.
- `issueCertificate()` awaits `persistCertificate()` before returning the certificate, so a propagated persistence rejection prevents that function from returning a success-shaped certificate.
- The secondary JOURNAL write remains best-effort after successful D1 persistence, matching the declared compatibility scope.
- Added tests directly exercise missing DB, schema/insert exceptions, unsuccessful insert, and JOURNAL failure. However, the new failure cases primarily test `persistCertificate()` directly; add an integration-level assertion that `issueCertificate()` rejects and returns no certificate when persistence fails, if this can be added without destabilizing the existing signer test harness.
- The PR workflow includes `npm run check` and `npm run test:provenance-characterization` in the Cloudflare validation job. The workflow uses Node 22 and `npm ci --ignore-scripts`; no test output was available to determine which step failed.
- No local checkout or dependency installation/execution was available in this read-only connector session. This review is static only; it is not a substitute for TypeScript compilation or test execution.

**Review conclusion:** no confirmed static type/contract defect was identified in the isolated D1 fail-closed logic. Test coverage can be strengthened at the public `issueCertificate()` boundary. CI root cause remains UNKNOWN because GitHub did not expose job logs or step summaries. The patch is therefore **conditionally sound by static inspection, not validated for merge**.

No code was changed in this addendum; no workflow rerun, merge, production write, binding change, or deployment was performed.

| Version | Date | Change |
|---|---|---|
| 1.0.7 | 2026-12-11 | Added static PROD-008 code/workflow review, identified the missing public-boundary failure assertion, and separated static assessment from executable validation. |
