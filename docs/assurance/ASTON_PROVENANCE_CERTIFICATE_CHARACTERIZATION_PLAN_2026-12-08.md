# Provenance Certificate Characterization Plan

**Date:** 2026-12-08  
**Status:** Proposal only — no runtime changes  
**Scope:** Decision Provenance certificates, separate from AUPC receipts

## Executive finding

The current Decision Provenance certificate is not yet an independently verifiable trust artifact. Its TypeScript interface makes `signature` and `sig_alg` optional. `issueCertificate()` creates a fresh identity for each certificate, signs a selected canonical payload when signing succeeds, catches signing/key-generation errors, and persists the certificate even when no signature is present. The certificate does not persist a stable public-key identifier, public key, or issuer trust reference.

This is an evidence-integrity and assurance gap. The inspected code does **not** establish that AUPC receipts share this behavior; AUPC remains a separate implementation and must remain untouched.

## Call graph and consumer inventory

| Component | Observed use | Current interpretation |
|---|---|---|
| `src/provenance/replay.ts` | `recordDecision()` calls `issueCertificate()`; embeds result in `DecisionPackage.certificate` | Certificate is attached to a package; replay validates package content hash, not the certificate signature |
| `src/routes/provenance.ts` — `POST /v1/provenance/decide` | Returns `pkg.certificate` to caller | Returns certificate data; no independent signature verification in this route |
| `src/routes/provenance.ts` — `GET /v1/provenance/package` | Returns stored package | Embedded certificate is returned as stored; no signature verification observed |
| `src/routes/provenance.ts` — `GET /v1/provenance/certificate` | Calls tenant-scoped `getCertificate()`, then returns result | Tenant filter exists; no signature verification observed before return |
| `src/routes/risk.ts` — `POST /v1/risk/underwrite` | Returns `pkg.certificate`; uses its `decision_id` as policy decision ID | Uses certificate identifier, not a verified signature result |

Targeted repository search found no other in-repository consumers of `issueCertificate()` or explicit consumers that verify `DecisionCertificate.signature`. This is a bounded source search, not proof about external consumers or deployed integrations.

## Exact behaviors requiring characterization

1. **Signer unavailable:** key generation/signing can throw; catch block permits persistence without a signature.
2. **Signature absent:** interface permits missing `signature` and `sig_alg`; retrieval returns stored content without a verification verdict.
3. **Ephemeral signer:** fresh key material is generated per certificate; no stable public-key reference is attached to the record.
4. **Payload coverage:** current signed payload covers decision ID, input hash, context hash, outcome, replay key, and issued-at time. It does not directly include every certificate field (for example tenant, actor, question, policy version, model, evidence hash list); some are indirectly represented by hashes, but that binding must be specified and tested rather than assumed.
5. **Tenant boundary:** `getCertificate()` queries by both certificate ID and tenant. Tests should preserve and verify this boundary.
6. **Independent verification:** no provenance certificate verifier or key resolver was observed in the inspected path. A returned object must not be described as cryptographically verified merely because it contains a signature field.
7. **Package replay:** replay recomputes package hash and outcome hash; it does not verify the certificate signature. These are distinct integrity checks.

## Proposed characterization tests — test-only, isolated

Add tests in a dedicated provenance certificate suite, using deterministic synthetic fixtures and injected signer/resolver dependencies where feasible. Do not change production behavior in this phase.

| Test | Setup | Required observation |
|---|---|---|
| Signer unavailable | Inject key-generation/signing failure | Record current behavior explicitly; assert the resulting artifact is not classified as verified |
| Missing signature | Fixture with both signature fields absent | Must yield an explicit non-verified state in the future verification contract; never infer validity |
| Partial signature metadata | Signature present but algorithm or key reference absent | Must not be accepted as independently verifiable |
| Stable key reference | Signed fixture with known key ID and resolver | Verification must resolve the expected public key; unknown key must be non-valid |
| Payload tampering | Change each security-relevant field independently | Verification must detect any field not covered by the signed canonical payload |
| Tenant binding | Verify a certificate under a different tenant | Must not disclose or validate cross-tenant content |
| Historical compatibility | Load existing unsigned and legacy-shaped fixtures | Preserve readability; classify honestly without silently upgrading trust |
| Consumer semantics | Exercise decide, package, certificate, and underwrite response paths | Responses distinguish stored/present from verified; no caller treats presence as proof |

The suite must use synthetic keys and data only. It must not call production endpoints, access secrets, mutate production data, or require live Cloudflare resources.

## Contract decisions required before any runtime fix

- Define whether certificate issuance failure should fail the decision-recording operation or return a clearly non-authoritative record. Do not choose implicitly.
- Define a stable issuer/key reference and a trusted public-key resolution model before claiming independent verification.
- Define the exact canonical signed payload and bind tenant, actor, decision, evidence/context hashes, policy/model metadata, and issuance time as required by the intended assurance level.
- Define verifier outcomes (recommended: `VALID`, `INVALID`, `INDETERMINATE`) and make missing/unknown trust material non-valid.
- Keep legacy records readable and distinguish legacy/unverifiable from valid; do not rewrite historical records.
- Keep Decision Provenance certificate semantics separate from AUPC receipt semantics.

## Non-regression boundaries

This proposal does not modify or migrate:
- AUPC receipt issuance, Ed25519 verification, trust bundles, timestamps, or historical fixtures;
- Control Gate, SafetyInterlock, one-use permits, or P1 governance;
- Durable Execution, D1/DO schemas, Wrangler bindings, routes, or production configuration;
- existing crypto helpers, key custody, secrets, dependencies, or deployment workflows.

## Exit criteria for this phase

- Consumer inventory reviewed.
- Characterization suite drafted and run in isolated local tests.
- Existing AUPC tests and fixtures remain byte-for-byte untouched.
- Findings and test outcomes recorded separately from production assurance claims.
- Any runtime remediation proposed as a separate, minimal PR and performed only after explicit approval.

## Evidence limitations

This plan is based on static source inspection and targeted repository search as of 2026-12-08. No tests were executed as part of this characterization, no production deployment or live endpoint was inspected, and no external consumer inventory was available.
