# ASTON P1 Full Governance Integration — Execution Results

**Status: IMPLEMENTED — LOCAL END-TO-END CI VERIFICATION PENDING**  
**Branch:** `p1/full-governance-d1-aupc-integration`  
**Scope:** isolated local Wrangler/workerd + SQLite Durable Objects + local D1 only.

## 1. Objective

Connect the merged P1 governance components to the P0-style D1 adapter and exercise the complete local path:

1. Requester identity resolved by the existing `resolveIdentity` / `authenticate` boundary.
2. ControlGate evaluates the exact D1 action and receives a pending human approval from the real SafetyInterlock Durable Object.
3. The authenticated approval route issues a short-lived Ed25519 JWT for the exact pending approval and SafetyInterlock verifies it cryptographically.
4. ControlGate verifies the persisted SafetyInterlock approval record and signs an action-bound D1 permit.
5. The D1 adapter verifies the ControlGate Ed25519 permit immediately before the effect and atomically consumes the permit with a synthetic marker write.
6. The adapter reads back the committed row and persists evidence/proof-source data.
7. The production `handleProofIssue` route resolves the authoritative local proof record, signs an AUPC receipt and persists it through the real `AupcReceiptStore` Durable Object.
8. The independent regulator SDK verifies the AUPC signature, tenant binding, key validity and a separately signed timestamp proof.

## 2. Implementation

- `tests/p1/worker.ts`: isolated local integration Worker. It imports the actual ControlGate, SafetyInterlock class, approver route, D1 permit verifier, AUPC issuance route and AUPC receipt store.
- `tests/p1/schema.sql`: isolated D1 tables for permit consumption, synthetic markers, adapter evidence and trusted proof records.
- `tests/p1/full-integration.test.mts`: local Wrangler test runner; generates ephemeral Ed25519 keys, starts the local Worker, executes the flow, verifies AUPC and tests replay/tampering/expiry/tenant isolation/concurrency.
- `.github/workflows/p1-full-integration.yml`: dedicated CI job.
- `package.json`: `test:p1-full-integration` command.

No production `src/index.ts`, production `wrangler.toml`, live D1 database, production Durable Object, payment integration, Shopify theme, or deployment is modified.

## 3. Defect found and corrected during integration

The SafetyInterlock `/approval/context` endpoint originally returned a digest of the entire proposed-action wrapper, while `/decide` verified the embedded ControlGate action digest. Those values differed for ControlGate D1 actions, so a correctly signed approver JWT could be rejected.

The integration branch changes `/approval/context` to return the same validated `action.args.action_digest` used by `/decide`, with the prior whole-action digest retained only as a fallback for legacy action shapes. This makes the approver JWT bind to the exact action digest that ControlGate later verifies.

## 4. Test-only trust boundaries and limitations

This is deliberately a local integration proof, not a production trust deployment:

- The requester uses the real `resolveIdentity` function with a temporary local API-key credential. The credential is generated only for the test run and is not stored in the repository.
- The approver identity is an explicit test fixture injected at the `handleDefense` route's already-resolved Access identity boundary. The actual Cloudflare Access RS256 certificate/JWT exchange is not exercised by this local test. The route then issues the real Ed25519 approver JWT and the actual SafetyInterlock Durable Object verifies it.
- AUPC signing keys are ephemeral test keys. The independent verifier is the actual ASTON regulator SDK, but its key registry and timestamp provider are supplied by the test runner. The timestamp proof is signed by a separate ephemeral Ed25519 test authority, not by a production external timestamp service.
- Consequently, a local `VALID` result proves the integrated cryptographic and data-binding path against independent test keys. It does not establish a production key registry, externally trusted timestamp, Cloudflare Access deployment, or external system side effect.
- The only side effect is an allowlisted synthetic row in a temporary local D1 database.

## 5. Acceptance checks in the integration test

- Complete approved execution returns `EXECUTED` and an AUPC receipt.
- Receipt binds tenant, actor, operation, action digest, approval governance, adapter result digest and evidence reference.
- AUPC independent SDK verifier returns `VALID` only after signature, key and separately signed timestamp proof checks.
- Sequential permit replay returns HTTP 409.
- Modified action payload, invalid signature, expired permit and wrong-tenant permit are rejected without a second marker.
- Concurrent use of one fresh permit yields exactly one HTTP 201 and one HTTP 409.
- D1 final counts are asserted for permit consumptions, markers, adapter evidence and proof records.
- Temporary Wrangler state and ephemeral key files are removed by test teardown.

## 6. Execution evidence

CI has not yet reported for this branch at the time this document was authored. No test count, digest, successful run, or P1 closure is claimed until the GitHub Actions logs are inspected.

After CI, append:
- commit SHA and workflow/job URLs;
- exact test counts and exit status;
- result digest and AUPC payload digest from `P1_FULL_RESULT`;
- independent verification status and timestamp provider type;
- replay/concurrency HTTP statuses;
- final D1 row counts and cleanup confirmation.

## 7. Closure decision

- **Local P1 end-to-end integration:** pending CI evidence.
- **Production P1 assurance:** not established by this local test. It requires actual Cloudflare Access approver authentication, independently administered AUPC trust roots, an independently operated timestamp/transparency verifier, production binding review and a separately approved deployment plan.
- **Stripe/USDC:** remain out of scope until the local integration is green and a separate payment-security review is completed.

Do not merge this integration PR or deploy it to production until the workflow is green and the report has been updated from actual CI logs.
