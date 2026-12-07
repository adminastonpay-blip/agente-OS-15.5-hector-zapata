# ASTON OS — Credential Separation: Public Security Overview

**Classification:** Public security overview  
**Operational rollout:** Not specified in this public document.

## Objective

ASTON's security design separates credentials by purpose and privilege so that a credential intended for a sensor or integration cannot implicitly grant administrative capabilities.

## Security principles

- Use distinct credentials for distinct trust domains and consumers.
- Grant each identity only the minimum permissions required.
- Keep privileged credentials in an approved secret manager, never in source control or client-side code.
- Inventory and verify every consumer before changing credential configuration.
- Preserve compatibility until a tested, coordinated transition is approved.
- Test both authorized and unauthorized access paths.
- Maintain a documented rollback plan and sanitized evidence.
- Do not rotate, revoke, or remove credentials without explicit approval and confirmed consumer readiness.

## Implementation and rollout status

This overview does not assert that all external consumers have been inventoried, that any credential has been rotated, or that a rollout has been deployed. Exact header contracts, fallback behavior, environment settings, client sequencing, and rollback commands are intentionally excluded from public documentation.

## Change control

Credential changes are security-sensitive operational actions. They require a separately reviewed plan, owner confirmation for every consumer, regression tests, explicit authorization, and post-change verification.

No credential values or secret-management instructions belong in this document.
