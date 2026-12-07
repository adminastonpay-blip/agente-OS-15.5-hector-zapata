# ASTON OS 15.5 — Sprint 2 RBAC Scope

**Status:** design proposal for review; not an authorization implementation.  
**Scope:** policy administration, role boundaries, least privilege and negative authorization tests.

## Finding

The current access handler exposes `POST /v1/access/policies` by calling `upsertPolicy(env, identity, body)` without checking a dedicated policy-management permission. The central privileged API-key identity currently receives both `admin` and `executor`. Therefore, the policy mutation route does not currently enforce the proposed separation between ordinary execution and policy administration.

This document records a required control. It does not claim that the route is already protected.

## Required authorization rule

Only an identity explicitly carrying `policy_admin` may create, update or delete access policies.

- `executor` alone: **deny**.
- `admin` alone: **deny by default**; no implicit inheritance into `policy_admin`.
- `viewer`, `operator`, `auditor`, `sensor`: **deny**.
- `policy_admin`: may administer policies only within the authenticated identity's tenant.
- Cross-tenant policy identifiers and mutation attempts: deny; tenant scope must come from verified identity, never request body, query string or custom tenant header.
- Policy administration must be audited with actor, tenant, action, policy ID, before/after digest, decision and timestamp.

The role is additive and narrow. Do not grant it to all administrators or executors as a compatibility shortcut.

## Proposed role catalogue

| Role | Intended capability | Explicit exclusions |
|---|---|---|
| `viewer` | Read permitted operational views | No mutations, execution or policy administration |
| `operator` | Routine operational actions within assigned scope | No policy changes, approval of own privileged actions |
| `executor` | Execute approved jobs/actions | No policy administration or approval of own execution |
| `approver` | Approve eligible requests within assigned scope | No execution of own approval; no policy administration |
| `policy_admin` | Create/update/delete tenant-scoped access policies | No automatic platform-wide or cross-tenant access |
| `auditor` | Read audit/evidence records | No mutation, execution or approval |
| `sensor` | Submit narrowly scoped telemetry | No interactive reads or administrative actions |
| `break_glass` | Time-bound emergency access under separately approved workflow | No standing assignment; mandatory reason, expiry and post-event review |

## Separation-of-duties rules

1. A requester cannot approve their own request.
2. An approver cannot execute the same request unless a separately reviewed low-risk policy explicitly permits it.
3. A policy author cannot self-approve a policy change that expands their own privileges.
4. Emergency access must be time-bound, scoped, logged and reviewed.
5. Role claims must originate from verified identity-provider configuration or an approved role-assignment workflow; never from user-controlled request headers or body fields.
6. Authorization is deny-by-default. Missing, malformed or unknown role claims grant no elevated capability.

## Implementation sequence

1. Add a centralized `hasCapability(identity, capability)` or equivalent policy gate; avoid scattering role-string checks.
2. Protect policy mutation routes before parsing or applying the mutation.
3. Keep policy reads separately permissioned; `GET /v1/access/policies` should not automatically inherit write capability.
4. Verify tenant scoping in `upsertPolicy`, including updates by policy ID; an update must not move or overwrite another tenant's policy.
5. Add positive and negative tests for every role above, missing identity, malformed role claims, cross-tenant IDs and self-approval.
6. Review every route that mutates governance, identity, credentials or security configuration.
7. Add a staged migration for existing operator identities; do not silently map `admin` or `executor` to `policy_admin`.

## Acceptance criteria

- [ ] `executor` cannot create/update/delete policies.
- [ ] `admin` without `policy_admin` cannot create/update/delete policies.
- [ ] Explicit `policy_admin` can manage policies only in its own tenant.
- [ ] Request-supplied tenant values cannot change the scope.
- [ ] Cross-tenant policy ID update/delete attempts fail without disclosure.
- [ ] Every allow and deny is audited without storing secret values.
- [ ] Self-approval and privilege-escalation scenarios are denied.
- [ ] Existing read-only access and operational execution tests remain green.

## Change boundary

This is a scope document only. No RBAC behavior, role assignment, production identity, Access JWT claims, secrets or Cloudflare configuration was changed by adding this document.
