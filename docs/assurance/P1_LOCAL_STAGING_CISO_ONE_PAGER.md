# ASTON P1 — CISO Technical One-Pager

**Subject:** Cryptographic approver authorization and AUPC evidence verification  
**Assurance scope:** Local P1 integration test (staging-style, isolated)  
**Status:** Local test milestone passed; production identity and external trust gates remain open.

## Executive summary

ASTON's P1 test path demonstrates that a sensitive local D1 action can be gated by a short-lived, cryptographically signed approver JWT, an action-bound one-use execution permit, and a signed AUPC receipt that an independent verifier can check. The recorded test evidence is 12/12 governance tests, 1/1 full integration test, and AUPC verifier result `VALID` under ephemeral test trust material.

This is evidence of the tested local cryptographic path. It is **not** proof of real-person authentication, Cloudflare Access, MFA, production key custody, an externally trusted timestamp, remote staging, or a real external side effect.

## 1. How the approver JWT is validated

1. A pending approval is created for a specific tenant and proposed action.
2. The local test harness retrieves the pending approval context from the actual SafetyInterlock SQLite Durable Object.
3. A synthetic local approver signs a compact JWT using an ephemeral Ed25519 key pair (JWT algorithm `EdDSA`). The token identifies issuer `aston-p1-local-staging-issuer`, audience `aston-safety-interlock`, and has a maximum 90-second lifetime.
4. SafetyInterlock verifies the signature against the configured test public key and enforces the expected issuer, audience, time window, approver role, tenant ID, approval ID, and exact action digest. The approval must still be pending and unexpired; the update is guarded against replay/races.
5. Invalid signature, issuer, audience, expired token, tenant mismatch, action mismatch, or invalid approval state is rejected (fail closed).
6. After approval, ControlGate checks the persisted approval context and issues a short-lived permit bound to the tenant and canonical action digest. The local D1 adapter verifies the permit immediately before the allowed synthetic write and atomically consumes it with that write.

The test private key is generated for the run, stored only in temporary local test configuration with restrictive file permissions, and removed by teardown. The production approval route remains Cloudflare Access-only. The local test issuer is not a production identity provider and does not assert a human identity or MFA.

## 2. How AUPC is verified

1. The local adapter reads back the committed synthetic row and derives deterministic evidence, including the action/result digests and trace identifiers.
2. The P1 proof route issues a signed AUPC receipt binding the tenant, actor, operation, approval governance, action digest, adapter result digest, evidence reference, and trace context.
3. The receipt is persisted through the local AUPC receipt-store Durable Object.
4. The independent regulator SDK validates the receipt signature against the test trust provider, checks key validity and tenant binding, validates the receipt/evidence digests and required bindings, and verifies the separately signed timestamp proof supplied by the test harness.
5. The verifier returns `VALID` only when all checks in that configured test trust context succeed. Missing or untrusted trust/timestamp inputs must not be represented as a production-valid proof; verification must fail closed or return an indeterminate result according to the verifier contract.

The test timestamp is signed by a separate ephemeral test authority. It is not an external TSA, public transparency service, or independently operated production timestamp infrastructure. The test AUPC key registry is also supplied by the local harness, not a production root-of-trust deployment.

## 3. Recorded evidence

- P1 governance: **12/12 passed** — [GitHub Actions run #48023393457](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/48023393457).
- P1 full integration: **1/1 passed**, execution outcome `EXECUTED`, AUPC verifier `VALID` — [GitHub Actions run #48023393308](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/48023393308).
- Secret-history scan: passed on the recorded commit — [run #48023393335](https://github.com/adminastonpay-blip/agente-OS-15.5-hector-zapata/actions/runs/48023393335).
- Detailed test scope and limitations: [P1 Full Integration Results](P1_FULL_INTEGRATION_RESULTS.md).

These are the recorded results for the previously tested commit. They must not be presented as reruns on a later PR head unless the workflow results confirm that.

## 4. Residual risks and production gates

| Area | Local test evidence | Production gate still required |
|---|---|---|
| Approver identity | Synthetic local identity + Ed25519 JWT | Cloudflare Access JWT/JWKS validation and real MFA signal |
| Signing keys | Ephemeral test keys | Approved production KMS/HSM custody, rotation and revocation |
| AUPC trust | Test key registry | Independently governed trust roots and lifecycle controls |
| Timestamp | Separate ephemeral test signer | External, independently operated timestamp/transparency verification |
| Execution | Allowlisted synthetic local D1 marker | Isolated remote staging integration and evidence from real approved adapters |
| Deployment | Local Wrangler/workerd test only | Reviewed production bindings, threat model, operational runbooks and explicit release approval |

## CISO conclusion

The local P1 milestone demonstrates a coherent cryptographic authorization-and-evidence chain under controlled test conditions. It is a meaningful engineering validation, but it is not a production security certification or proof of MFA. Keep the local issuer confined to tests, retain Cloudflare Access as the production identity boundary, and do not enable payments or production execution until the outstanding trust, identity, timestamp, and deployment gates are independently validated.
