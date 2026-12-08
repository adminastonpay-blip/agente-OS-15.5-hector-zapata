# Independent Regulator Verifier — Runtime Adapter Contract

**Status:** first implementation slice; isolated source/tests only.
**No deployment:** this change does not configure Cloudflare service bindings, trust roots, secrets, or production resources.

## Components added

- `src/sdk/independent-regulator.ts`: portable verifier adapter around the existing pure `verifyAupcReceipt` core. It has no ASTON network client, credentials, persistence, or signing ability.
- `src/routes/proof-verify.ts`: public, read-only `POST /v1/proof/verify` adapter.
- `AUPC_TRUST_REGISTRY`: optional private service binding for trusted public-key resolution.
- `AUPC_TIMESTAMP_VERIFIER`: optional private service binding for cryptographic timestamp/transparency validation.
- Focused SDK and route tests under `tests/`.

## Request

```json
{
  "schema_version": "1.0.0",
  "evidence_package": {
    "schema_version": "1.0.0",
    "receipt": { "...": "complete signed Ed25519 attestation envelope" },
    "timestamp_proof": { "...": "opaque proof consumed by independent verifier" },
  }
}
```

The receipt must be the complete signed envelope. The request cannot supply a public key or a boolean claiming that a timestamp is trusted. Unknown request fields are rejected.

## Private trust service contracts

### Key registry

The Worker sends `POST /v1/keys/resolve` to the configured `AUPC_TRUST_REGISTRY` service binding:

```json
{ "key_id": "key-id" }
```

Expected response:

```json
{
  "ok": true,
  "key": {
    "key_id": "key-id",
    "algorithm": "Ed25519",
    "public_key_raw_b64url": "base64url-encoded-32-byte-key",
    "status": "active",
    "valid_from": "2026-12-01T00:00:00.000Z",
    "valid_until": null,
    "revoked_at": null,
    "compromise_effective_at": null
  }
}
```

The registry lookup contract accepts only `key_id`; it does not currently select a trust bundle. The registry is a trust authority boundary. It must derive its result from an append-only, historically validated key lifecycle and a trust root provisioned out-of-band. It must not accept caller-provided public keys as trust anchors. Missing/corrupt/conflicting registry history must fail closed. Trust-bundle selection remains a separate, unimplemented contract and must not be implied by this endpoint.

### Timestamp/transparency verifier

The Worker sends `POST /v1/timestamps/verify` to the configured `AUPC_TIMESTAMP_VERIFIER` service binding:

```json
{
  "receipt_id": "receipt-id",
  "envelope": { "...": "complete signed envelope" },
  "proof": { "...": "opaque timestamp/transparency proof" }
}
```

Expected response:

```json
{
  "ok": true,
  "timestamp": {
    "verified": true,
    "timestamp": "2026-12-05T11:01:00.000Z",
    "envelope_digest": "64-lowercase-hex-sha256",
    "source": "independent-timestamp-source"
  }
}
```

The verifier service must cryptographically validate the supplied proof and establish that its timestamp binds the SHA-256 digest of the complete canonical envelope, including signature bytes. It must not trust a caller-supplied `verified` flag, timestamp, digest, or source string. The Worker checks the response shape and then the existing AUPC core independently recomputes and compares the envelope digest.

The existing `OTS_VERIFIER` binding used for audit-anchor verification is not automatically assumed to implement this AUPC timestamp contract. Do not wire it here without proving exact proof-format and digest-binding compatibility.

## SDK trust model

A regulator imports `verifyAupcEvidencePackage` and supplies an `IndependentTrustProvider` implementation:

- `resolvePublicKey` must use regulator-controlled trust roots and independently authenticated registry history.
- `verifyTimestampProof` must validate the proof with an independently selected timestamp/transparency verifier.
- Neither callback may trust key or timestamp claims merely because they appear inside the submitted evidence package.

The SDK does not ship an ASTON trust root and does not silently bootstrap trust from the receipt issuer. This is intentional: independent verification is only as independent as the verifier's trust configuration and proof validators.

## Decisions and transport

- `VALID`: the existing core validated the envelope signature, key state at trusted time, and complete-envelope timestamp digest using the configured trust providers.
- `INVALID`: the evidence is demonstrably malformed or the signature/policy-time check is invalid.
- `INDETERMINATE`: required trust or timestamp evidence is unknown, unavailable, or ambiguous.
- `200`: completed VALID / INVALID / INDETERMINATE decision.
- `503`: required trust dependency unavailable or malformed service response.
- `400`: malformed/unsupported evidence package.
- `405`: unsupported method.

A valid signature is not proof that an external-world action occurred. The current core does not fetch and independently validate every referenced evidence object, operation trace, or audit anchor. Those checks must remain explicitly out of scope/not checked until a separate evidence-verification profile is implemented.

## Operational status and release gates

At the current repository baseline, both trust service bindings are optional and no production binding configuration is added. Consequently, the hosted route returns `503` with `INDETERMINATE` until both services are implemented, independently reviewed, and deliberately configured. This is the intended fail-closed behavior, not a successful production verification.

The SDK can be tested offline with synthetic keys and test-only trust callbacks. That proves the code path can verify Ed25519 receipts; it does not prove production trust, timestamp anchoring, regulator acceptance, or deployment.

Before enabling the route in any environment:

1. Implement and threat-model the append-only key registry and historical key projection.
2. Implement and independently test the timestamp/transparency proof verifier.
3. Validate key compromise, ordinary revocation, rotation, and historical verification semantics.
4. Run the SDK in a separate process with regulator-controlled trust material and no ASTON credentials.
5. Run route/SDK adversarial tests, typecheck, and the repository CI suite.
6. Review request-size/rate limits and ensure the global SAFETY rate-limit dependency is operational.
7. Obtain explicit authorization before changing service bindings, secrets, Cloudflare resources, or deploying.

No migrations or deployment are part of this change.
