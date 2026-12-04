# ASTON AUPC Proof v1

Status: prototype contract. This document does not assert production activation,
external transparency anchoring, or independently observed execution.

## Endpoint

`POST /v1/proof/issue`

The central API boundary requires an authenticated privileged identity
(`admin` or `executor`). The request body contains only a version and an
operation reference:

```json
{
  "schema_version": "1.0.0",
  "operation_id": "op_123",
  "requested_receipt": "AUPC_EXECUTION"
}
```

Caller-supplied tenant, actor, authority, policy, execution and evidence fields
are ignored. The endpoint resolves the operation through the private
`AUPC_PROOF_SOURCE` service binding, passing only the authenticated actor,
tenant and operation reference. The source must return a trusted record bound
to those values. Missing source or signing configuration fails closed.

## Signed payload

The Ed25519-signed payload contains:

- receipt type and schema version;
- unique receipt identifier and issuer;
- authenticated tenant and actor, plus authority reference;
- operation identifier and action/target SHA-256 digests;
- policy digest, ControlGate and SafetyInterlock decisions;
- human approval requirement and verified approval state;
- execution state, adapter receipt digest and outcome;
- evidence digest and bounded evidence references.

The payload is wrapped in the existing attestation envelope from
`src/core/attestation.ts`, which signs canonical JSON and binds its SHA-256
digest. The private PKCS#8 key is supplied only through
`AUPC_SIGNING_KEY_PKCS8_B64URL`; `AUPC_KEY_ID` identifies the public key.

## Trust and state rules

- `simulated` is never reported as `executed`.
- `executed` requires an adapter receipt digest and a non-unknown outcome.
- Mandatory human approval must be `verified`.
- Tenant and actor must match the trusted source record.
- A source failure, invalid record, absent signing key or signing error fails
  closed.
- A valid signature proves integrity and key possession, not the truth of
  external execution claims. The verifier must separately establish trust in
  the key and evidence source.
- External transparency anchoring and public key publication/revocation are
  not implemented in this increment.

## Required bindings (not configured by this PR)

- `AUPC_PROOF_SOURCE`: private service binding to the authoritative operation
  and evidence resolver.
- `AUPC_SIGNING_KEY_PKCS8_B64URL`: secret containing base64url PKCS#8 bytes.
- `AUPC_KEY_ID`: non-secret key identifier.

No production binding, secret, route deployment or external resource is
configured by this prototype.
