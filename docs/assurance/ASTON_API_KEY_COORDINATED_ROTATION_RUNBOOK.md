# ASTON API_KEY — Coordinated Rotation Runbook

**Status:** Preparation only. No credential has been generated, changed, rotated, or revoked.  
**Environment:** Production Worker `agente-os-15-5-hector-zapata`.  
**Purpose:** Replace a plain-text privileged credential with a Cloudflare Worker secret while preserving existing integrations and ASTON OS 15.5 behavior.

## 1. Confirmed code behavior

Static inspection of `src/auth.ts`, `src/types.ts`, and `tests/auth-sensor-key.test.mts` established:

- A matching `Authorization: Bearer <API_KEY>` authenticates as tenant `default` with roles `admin` and `executor`.
- The sensor endpoint accepts `X-Sensor-Key` using `SENSOR_API_KEY` when configured.
- If `SENSOR_API_KEY` is absent, the current code retains a legacy fallback to `API_KEY` for sensor compatibility.
- The code rejects a configured `SENSOR_API_KEY` equal to `API_KEY`.
- Existing tests explicitly preserve the legacy sensor fallback during rollout.

The payment path has separate `PAYMENT_API_KEY` semantics and tests; do not reuse the privileged API key for payment authentication.

## 2. Required separation model

| Credential | Intended use | Required identity/permission |
|---|---|---|
| `API_KEY` | Existing privileged Bearer integrations during transition | Admin/executor, default tenant — high impact |
| `SENSOR_API_KEY` | Sensor heartbeat/ingest via `X-Sensor-Key` | Sensor-only role |
| `PAYMENT_API_KEY` | Payment-specific header `X-Payment-Key` | Payment-only validation path |

Never make these values equal. Never place credential values in source code, Wrangler `[vars]`, GitHub files, issue comments, logs, chat, or reports. Store production values as Cloudflare Worker secrets.

## 3. Consumer inventory — must be completed before rotation

The source code does not enumerate all deployed callers. The operator must identify and verify:

- Cloudflare Worker callers and internal service integrations.
- CI workflows and repository/environment secrets.
- Shopify theme/app integrations and any draft or published storefront configuration.
- Sensor devices, gateways, and heartbeat agents.
- External enterprise connectors and API clients.
- Scheduled jobs, monitoring, health checks, and operational scripts.
- Staging/test environments and any legacy clients still using the shared key.

For each consumer record: owner, environment, authentication header, tenant/scope, update mechanism, validation test, rollback path, and last successful use. Do not copy the secret into the inventory.

## 4. Safe rotation sequence

### Phase A — prepare (no production changes)

1. Confirm the authorized operator, maintenance window, incident contact, and rollback decision-maker.
2. Inventory all consumers and identify whether any still use the legacy sensor fallback.
3. Confirm that a dedicated `SENSOR_API_KEY` is configured and distinct from `API_KEY`, or plan the sensor transition before revocation.
4. Identify all privileged Bearer callers and their update mechanisms.
5. Prepare sanitized before/after evidence and a health-check matrix.
6. Ensure a replacement credential can be stored as a Cloudflare Worker secret without exposing its value in command history, logs, or chat.

### Phase B — stage separation

1. Configure a dedicated sensor secret in the intended non-production environment.
2. Validate sensor-only access with `X-Sensor-Key`.
3. Verify the sensor secret cannot authenticate as admin via Bearer.
4. Verify the privileged API key is rejected on the sensor header once the dedicated sensor key is configured.
5. Run the existing focused sensor-auth and payment-key tests.
6. Confirm the exact deployed Worker and environment names before any deployment action.

### Phase C — production coordinated rotation

Only after explicit approval:

1. Create a new high-entropy privileged API credential using the approved secure generation path.
2. Update all privileged callers through their approved secret stores.
3. Add/update the Cloudflare Worker binding as a **secret**, not a plain-text variable.
4. Validate authentication for each consumer and a safe health-check route.
5. Confirm sensors use their dedicated secret and payments use their separate credential.
6. Revoke/remove the old plain-text binding and invalidate the old credential.
7. Confirm old-key rejection and new-key success.
8. Review Cloudflare audit/authentication telemetry for unexpected use.
9. Record timestamps, operator, change IDs, test results, and sanitized evidence only.

Do not perform partial revocation while any known caller still depends on the old key.

## 5. Rollback criteria

Stop and roll back the change if:
- any critical caller cannot authenticate with the replacement;
- sensors lose heartbeat/ingest;
- payment authentication regresses;
- tenant or role attribution changes unexpectedly;
- health checks or authorization tests fail;
- the exact target Worker/environment cannot be established.

Rollback must not restore a credential known or suspected to be exposed. Use a newly generated replacement credential and reconfigure affected clients. Keep the old credential revoked once containment is confirmed.

## 6. Acceptance checklist

- [ ] Complete consumer inventory and named owners.
- [ ] Dedicated sensor secret configured and distinct.
- [ ] Payment credential remains separate.
- [ ] All privileged callers updated.
- [ ] New privileged credential stored only as Worker secret.
- [ ] Old plain-text binding removed.
- [ ] Old credential rejected.
- [ ] New credential accepted by authorized callers.
- [ ] Sensor-only role verified; admin role rejected for sensor key.
- [ ] Existing security tests pass.
- [ ] Health checks and tenant isolation verified.
- [ ] Audit evidence captured without secret values.
- [ ] Rollback and incident contacts confirmed.

## 7. Explicit non-regression boundaries

- No migration, rewrite, or replacement of ASTON OS 15.5.
- No changes to Control Gate, SafetyInterlock, AUPC, Ed25519 verification, or action authorization semantics.
- No change to public routes or workers.dev settings in this runbook.
- No Shopify theme publication.
- No production credential generation, binding change, deployment, or revocation without separate explicit approval.
- Preserve least privilege, tenant isolation, default deny, human approval, and auditability.

**Current disposition:** rotation is prepared but not executed. The observed plain-text privileged credential must be treated as potentially exposed. Coordinate and approve the full transition before making production changes.
