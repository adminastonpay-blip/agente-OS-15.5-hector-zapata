# ASTON OS 15.5 — API_KEY consumer inventory

**Evidence basis:** source inspection of `main` at the current repository state.  
**Scope:** source-code references only. This document does not claim to enumerate deployed external clients.  
**Safety:** no secret values were read, changed, rotated, or deployed.

## Executive finding

The source inventory is broader than the authentication module and its regression test alone. In addition to the privileged Bearer path and the legacy sensor fallback in `src/auth.ts`, `src/economy/x402.ts` directly treats the same Bearer `API_KEY` as a successful payment signal. `src/mcp/governance.ts` has an indirect configuration dependency on whether `env.API_KEY` is present.

This is a source-code inventory, not evidence that any particular external sensor currently uses the fallback.

## Secret definitions

| Binding | Definition | Meaning |
|---|---|---|
| `API_KEY` | `src/types.ts`, optional secret | Privileged administrative Bearer credential; also currently used by x402 payment gate and legacy sensor fallback |
| `SENSOR_API_KEY` | `src/types.ts`, optional secret | Dedicated sensor credential, preferred for `X-Sensor-Key`; fallback to `API_KEY` remains if absent |

## Runtime consumer matrix

| # | File / symbol | Classification | Credential behavior | Effective behavior / risk |
|---|---|---|---|---|
| 1 | `src/auth.ts` — `authenticate()`, Bearer branch | Direct authentication consumer | `Authorization: Bearer <API_KEY>` | Produces `admin` + `executor`, tenant `default`, confidential clearance, sovereign plan. Privileged path. |
| 2 | `src/auth.ts` — `authenticate()`, sensor branch | Legacy fallback consumer | `X-Sensor-Key` accepts `SENSOR_API_KEY`; if absent, falls back to `API_KEY` | Produces sensor-only identity, tenant `ops`, secret clearance. Legacy fallback keeps the privileged key usable as a sensor credential until dedicated key is configured. |
| 3 | `src/auth.ts` — `authenticate()`, dedicated sensor branch | Direct authentication consumer | `X-Sensor-Key: <SENSOR_API_KEY>` | Sensor-only identity. If configured `SENSOR_API_KEY` equals `API_KEY`, sensor authentication fails closed. Dedicated sensor key is not accepted as Bearer admin auth. |
| 4 | `src/economy/x402.ts` — `paymentSatisfied()` | Direct non-authentication consumer | Accepts `Authorization: Bearer <API_KEY>` as `paid: true`, method `api-key` | **Important coupling:** possession of the privileged administrative key satisfies the current x402-style payment gate. The file describes this as a soft/demo ledger; it is not proof of real settlement. |
| 5 | `src/mcp/governance.ts` | Indirect configuration dependency | Calls `authenticate(req, env)`; also checks `!env.API_KEY` for a minimal-profile exception | Not a second key validator, but behavior depends on whether the shared privileged key is configured. |
| 6 | `tests/auth-sensor-key.test.mts` | Regression test only | Exercises dedicated sensor key, fallback, privilege separation and fail-closed equality | Test fixture values only; not a deployed consumer. |

## Classification

- **Direct authentication:** privileged Bearer in `src/auth.ts`; sensor header dedicated/fallback logic in the same function.
- **Direct non-authentication use:** `src/economy/x402.ts` treats the Bearer key as payment satisfied.
- **Indirect dependency:** `src/mcp/governance.ts` checks whether the API key is configured and calls the central authenticator.
- **Tests:** `tests/auth-sensor-key.test.mts`.
- **External consumers:** unknown until separately inventoried in deployment and operational systems.

## Security implications and required decisions

### P0 — resolve x402 coupling

The current `paymentSatisfied()` accepts the privileged Bearer API key as a payment signal. This should be reviewed as a separate design decision. Administrative authentication and payment entitlement should not be coupled by default. Do not remove this behavior silently: identify routes that depend on it, define a replacement entitlement/proof mechanism, and add regression tests before changing it.

### P0 — inventory external sensor clients

Repository code cannot establish which real sensors or collectors use the fallback. Collect:
- sensor/agent inventory and owner;
- environment (staging / production);
- agent version and credential class;
- expected header (`X-Sensor-Key`);
- last-seen successful authentication evidence, without logging secret values;
- confirmation that the dedicated `SENSOR_API_KEY` is installed and differs from `API_KEY`.

### P1 — retire fallback only after evidence

1. Confirm dedicated sensor secret is configured in every applicable environment using approved read-only secret metadata checks; never reveal the value.
2. Migrate each sensor and verify sensor-only role / tenant scope.
3. Observe zero legitimate fallback use for an agreed deprecation window.
4. Decide and test x402 entitlement replacement independently.
5. Prepare rollback and client-owner sign-off.
6. Remove fallback in a separate reviewed PR.
7. Rotate privileged `API_KEY` only after every consumer has an approved replacement and a separate change is authorized.

## External consumer inventory — not verified by repository search

| Consumer class | Current evidence | Required evidence |
|---|---|---|
| Cloudflare Worker secrets per environment | Not inspected in this source review | Read-only confirmation of binding presence, never secret value |
| External sensor agents / collectors | Not enumerated in repository | Owner, version, header and last-seen auth class |
| CI workflows / release scripts | No runtime proof of active consumer from this inventory | Search workflow files and secret references |
| Operator scripts / cron | Unknown | Inventory deployed automation and owners |
| Shopify/browser code | No proof of active use from this inventory | Verify no privileged secret is exposed client-side |
| Third-party integrations | Unknown | Integration registry, credential scope and owner |

## Change restrictions

This inventory does not authorize secret rotation, Cloudflare changes, production deployment, or fallback removal. Those require a separately approved change after evidence is complete.
