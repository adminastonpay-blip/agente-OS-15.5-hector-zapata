# ASTON Q0.5.2.2 — Authenticated Issuer Lifecycle Gateway

Status: implementation branch; not deployed; production readiness not claimed.

## Scope

This slice adds a private Worker gateway in front of the Q0.5.2 append-only issuer identity Durable Object. It does not change existing production resources or migrate data.

## Trust boundary

- The Worker derives the operator and tenant from the verified Cloudflare Access identity. The request body cannot select the tenant or override the committing actor.
- A commit requires the dedicated `issuer_admin` Access role.
- Approval signing requires a separate verified Access identity with the `approver` role.
- The approver cannot approve an action attributed to the same actor.
- Approval tokens are Ed25519-signed, short-lived (90 seconds), issuer/audience scoped, tenant scoped, and bound to the exact command digest and approval ID.
- The commit handler verifies the token, rebuilds the canonical command using the authenticated actor and tenant, and passes the event to the ledger. The ledger remains the final authority for sequence, transition, append-only, and hash-chain checks.
- The tenant selects the Durable Object instance. The tenant identifier in the command is always overwritten from verified identity.
- Missing store or signing configuration fails closed.

## API

- `GET /v1/issuer-identities/history?issuer_id=...`: authenticated tenant-scoped history read.
- `POST /v1/issuer-identities/approve`: verified Access approver signs an exact command for a distinct actor. Body: `{ actor_id, approval_id, command }`. Returns a short-lived `approval_token` and the command's ledger version/previous hash.
- `POST /v1/issuer-identities/commit`: verified Access `issuer_admin` commits the approved command. Body: `{ command, approval_id, approval_token }`.

The approval step obtains the ledger head before signing. If another event is appended before commit, the ledger rejects the stale version/hash; the operator must obtain a fresh approval for the new command.

## Explicit limitations / next assurance gates

- Access application policies must be configured out-of-band so only the intended operator and approver groups can reach these routes. This code does not create or modify Cloudflare Access policies.
- The signing key and public verification key must be provisioned and matched out-of-band. This slice does not create secrets, KMS keys, IAM, or billable resources.
- The gateway uses the existing SafetyApprover token cryptographic format but does not create a durable SafetyInterlock pending-approval record for issuer changes. Approval is the explicit signed call to the dedicated approve endpoint; a later assurance slice should add durable approval-request state, expiry, cancellation, and independent reviewer evidence.
- The route is not deployed or live-tested. The Wrangler bindings in this branch are configuration declarations only.
- No claim is made that AUPC/PCE consumes these events yet. That integration remains a separate gate.

## Validation required

- TypeScript and Wrangler dry-runs for production and isolated staging configurations.
- Unit tests for dedicated role separation, self-approval rejection, exact command binding, tenant binding, token tampering, and idempotent retry.
- Miniflare tests against the actual Durable Object for ledger head, stale approvals, restart persistence, and concurrent append behavior.
- External review of Access policy, key custody, and route exposure before any deployment.
