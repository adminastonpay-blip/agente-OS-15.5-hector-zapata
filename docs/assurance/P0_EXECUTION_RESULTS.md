# ASTON P0 — Local D1 Proof-Carrying Execution Results

**Status:** PASS — dedicated local D1 integration workflow completed successfully on the amended implementation  
**Scope:** local-only D1 marker write, one-use signed test permit, SHA-256 evidence, local AUPC signature verification  
**Production impact:** none  
**Payments:** Stripe and USDC explicitly excluded

## 1. Verified execution

The dedicated GitHub Actions workflow completed successfully on the amended PR merge-test commit. It ran the actual Wrangler local Worker with a local Miniflare/workerd D1 binding; this was not a mocked adapter or an in-memory substitute.

| Item | Verified value |
|---|---|
| PR | [#193 — P0 local D1 implementation](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/pull/193) |
| Implementation branch head | `9c175b8d4290ae90f884a46b05b3ff5ceed8765e` |
| CI merge-test commit | `85e36498ac617b6d635755fdc5eb0f657f7a7aa1` |
| Workflow run | [48011207228](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/48011207228) |
| Job | `p0-local-d1` — [job logs](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/48011207228/job/147289450665) |
| Node | `v22.23.5` |
| npm | `10.9.9` |
| Wrangler | `4.171.0` (locked dependency) |
| TypeScript source check | PASS |
| P0 integration tests | 4 passed, 0 failed |
| Total test duration | 13.0 seconds |
| Sandbox teardown | Completed; test teardown removed the unique temporary config, ephemeral key file and D1 persistence directory |

## 2. Cryptographic and database evidence

The successful first execution produced:

- Operation ID: `7f26dc2a-0a12-4a2b-8ba0-d45968c55457`
- Permit ID: `e0b21039-ab0e-490e-abd0-653a57cfce90`
- Trace ID: `1bee2b3c-2325-44a3-bf92-5b47a2013c01`
- **result_digest:** `c52e6c659d86216423581ba41171c055f3f7626d0464f70d6798e606e0374f46`
- **AUPC payload digest:** `ae647b7a7d0a138be9ef5b85e856e27bd451a92167032f291d303eb8b7f1378d`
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

After the concurrent replay test, assertions verified final D1 counts of exactly 2 permit consumptions, 2 markers and 2 evidence records: one successful operation from the sequential scenario and one from the concurrent scenario. No rejected attempt created an additional record.

## 4. Atomicity and failure semantics

The adapter submits permit consumption and marker insertion in one D1 `batch()` with unique constraints on permit and operation IDs. The concurrency test verified that competing submissions with the same signed permit produced at most one committed action.

Evidence persistence and AUPC issuance occur only after the marker is read back. A post-commit evidence/signing failure returns `UNKNOWN`; the adapter does not automatically repeat the side effect.

## 5. Exact governance boundary

This is an adapter-level P0 proof using an **ephemeral test permit issuer**. The AUPC explicitly identifies that source and records:

- `authorization_source = ephemeral_p0_test_issuer`
- `control_gate = not_exercised_in_p0_adapter_test`
- `safety_interlock = not_exercised_in_p0_adapter_test`

The receipt does not claim that the production Control Gate or SafetyInterlock authorized this operation. Connecting the adapter to the existing production governance path is a separate integration gate and is not part of this P0 result.

## 6. Isolation controls

- The P0 Worker is a separate test entrypoint and is not imported by `src/index.ts`.
- Production `wrangler.toml`, production D1 bindings, and production Worker code were not modified.
- Wrangler configuration is generated in a unique temporary directory and binds a synthetic local D1 database; no `remote = true` setting is present.
- Ed25519 permit and AUPC keys are generated for each test run and stored only in a temporary `.dev.vars` file with mode `0600`.
- D1 persistence and generated configuration are removed by test teardown.
- Only synthetic marker data is written.
- No Stripe, USDC, wallet, payment rail, customer data, production D1, production Durable Object or deployment was used.

## 7. Captured CI log

Relevant output from the completed amended run:

```text
P0_RESULT {
  "operation_id":"7f26dc2a-0a12-4a2b-8ba0-d45968c55457",
  "permit_id":"e0b21039-ab0e-490e-abd0-653a57cfce90",
  "trace_id":"1bee2b3c-2325-44a3-bf92-5b47a2013c01",
  "result_digest":"c52e6c659d86216423581ba41171c055f3f7626d0464f70d6798e606e0374f46",
  "aupc_payload_digest":"ae647b7a7d0a138be9ef5b85e856e27bd451a92167032f291d303eb8b7f1378d",
  "receipt_signature_verified":true,
  "replay_status":409,
  "database_counts":{"permit_consumptions":1,"action_markers":1,"adapter_evidence":1}
}
# tests 4
# pass 4
# fail 0
```

Full log: [GitHub Actions job 147289450665](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/48011207228/job/147289450665).

## 8. Scope boundary and next gate

This demonstrates a real local D1 database action enforced by a signed, action-bound, one-use **test** permit, with stored evidence and a cryptographically verified local AUPC receipt. It does **not** establish production readiness, remote D1 safety, a production trust registry, an independently trusted timestamp, or end-to-end integration with the existing production Control Gate, SafetyInterlock or AUPC proof-source route.

PR #193 remains a draft and is not merged. No payment provider integration is authorized by this result. Stripe and USDC remain out of scope until the local proof implementation is reviewed and the next integration gate is explicitly approved.
