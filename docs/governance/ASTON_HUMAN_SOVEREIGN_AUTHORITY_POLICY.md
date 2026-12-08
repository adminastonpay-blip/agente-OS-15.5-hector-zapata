# ASTON Human Sovereign Authority Policy

**Status:** Proposed governance baseline — pending human review and merge  
**Scope:** ASTON OS 15.5 and ASTON Command Center  
**Change class:** Documentation only; no runtime behavior or configuration changes

## 1. Governing invariant

ASTON operates under **Human Sovereign Authority**. The designated human administrator retains ultimate authority over system governance, delegation, policy changes, and consequential operations. AI agents and automated services may act only within explicitly delegated, bounded, revocable authority.

ASTON must not become its own root of authority.

## 2. Non-delegable human controls

The system must not autonomously:
- appoint or replace its sovereign administrator;
- grant itself, another agent, or a workload broader privileges;
- weaken, disable, bypass, or rewrite Control Gate, SafetyInterlock, approval requirements, audit controls, or emergency suspension controls;
- approve its own request where separation of duties or human approval is required;
- change production policy, trust roots, signing authority, or deployment state without the required human authorization.

## 3. Delegation model

Every delegated capability must be:
- issued by an authenticated and authorized human or an explicitly approved governance authority;
- scoped to tenant, actor/workload, purpose, action, target, and permitted data;
- time-bounded and revocable;
- least-privilege and default-deny;
- enforced at the actual side-effect boundary, not merely at a planning or UI layer.

A delegated agent cannot expand or re-delegate authority unless the governing policy explicitly permits that exact delegation.

## 4. Approval and execution

Sensitive or consequential actions require explicit human approval according to policy. Approval must bind to the exact action digest and relevant context; changes to the action, target, tenant, purpose, or material parameters invalidate the approval and require a new decision.

A successful policy decision is not itself proof that an external side effect occurred. Execution adapters must validate the permit at the side-effect boundary and return independently checkable outcome evidence.

## 5. Audit and evidence

For governed actions, ASTON should preserve verifiable evidence linking:
- human administrator / approver identity and authentication context;
- delegated actor or workload identity;
- tenant, purpose, policy version, and decision;
- approval record and expiry, where applicable;
- action digest and one-use permit identifier;
- adapter identity and execution outcome;
- timestamps, trace/correlation identifiers, and evidence digest;
- signed receipt and independent verification result, where the applicable AUPC path is operational.

Do not describe a receipt as independently verifiable unless its issuer trust, key lifecycle, timestamp, and verification dependencies are actually available and tested.

## 6. Emergency authority

A designated human administrator must retain a documented means to suspend delegated execution and revoke outstanding authority. Emergency suspension must fail closed, be auditable, and must not depend on the agent being suspended.

Recovery and re-enablement require an authorized human decision and an auditable record.

## 7. Required negative tests before runtime enforcement is declared complete

Tests must demonstrate that:
1. an unauthenticated or unauthorized actor cannot change governance policy;
2. an agent cannot grant itself additional roles, scopes, or delegation rights;
3. an agent cannot approve its own protected action;
4. expired, replayed, altered, wrong-tenant, wrong-target, or wrong-action permits are rejected;
5. approval for one action cannot authorize a modified action;
6. disabling or bypassing a safety control is denied absent the required human authority;
7. emergency suspension blocks new governed side effects and revocation invalidates outstanding permits;
8. audit/evidence failure causes the configured fail-closed behavior for protected actions;
9. ordinary, already-working non-sensitive flows remain compatible.

Tests must run in isolated local environments with synthetic data and reversible side effects. No production credentials, databases, payment rails, customer data, or live infrastructure may be used for these tests.

## 8. Implementation boundaries and non-regression

This policy does not assert that every control above is currently implemented. Each control must be mapped to source code, tests, runtime configuration, and operational evidence before being marked implemented.

Implementation must be incremental and isolated:
- no migration or rewrite of ASTON OS 15.5;
- no replacement of working components;
- no change to production bindings, secrets, keys, routes, policies, or deployments;
- no activation of experimental cryptography;
- no merge or deployment implied by this document.

Any runtime change requires a separate reviewed pull request, targeted negative tests, regression tests, and explicit approval before production rollout.

## 9. Acceptance criteria

This policy is considered operationally enforced only when:
- a named human administrator and recovery path are documented;
- the authority/delegation model is mapped to actual identity and authorization code;
- Control Gate and SafetyInterlock enforce the relevant boundaries;
- protected adapters validate action-bound permits immediately before side effects;
- negative and compatibility tests pass in CI;
- audit evidence is retained and its verification dependencies are demonstrably operational;
- emergency suspension and revocation are tested;
- production configuration and deployment evidence are reviewed by an authorized human.

Until then, the status is **governance policy proposed; runtime enforcement partially evidenced / not yet certified**.
