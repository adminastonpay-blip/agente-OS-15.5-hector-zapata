# ASTON P0 — Local D1 Proof-Carrying Execution Results

**Status:** PASS — dedicated local D1 integration workflow completed successfully  
**Scope:** local-only D1 marker write, one-use signed permit, SHA-256 evidence, AUPC signature verification  
**Production impact:** none  
**Payments:** Stripe and USDC explicitly excluded

## 1. Verified execution

The dedicated GitHub Actions workflow completed successfully on the PR merge-test commit. It ran the actual Wrangler local Worker with a local Miniflare/workerd D1 binding; this was not a mocked adapter or an in-memory substitute.

| Item | Verified value |
|---|---|
| PR | [#193 — P0 local D1 implementation](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/pull/193) |
| Implementation branch head | `531c463085b32afa7644af3d56fe23b63603342a` |
| CI merge-test commit | `a9ad5f01e3fe1fe25398300bd35377fd111d8a82` |
| Workflow run | [48010677406](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/48010677406) |
| Job | `p0-local-d1` — [job logs](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/48010677406/job/147287566200) |
| Node | `v22.23.5` |
| npm | `10.9.9` |
| Wrangler | `4.171.0` (locked dependency) |
| TypeScript source check | PASS |
| P0 integration tests | 4 passed, 0 failed |
| Total test duration | 13.9 seconds |
| Sandbox teardown | Completed; the test teardown removed the unique temporary config, ephemeral key file and D1 persistence directory |

## 2. Cryptographic and database evidence

The successful first execution produced:

- Operation ID: `fa32abb3-821b-4368-a321-ff67ed48eca5`
- Permit ID: `446fb87f-0919-474f-9ee1-476119d155a7`
- Trace ID: `03f958e4-63a5-4630-a34a-77cc7e517967`
- **result_digest:** `7dfaeb9b82c23dde15c609f212d2fbba4821adf734ff386df03acc668095fe0c`
- **AUPC payload digest:** `8907e0e5c0693e030ca604ccf3f542a088e4bc28c63c0aef0ebdb7ebcf40ce20`
- AUPC Ed25519 signature verification: `true`
- Sequential replay response: HTTP `409`, reason `permit_replay`
- D1 counts immediately after the happy path: 1 permit consumption, 1 marker, 1 evidence record

The test recomputed the SHA-256 digest from the canonical result statement, checked that the signed AUPC bound the same result digest and trace ID, and verified the AUPC signature using the ephemeral public key held by the test runner.

## 3. Adversarial test outcomes

| Test | Result |
|---|---|
| Real local D1 insert + read-back + digest + AUPC + signature verification | PASS |
| Same permit submitted a second time | PASS — HTTP 409; no second marker |
| Expired permit | PASS — HTTP 403; no database side effect |
| Altered action payload | PASS — denied |
| Invalid Ed25519 permit signature | PASS — denied |
| Concurrent reuse of one permit | PASS — exactly one HTTP 201 and one HTTP 409 |

After the concurrent replay test, the assertions verified final D1 counts of exactly 2 permit consumptions, 2 markers and 2 evidence records: one successful operation from the sequential scenario and one from the concurrent scenario. No rejected attempt created an additional record.

## 4. Atomicity and failure semantics

The adapter submits permit consumption and marker insertion in one D1 `batch()` with unique constraints on permit and operation IDs. The concurrency test verified that competing submissions with the same signed permit produced at most one committed action.

Evidence persistence and AUPC issuance occur only after the marker is read back. A post-commit evidence/signing failure returns `UNKNOWN`; the adapter does not automatically repeat the side effect.

## 5. Isolation controls

- The P0 Worker is a separate test entrypoint and is not imported by `src/index.ts`.
- Production `wrangler.toml`, production D1 bindings, and production Worker code were not modified.
- Wrangler configuration is generated in a unique temporary directory and binds a synthetic local D1 database; no `remote = true` setting is present.
- Ed25519 permit and AUPC keys are generated for each test run and stored only in a temporary `.dev.vars` file with mode `0600`.
- D1 persistence and generated configuration are removed by test teardown.
- Only synthetic marker data is written.
- No Stripe, USDC, wallet, payment rail, customer data, production D1, production Durable Object or deployment was used.

## 6. Captured CI log

Relevant output from the completed job:

```text
P0_RESULT {
  "operation_id":"fa32abb3-821b-4368-a321-ff67ed48eca5",
  "permit_id":"446fb87f-0919-474f-9ee1-476119d155a7",
  "trace_id":"03f958e4-63a5-4630-a34a-77cc7e517967",
  "result_digest":"7dfaeb9b82c23dde15c609f212d2fbba4821adf734ff386df03acc668095fe0c",
  "aupc_payload_digest":"8907e0e5c0693e030ca604ccf3f542a088e4bc28c63c0aef0ebdb7ebcf40ce20",
  "receipt_signature_verified":true,
  "replay_status":409,
  "database_counts":{"permit_consumptions":1,"action_markers":1,"adapter_evidence":1}
}
# tests 4
# pass 4
# fail 0
```

Full log: [GitHub Actions job 147287566200](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/48010677406/job/147287566200).

## 7. Scope boundary and next gate

This demonstrates a real, local database action authorized by a signed, action-bound one-use permit, with durable local evidence and a cryptographically verified AUPC receipt. It does **not** yet establish production readiness, remote D1 safety, a production trust registry, an independently trusted timestamp, or an end-to-end connection to the existing production AUPC proof-source route.

PR #193 remains a draft and is not merged. No payment provider integration is authorized by this result. Stripe and USDC remain out of scope until the local proof implementation is reviewed and the next integration gate is explicitly approved.
