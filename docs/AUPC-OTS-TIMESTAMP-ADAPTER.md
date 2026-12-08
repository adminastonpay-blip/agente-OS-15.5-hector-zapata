# AUPC OpenTimestamps adapter — implementation boundary

**Status:** local SDK adapter and synthetic contract tests only. This is not a deployed timestamp-verifier service.

## Purpose

`src/sdk/aupc-ots-timestamp-adapter.ts` maps the existing offline
`verifyOtsBitcoinAnchor` result to the response shape consumed by
`AUPC_TIMESTAMP_VERIFIER`. It does not implement OpenTimestamps proof parsing,
Bitcoin Core, trust-root provisioning, key registry operations, or service
deployment.

## Verification conditions

The adapter returns `ok: true` only when the injected OTS verifier returns
`VALID` and the result contains all of the following:

- the digest of the complete canonical signed AUPC envelope, recomputed by the
  adapter and equal to the verifier evidence digest;
- `aupc_signature_verified: true`;
- an OTS/Bitcoin anchor with a positive Bitcoin block time, block height, and
  observed confirmations meeting the verifier's policy;
- explicit timestamp semantics: `bitcoin_header_time_estimate`.

The timestamp is the Bitcoin block header time estimate. It is not an exact
wall-clock creation time and must not be described as one.

## Failure behavior

- OTS proof pending, Bitcoin node unavailable/unsynchronized, missing trusted
  checkpoint, insufficient confirmations, or ambiguous trust: `INDETERMINATE`.
- Malformed receipt, digest mismatch, or invalid cryptographic proof:
  `INVALID`.
- An incomplete or internally inconsistent `VALID` result is downgraded to
  `INDETERMINATE`.

The adapter does not accept a caller-supplied `verified` flag, timestamp,
digest, or source string as proof.

## Required external implementation before runtime integration

A separate operator must provide and review:

1. A pinned and audited OpenTimestamps proof engine that parses the exact
   `.ots` bytes offline and verifies the complete operation graph.
2. A locally operated, synchronized Bitcoin Core node and independently
   provisioned network genesis/checkpoint/anti-rollback state.
3. A versioned confirmation policy.
4. An independently trusted AUPC signature/key-status verifier.
5. An isolated service wrapper implementing
   `POST /v1/timestamps/verify` and returning only the strict contract after
   the checks above.

No `AUPC_TIMESTAMP_VERIFIER` binding is added to Wrangler, no secrets or trust
roots are provisioned, and no Cloudflare resource or production Worker is
changed by this SDK adapter.
