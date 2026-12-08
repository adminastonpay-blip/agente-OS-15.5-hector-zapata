# DecisionCertificate Durable Ed25519 Signing Contract

Status: design contract only — not implemented or enabled.

## Purpose

Define the compatibility boundary for moving newly issued DecisionCertificates from ephemeral per-issuance keys to a durable, independently resolvable Ed25519 signing identity.

This document does not authorize a production rollout, secret creation, key registration, Durable Object binding, schema change, migration, or deployment.

## Current verified state

- `src/provenance/certificate.ts` creates a fresh signing identity for each certificate through `generateAgentIdentity()`.
- The current identity helper prefers ML-DSA-65 when available and otherwise generates ECDSA P-256. It does not persist a stable public key or key identifier.
- `src/provenance/decision-certificate-verifier.ts` supports Ed25519 only and requires a certificate `key_id`, a trusted public-key resolver, and independently verified timestamp evidence before returning VALID.
- `src/do/sovereign-key-registry.ts` stores public Ed25519 key material and append-only lifecycle events. Its resolver currently accepts `key_id` only.
- Existing historical certificates must remain readable and classified as `LEGACY_UNVERIFIED` or `INDETERMINATE`; they must not be rewritten or retroactively upgraded.

## Target certificate signing profile

New certificates intended for independent verification use one explicit profile:

- `sig_alg: "Ed25519"`
- `key_id`: stable, non-secret identifier assigned during an approved key-registration ceremony.
- The exact canonical certificate payload includes `key_id` and `sig_alg` before signing. The `signature` field is excluded from the signed payload.
- The signature is produced by a signer provider whose key identity is fixed for the lifetime of the provider instance. No per-certificate key generation and no silent algorithm downgrade.
- A signature failure aborts issuance. It must never fall back to an unsigned certificate, a different algorithm, or a newly generated key.

The signer interface should expose only the public metadata needed by the issuer (`algorithm`, `key_id`) and a `sign(data)` operation. Private key bytes must remain inside the selected provider boundary.

## Key custody and registration

Preferred production direction:

1. Use a non-exportable KMS/HSM-backed Ed25519 key where the selected provider supports the required algorithm.
2. Keep the signer implementation behind the existing `SignatureProvider` boundary; do not bundle a cloud SDK or assume a specific vendor.
3. Register only the raw public key, fingerprint, issuer identity, lifecycle timestamps and approval evidence in the sovereign key registry.
4. Require an independently authorized actor and approver for registration/activation, preserving the registry's separation-of-duties checks.
5. Resolve the key through the independent registry at verification time; never trust a public key supplied by the certificate itself.

A local PKCS#8 secret-backed provider may be used for isolated tests or a controlled non-production rehearsal only after its custody and non-exportability limitations are explicit. It is not equivalent to an HSM/KMS key.

## Compatibility and rollout boundary

- Do not change the existing certificate issuer until the durable signer is configured, registered, independently resolvable, and covered by adversarial tests.
- Do not silently keep issuing ephemeral ECDSA/ML-DSA certificates while labeling them as independently verifiable.
- Do not add a production binding or secret in this stage.
- Do not change D1/R2 schemas or rewrite existing certificate rows.
- Existing certificate consumers must continue to read historical payloads.
- New Ed25519 issuance may be enabled only in a later, separately reviewed change with an explicit rollout gate and a safe failure mode.

## Required implementation tests

The later implementation PR must include tests proving:

1. A stable `key_id` and Ed25519 algorithm are embedded before canonical signing.
2. The verifier accepts the exact signed payload and rejects any modified certificate field.
3. A missing signer, missing key ID, wrong algorithm, signer/key-ID mismatch, or signing error fails closed.
4. No new certificate is persisted if signing fails.
5. The issuer never generates a fresh keypair per certificate.
6. A registered ACTIVE key can be resolved; unknown/unavailable registry states remain INDETERMINATE.
7. Revoked, retired, wrong-tenant, malformed, and mismatched-key cases cannot become VALID.
8. Legacy unsigned and ephemeral ECDSA/ML-DSA certificates remain readable and never become VALID by inference.
9. No private key material is sent to or stored by the registry.
10. No production binding, secret, schema, migration, or deployment is introduced by the isolated implementation PR.

## Open decisions before implementation

- Confirm the canonical issuer identifier and whether the existing registry's global `key_id` lookup is sufficient or must be extended to bind `issuer_id` explicitly.
- Confirm the trusted timestamp evidence source for DecisionCertificates; the OTS adapter PR is only an SDK bridge and is not a deployed timestamp verifier.
- Select the approved key custody provider and key-rotation/compromise procedure.
- Define the explicit non-production rollout gate without changing current production issuance.

## Non-goals

This contract does not claim quantum resistance, HSM deployment, operational trust-registry availability, trusted timestamp availability, or production VALID status. It does not modify ASTON OS 15.5 architecture or migrate code to another repository.
