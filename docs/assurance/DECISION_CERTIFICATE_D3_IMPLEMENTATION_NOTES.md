# ASTON DecisionCertificate D3 — implementation boundary and verification notes

**Status:** isolated implementation candidate; not production-ready  
**Profile:** DC-1 / Ed25519  
**Branch:** `feat/decision-certificate-durable-signer-d3`  
**Release boundary:** local/CI only; no staging or production deployment performed

## What this change adds

- A separate opt-in API, `issueDurableDecisionCertificate()`, so existing `issueCertificate()` behavior and consumers are not silently changed.
- DC-1 certificate fields: `crypto_profile`, stable `issuer_id`, immutable `key_id`, and `sig_alg: Ed25519`.
- Domain-separated signing bytes: UTF-8 `ASTON:DecisionCertificate:DC-1\0` followed by canonical JSON of all unsigned certificate fields.
- A private Cloudflare service-binding client contract for a KMS/HSM-backed signing service. The Worker sends canonical bytes and expected issuer/key identity; it accepts only a 64-byte Ed25519 signature and an exact identity/algorithm match. It also verifies the signature locally against an out-of-band pinned raw public key (`DECISION_CERTIFICATE_SIGNER_PUBLIC_KEY_B64URL`) before persistence.
- D1-authoritative certificate and outbox records created with idempotent `CREATE TABLE IF NOT EXISTS` statements. No migration file, existing table rewrite, or production schema command is included.
- Deterministic R2 archive keys containing a tenant digest, decision ID, and certificate digest. A certificate is returned only after R2 content verification and D1 finalization.
- A reconciliation function for retrying `ARCHIVE_PENDING` records after R2 or D1 partial failures.
- DC-1-aware independent verification while retaining the previous canonicalization path for certificates that do not declare `crypto_profile: DC-1`.

## Critical integration boundary

This repository change implements the Worker-side signer client and issuance protocol. It does **not** provision or implement the external KMS/HSM signing service, create private keys, establish a trust-registry trust anchor, configure Cloudflare service bindings, or provision the dedicated R2 bucket.

The new bindings are intentionally optional in `Env` and are not configured in `wrangler.toml`. If the signer service, issuer/key identifiers, pinned public key, D1, or R2 archive is absent, DC-1 issuance fails closed. The public-key pin is public material and must be provisioned out-of-band with the signer key generation. No raw private key is stored in Worker variables, D1, R2, source control, or logs.

A separate reviewed service implementation and staging-only binding configuration are required before any end-to-end issuance can succeed outside mocks. Do not substitute a Worker secret containing raw private-key bytes.

## Persistence semantics

- D1 certificate row and outbox row are inserted in one D1 batch.
- R2 is not treated as part of a D1 transaction.
- R2 outage leaves the durable row `ARCHIVE_PENDING`; no certificate is returned.
- A verified R2 object followed by a D1 finalization failure remains pending and can be reconciled.
- An R2 digest mismatch is quarantined; the certificate is never returned.
- A D1 insert/batch failure rejects issuance.
- Duplicate tenant + replay-key requests are checked against the original request digest; conflicting reuse is rejected.

The D1 tables are additive and isolated to the new DC-1 path. Runtime DDL is used to avoid introducing a migration file; operational review must decide whether to retain this bootstrap strategy or provision the same schema out-of-band before staging.

## Test gates

The branch adds:
- `tests/durable-decision-certificate.test.mts`: missing signer, signer identity mismatch, D1 schema failure, D1 atomic batch failure, R2 outage, and success only after R2/D1 completion.
- Updates to `tests/decision-certificate-verifier.test.mts` to sign and verify the DC-1 domain-separated bytes.
- `npm run test:decision-certificate-durable` as the focused contract test command.

CI must still run the typecheck and focused tests. These tests use a fake signer and fake storage; they do not prove KMS/HSM operation, live Cloudflare D1/R2 behavior, external registry trust, or staging deployment.

## Explicit non-goals

- No changes to `src/crypto/pq.ts` or its ML-DSA/ECDSA behavior.
- No changes to AUPC signing or historical verification semantics.
- No changes to Control Gate, SafetyInterlock, routes, or existing certificate consumers.
- No D1 migration files or production database operations.
- No secrets, key provisioning, production deployment, or production configuration changes.
