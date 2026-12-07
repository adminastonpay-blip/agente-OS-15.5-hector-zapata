# x402 payment credential separation

## Security change

The x402-style payment gate must not accept the privileged `API_KEY` Bearer credential as evidence of payment.

The new design uses:
- `PAYMENT_API_KEY`: dedicated payment-entitlement secret.
- `X-Payment-Key`: request header carrying that credential.
- Return method `payment-api-key` when the dedicated credential is accepted.

The payment credential is an entitlement signal only. It does not authenticate an ASTON identity, grant roles, select a tenant, or replace the normal request authentication path.

## Fail-closed conditions

- Missing `PAYMENT_API_KEY`: the payment-key path is unavailable.
- `PAYMENT_API_KEY` equal to `API_KEY`: reject payment-key authentication.
- `PAYMENT_API_KEY` equal to `SENSOR_API_KEY`: reject payment-key authentication.
- `Authorization: Bearer <API_KEY>`: never satisfies payment.
- `Authorization: Bearer <PAYMENT_API_KEY>`: never satisfies payment; use `X-Payment-Key`.

Existing explicit `X-Payment` / `X-402-Payment` demo-proof behavior and the public discovery free-tier flags remain unchanged. The current edge ledger is still a demo ledger and does not prove real USDC settlement.

## Operational rollout (not performed by this code change)

1. Inventory any clients that relied on `Authorization: Bearer <API_KEY>` to satisfy x402.
2. Decide whether each client should use a real payment proof, an explicitly approved free tier, or the dedicated payment entitlement.
3. Generate a high-entropy `PAYMENT_API_KEY` independently from all other credentials.
4. Configure it as a Worker secret separately in each approved environment using the normal change process. Never place its value in source control, browser code, logs or issue comments.
5. Update approved clients to send `X-Payment-Key`.
6. Validate in non-production, including negative tests that the admin key and sensor key are rejected by the payment gate.
7. Deploy only after environment owners approve and the rollout plan is reviewed.

No Cloudflare secret was created, read, rotated or changed by this PR. Until the dedicated secret is configured, clients must use an existing proof/free-tier path or receive the normal payment-required response when payment is required.
