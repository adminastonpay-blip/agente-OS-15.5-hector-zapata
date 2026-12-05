# ASTON Global Trust Fabric — Interoperability & Conformance Blueprint v1

**Status:** proposed contract; documentation only  
**Baseline:** existing private ASTON OS 15.5 repository and Worker remain unchanged  
**Purpose:** translate the Global Trust Infrastructure strategy into a testable, provider-neutral contract  
**Implementation status:** not implemented by this document  
**Release gate:** no operational implementation until the documented authenticated Health Check / SAFETY gate is independently confirmed

## 1. Executive decision

ASTON should validate one narrow infrastructure proposition before building a broad federation: an organization must be able to verify that an autonomous action was requested by an identified principal, fell within delegated authority, passed an enforcement decision, and produced evidence whose limits are explicit.

The proposed **ASTON Global Trust Fabric (AGTF)** is a federation model, not a new runtime or replacement platform. It is intended to connect independently administered organizations while leaving each organization in control of its own identity provider, policy, execution environment, data residency, and risk acceptance.

This blueprint defines interfaces and conformance expectations only. It does not add endpoints, bindings, databases, cryptographic keys, cloud resources, or runtime code.

## 2. Design principles

1. **Authority before effect:** a protected action must be checked at the last controllable enforcement boundary before its side effect.
2. **Local sovereignty:** each participant retains control over its identities, policies, keys, data, and execution.
3. **Explicit trust:** no participant is trusted merely because it is connected to the network.
4. **Evidence is scoped:** a receipt proves only the signed statement and the trust assumptions it identifies.
5. **Independent verification:** a verifier must be able to validate evidence without calling the decision engine.
6. **Fail closed for protected effects:** missing, ambiguous, stale, or unverifiable authority cannot silently become permission.
7. **Privacy by minimization:** exchange claims and evidence necessary for a stated purpose, not raw organizational data by default.
8. **Interoperability over lock-in:** adapters implement a documented contract and can be replaced without transferring authority to ASTON.
9. **Human accountability:** sensitive actions retain explicit human approval where policy requires it; approval is bound to the exact action digest and scope.
10. **No unearned assurance claims:** design, implementation, tests, independent assessment, and production verification remain separate evidence levels.

## 3. Participant and trust model

An initial federation contains at least two independently administered participants:

- **Issuing organization:** authenticates an agent and issues or delegates a bounded authority claim.
- **Relying organization:** decides whether to accept the issuer, validates the claim, and applies its own local policy.
- **Execution adapter:** performs a protected action only after the local enforcement decision permits it.
- **Evidence issuer:** signs a receipt describing the decision and the adapter's reported execution result.
- **Independent verifier:** checks receipt integrity, issuer key status, timestamp evidence, tenant/organization binding, and declared policy version.
- **Human approver:** when required, approves a digest-bound action within a defined role and expiry.

ASTON may provide protocol, policy, evidence, and verification components. It must not become an implicit global identity provider or universal root of trust.

## 4. Provider-neutral logical contract

The following are conceptual fields, not a committed wire format. A future version must define canonical serialization, schema versioning, size limits, encoding, and cryptographic domain separation before implementation.

### 4.1 Authority claim

| Field | Required meaning |
|---|---|
| schema_version | Version of the authority claim contract |
| issuer_org | Stable identifier for the issuing organization |
| subject | Agent/workload identity within the issuer's namespace |
| audience_org | Intended relying organization or explicit audience set |
| tenant_id | Tenant boundary; never inferred from caller-supplied free text |
| authority_id | Unique delegation/authority reference |
| actions | Explicit allowlisted operations; no implicit wildcard |
| resources | Bounded resource identifiers or resource classes |
| constraints | Policy constraints, limits, and required approvals |
| not_before / expires_at | Validity window |
| parent_authority | Parent delegation reference, if delegated |
| revocation_reference | Issuer-controlled status lookup or verifiable status evidence |
| key_id | Issuer signing key identifier |
| claim_digest | Digest of the canonical claim |

### 4.2 Decision and execution receipt

| Field | Required meaning |
|---|---|
| receipt_version | Receipt schema version |
| operation_id | Stable idempotency/operation identifier |
| issuer_org / relying_org | Both sides of the trust relationship |
| subject / tenant_id | Authenticated actor and tenant binding |
| authority_id / claim_digest | Exact authority used |
| action_digest | Canonical digest of the requested action and target |
| policy_id / policy_version | Exact local policy evaluated |
| decision | ALLOW, DENY, REQUIRE_APPROVAL, or INDETERMINATE |
| enforcement_point | Component that enforced the decision |
| approval_reference | Digest-bound approval, if required |
| execution_state | NOT_ATTEMPTED, ATTEMPTED, EXECUTED, FAILED, or UNKNOWN |
| outcome_observation | Separately sourced observation; optional and provenance-bound |
| event_time | Time asserted by the issuing system |
| trusted_timestamp_ref | Independent timestamp evidence, when available |
| key_id / signature | Receipt issuer key and signature |
| evidence_refs | Integrity-protected references to supporting evidence |
| limitations | Explicit caveats and unverified assumptions |

### 4.3 State semantics

The following states must never be collapsed:

- **AUTHORIZED:** a policy decision permitted the exact action under stated conditions.
- **ATTEMPTED:** the execution adapter reports that it began the action.
- **EXECUTED:** the adapter reports completion of the operation it controls.
- **OBSERVED:** a separately identified source reports an outcome.
- **VERIFIED:** an independent verifier validates the receipt and its declared trust evidence.

A cryptographic signature does not independently prove that an external event occurred. An adapter's completion report is not automatically independent observation. A verified receipt does not imply legal compliance, absence of harm, or correctness of the underlying observation.

## 5. Federation protocol sequence

1. The relying organization publishes its accepted issuer policy and supported contract versions.
2. The issuing organization authenticates its agent and creates a bounded, expiring authority claim.
3. The agent submits an action request and the claim reference to the relying organization.
4. The relying organization authenticates the request, validates issuer trust and claim status, binds the authenticated tenant, and evaluates local policy.
5. If human approval is required, the approver approves or rejects the exact action digest, scope, and expiry.
6. The local enforcement point makes the final pre-effect decision.
7. Only an ALLOW decision may reach the protected execution adapter.
8. The adapter reports execution state; external observations remain separate and carry source provenance.
9. A receipt is issued with integrity/signature metadata and explicit limitations.
10. An independent verifier checks the receipt without consulting the decision engine.
11. Revocation, issuer distrust, or key compromise affects subsequent decisions according to the declared temporal semantics. Historical evidence is not silently rewritten.

## 6. Failure and security semantics

| Condition | Required result for a protected action |
|---|---|
| Unknown issuer or untrusted issuer key | DENY or INDETERMINATE; never implicit allow |
| Missing or malformed authority claim | DENY |
| Expired or not-yet-valid claim | DENY |
| Revoked authority | DENY for new actions |
| Ambiguous revocation/compromise time | INDETERMINATE |
| Tenant or audience mismatch | DENY |
| Action/resource outside delegated scope | DENY |
| Required human approval absent, expired, or digest-mismatched | DENY |
| Policy engine unavailable | INDETERMINATE and fail closed |
| Enforcement adapter unavailable before effect | No protected effect; report failure |
| Outcome source unavailable after execution | Preserve execution state; outcome remains UNKNOWN |
| Receipt signature or canonical digest invalid | INVALID |
| Trusted timestamp or key-status evidence unavailable | INDETERMINATE where required for verification |
| Duplicate operation with same idempotency key and same digest | Return the original result without repeating the side effect |
| Duplicate operation key with different digest | Conflict; do not execute |

The system must distinguish a failed pre-effect check from an unknown result after a side effect may already have occurred. It must not claim rollback or reversal unless the downstream system confirms it.

## 7. Adapter conformance profile

A future adapter is conformant only if it demonstrates all applicable properties:

- authenticated principal and organization binding;
- tenant isolation enforced from trusted identity context;
- deterministic canonicalization and digest binding;
- explicit action/resource allowlists;
- policy evaluation and final enforcement before side effect;
- approval bound to action digest, scope, approver identity, and expiry;
- idempotency across retry/restart boundaries;
- no execution on deny, indeterminate, invalid, or expired authority;
- separate execution and observation records;
- append-only or tamper-evident evidence with stated limitations;
- key rotation, revocation, and compromise semantics;
- privacy-preserving evidence export and auditable access;
- safe behavior during network partitions, timeouts, and dependency outages.

A passing unit test is not sufficient evidence of production conformance. Conformance requires documented tests against the real adapter boundary in an isolated environment, followed by independent assessment for higher assurance levels.

## 8. Minimum cross-organization acceptance suite

The first local prototype should use synthetic organizations, synthetic agents, and a mock protected resource. It must not use production credentials or call production resources.

| ID | Scenario | Expected result |
|---|---|---|
| AGTF-01 | Valid issuer, tenant, audience, scope, and time window | ALLOW; exact action can proceed |
| AGTF-02 | Action exceeds delegated scope | DENY; no side effect |
| AGTF-03 | Claim belongs to another tenant | DENY; no side effect |
| AGTF-04 | Audience does not include relying organization | DENY |
| AGTF-05 | Claim expired or not yet valid | DENY |
| AGTF-06 | Issuer key unknown or unavailable | INDETERMINATE/DENY; no side effect |
| AGTF-07 | Required approval missing | DENY |
| AGTF-08 | Approval digest differs from requested action | DENY |
| AGTF-09 | Same idempotency key and same action digest retried | Original result; no duplicate effect |
| AGTF-10 | Same idempotency key with different digest | Conflict; no effect |
| AGTF-11 | Authority revoked before a new action | DENY |
| AGTF-12 | Receipt payload modified after signing | INVALID |
| AGTF-13 | Trusted timestamp unavailable | INDETERMINATE where timestamp is required |
| AGTF-14 | Execution adapter times out after possible effect | UNKNOWN; no false claim of rollback |
| AGTF-15 | Outcome observation unavailable | Execution state retained; outcome UNKNOWN |
| AGTF-16 | Independent verifier runs without decision-engine access | Same deterministic verification result |
| AGTF-17 | Evidence export requested by unauthorized participant | DENY; no data disclosure |
| AGTF-18 | Network partition prevents trust/status validation | Fail closed for protected action |

Acceptance requires machine-readable test results, test environment identity, contract version, commit reference, and evidence that no production resource was contacted.

## 9. Interoperability strategy

The first release should support one canonical ASTON contract and a mock adapter. Provider integrations are evaluated only after the contract passes local conformance.

Candidate integration families for later assessment include:

- enterprise/workload identity and federation;
- policy engines and authorization decision points;
- cloud execution gateways and workload runtimes;
- audit, timestamp, transparency, and evidence systems;
- independent verification and risk-management workflows.

No vendor-specific implementation is selected by this document. A provider adapter must preserve the ASTON authority/evidence semantics and must not silently weaken tenant, scope, approval, revocation, or failure guarantees.

## 10. Privacy, governance, and data residency

- Exchange references and minimal claims before exchanging raw evidence.
- Make purpose, recipient, retention, and permitted reuse explicit.
- Keep tenant identifiers scoped to the relevant participant; do not expose internal identifiers globally by default.
- Do not place private signing keys, credentials, or secrets in claims, receipts, registries, logs, or evidence bundles.
- Define deletion, retention, legal hold, and cross-border transfer rules with qualified counsel before any real participant pilot.
- Treat issuer trust as bilateral or policy-governed, not universal.
- Provide a dispute and correction process without rewriting historical signed evidence; corrections must be appended and linked.

## 11. Evidence and assurance ladder

Every capability must be labelled at the strongest level actually supported:

1. **DESIGNED** — contract or architecture documented.
2. **IMPLEMENTED** — code exists and is traceable to a commit.
3. **CI-TESTED** — automated tests pass in the declared environment.
4. **INDEPENDENTLY ASSESSED** — a separate assessor reviewed defined scope and evidence.
5. **PRODUCTION-VERIFIED** — deployed configuration and live operational behavior were verified under an approved procedure.

A higher level must not be inferred from a lower one. A CI pass on existing ASTON components does not establish AGTF conformance.

## 12. Phased delivery plan and gates

### Phase A — Contract review (documentation only)
- Review this contract against the existing Control Gate, SafetyInterlock, AUPC verifier, receipt store, and Attestation SDK.
- Record exact gaps, existing test coverage, and untested assumptions.
- Confirm canonicalization, authority lifecycle, and timestamp semantics before implementation.

### Phase B — Isolated conformance harness
- Implement only in a local/Miniflare test harness after the operational release gate is met.
- Use synthetic organizations and a mock resource.
- Run AGTF-01 through AGTF-18.
- No production bindings, secrets, D1/DO changes, or deployment.

### Phase C — Independent verifier profile
- Separate verifier process and trust configuration.
- Verify receipts offline.
- Test key rotation, revocation, compromise timing, replay, tampering, missing evidence, and clock ambiguity.

### Phase D — Design-partner validation
- Select one vertical and one narrow workflow.
- Confirm buyer, budget owner, security requirements, evidence acceptance, data residency, and measurable outcomes.
- No multi-party pilot until all participants approve the trust and data-sharing model.

### Hard gate
The authenticated production Health Check / SAFETY operational gate remains unconfirmed in the current evidence baseline. Until it is independently confirmed, runtime implementation and operational integration remain on HOLD. Documentation and read-only review may continue.

## 13. Explicit non-goals

This blueprint does not authorize or imply:

- migration to another repository or environment;
- replacement or modification of the existing ASTON OS 15.5 Worker;
- production deployments, production requests, or Cloudflare resource/binding/secret changes;
- changes to D1 schemas, Durable Object storage, or existing runtime behavior;
- public exposure of ASTON Command Center;
- Shopify publication;
- claims of certification, regulatory approval, legal enforceability, market leadership, uniqueness, or commercial adoption.

## 14. Immediate next action

Complete a source-and-test traceability review mapping each AGTF contract requirement to existing ASTON files, test cases, gaps, and evidence level. The output must identify the smallest safe local prototype boundary and must not propose runtime changes until the hard gate is satisfied.

**Decision:** approve further documentation and read-only assessment. Treat AGTF as a testable strategic hypothesis, not an implemented global network.
