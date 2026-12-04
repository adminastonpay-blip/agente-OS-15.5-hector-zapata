# AUPC Verifier Core v1 — Implementation Notes

**Status:** isolated verification core and adversarial tests; not a deployed endpoint.  
**Baseline:** ASTON OS 15.5 after AUPC Proof v1 (PR #100).  
**Design companion:** PR #101 — AUPC Independent Verifier trust model.

## Implemented in this change

- A read-only verification orchestrator in `src/core/aupc-verifier.ts`.
- Reuses the existing canonicalization, SHA-256, Ed25519 public-key import, and signature verification primitives in `src/core/attestation.ts`.
- Injected resolver interfaces for receipt storage, public-key registry, and independently validated timestamp evidence. The core itself performs no network calls, writes, signing, or execution.
- Explicit `VALID`, `INVALID`, and `INDETERMINATE` outcomes.
- Tenant binding between stored record and signed payload; optional expected-tenant check returns a non-disclosing indeterminate result.
- Key validity interval and compromise/revocation checks.
- A trusted timestamp is mandatory for `VALID`. The timestamp proof must cover the SHA-256 digest of the **complete canonical envelope, including its signature**, not merely the payload digest. This is necessary to reason about historical key compromise without trusting the envelope's self-reported `signed_at`.

## Test coverage added

The `test:proof` command now includes `tests/aupc-verifier.test.mts`, covering:
- valid Ed25519 receipt with independent envelope timestamp;
- missing timestamp evidence;
- timestamp proof bound to the wrong envelope digest;
- payload/signature tampering;
- tenant mismatch without receipt disclosure;
- unknown key;
- key compromised before timestamp;
- ambiguous revocation timing;
- receipt ID substitution;
- repeat verification as read-only;
- receipt storage outage.

## Explicitly not implemented

- No HTTP route or public API exposure.
- No D1 schema/migration or persistent receipt store.
- No production key registry, key lifecycle administration, or key activation.
- No timestamp/transparency provider adapter.
- No issuance idempotency or replay prevention for receipt creation.
- No Cloudflare binding, secret, resource, or deployment changes.

These are deliberately separate. The repository's operational audit documents production schema drift and unresolved health/request-guard concerns. The verifier core therefore remains an isolated, dependency-injected module until storage, trust-registry, timestamp-provider, and release gates are separately reviewed and approved.

## Verification limitations

A passing signature check establishes envelope integrity and possession of the signing key. It does not prove that the represented external operation happened, that an adapter's statement was truthful, or that referenced evidence is independently authentic. Those claims require a separately trusted observation/evidence pipeline.
