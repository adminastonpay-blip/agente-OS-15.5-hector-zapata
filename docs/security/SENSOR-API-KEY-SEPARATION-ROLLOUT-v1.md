# ASTON OS — Sensor API Key Separation & Rollout v1

## Purpose

Separate the credential presented through `X-Sensor-Key` from the administrative/payment credential `API_KEY`, without interrupting existing sensors during the code rollout.

## Code behavior

- `API_KEY` remains the Bearer credential for the existing privileged API-key identity. This change does not rename, rotate, remove, or weaken it.
- `SENSOR_API_KEY` is an optional dedicated secret for the `X-Sensor-Key` header.
- When `SENSOR_API_KEY` is configured, only that value is accepted for sensor authentication.
- When `SENSOR_API_KEY` is absent, the existing `API_KEY` sensor fallback remains active for compatibility. This is a deliberate transition state, not the desired final configuration.
- A sensor credential receives only the existing `sensor` role; it does not grant `admin` or `executor`.
- The dedicated sensor credential is not accepted as a Bearer administrator credential.

## Safe rollout sequence

1. Review and merge this code change only after CI and security review pass.
2. Deploy only under a separately approved release action; this PR does not authorize deployment.
3. Inventory every authorized sensor and confirm its supported secret-update procedure. Do not request or record secret values in tickets, chat, logs, or source control.
4. Generate a dedicated high-entropy sensor credential in the approved secret manager and distribute it to authorized sensor owners through their existing secure channel.
5. Update and verify every sensor client to send the dedicated value in `X-Sensor-Key`. Keep the Worker variable `SENSOR_API_KEY` unset during this client migration so the legacy fallback remains available.
6. After sensor owners confirm readiness, configure `SENSOR_API_KEY` as a Cloudflare Worker secret in a separately approved operation.
7. Verify sensor authentication with sanitized evidence and verify that the administrative Bearer path remains functional.
8. Only after successful verification may the legacy sensor use of `API_KEY` be considered retired. Do not rotate or remove `API_KEY` as part of this procedure.

## Explicit non-goals

- No change to `API_KEY` value, binding type, or existing consumers.
- No Cloudflare setting, secret, binding, or Worker change in this PR.
- No deployment, production test, migration, or architecture change.
- No assumption that the sensor inventory is complete; the owner must confirm all consumers before enabling the dedicated secret.

## Rollback

If the dedicated sensor secret causes authentication failures, remove/unset only the `SENSOR_API_KEY` setting through an separately approved operator action. The code then returns to the legacy `API_KEY` fallback. Do not expose either credential while diagnosing the failure.
