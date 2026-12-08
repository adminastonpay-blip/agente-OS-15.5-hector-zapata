# DecisionCertificate durable signer — issuer-scoped contract

Status: proposed, non-operational contract. No production wiring, key creation, secret,
binding, database migration, or deployment is authorized by this document.

## Decisions required before implementation

1. **Issuer identity:** provision an immutable `issuer_id` out of band for each
   authoritative issuer. It must not be inferred from request headers, tenant input,
   Worker URL, deployment name, or a caller-supplied certificate field. The selected
   issuer must be part of the signed DecisionCertificate payload.
2. **Key namespace:** `key_id` is unique only within `issuer_id`. Every registry
   lookup must require both values and reject mismatches. A registry deployment that
   currently has a single issuer still must enforce the pair at its API boundary.
3. **Signer contract:** the signer returns explicit `issuer_id`, `key_id`, and
   `algorithm=Ed25519` metadata plus a signature operation. A signature without
   matching metadata is rejected. No silent algorithm downgrade is permitted.
4. **Timestamp contract:** the verifier receives the digest of the complete,
   finalized certificate and the claimed issue time. It must independently verify
   external evidence and return the digest it actually verified. A local timestamp,
   `issued_at`, or unverified OTS adapter response is not trusted time.
5. **Provider selection:** keep the interface vendor-neutral. Local development
   signing is test-only. A production KMS/HSM provider is blocked until an operator
   selects a vendor, confirms Ed25519 support and custody/rotation controls, and
   approves a deployment-specific integration.

## Compatibility and rollout boundary

- Existing certificates remain readable and retain their existing
  `LEGACY_UNVERIFIED` / `INDETERMINATE` classifications.
- This contract does not alter `issueCertificate`, the current verifier, registry
  routes, `Env`, Wrangler configuration, or production resources.
- No new certificate may be reported `VALID` until issuer-scoped key resolution,
  independent signature verification, and trusted timestamp verification all pass.
- The existing AUPC OpenTimestamps adapter is not assumed to be a deployed
  DecisionCertificate timestamp service.

## Required adversarial tests before wiring

- Same `key_id` under two issuers never cross-resolves.
- Missing, malformed, or mismatched `issuer_id` fails closed.
- Signer metadata mismatch, unsupported algorithm, malformed signature, and signer
  outage fail closed without unsigned persistence.
- Timestamp digest mismatch, stale/pending proof, unavailable verifier, and invalid
  proof never produce `VALID`.
- Revoked/compromised keys and tenant mismatch never produce `VALID`.
- Legacy certificate fixtures remain readable and non-VALID.

## Explicitly out of scope

No KMS vendor choice, key generation, secret creation, Worker binding, registry
deployment, schema migration, production issuer activation, or production rollout.
