import test from "node:test";
import assert from "node:assert/strict";
import {
  assertIssuerDelegationGrant,
  assertIssuerIdentityScope,
  assertSovereignIssuerIdentity,
  canonicalizeIssuerTrustDescriptor,
} from "../src/crypto/sovereign-issuer-identity.ts";

const activeIdentity = () => ({
  schema: "aston.crypto.issuer-identity",
  schema_version: "1.0.0",
  tenant_id: "tenant-alpha",
  issuer_id: "issuer-alpha",
  status: "active",
  created_at: "2026-12-09T10:00:00.000Z",
  activated_at: "2026-12-09T10:01:00.000Z",
  allowed_environments: ["staging", "production"],
  allowed_workloads: ["aston-worker", "decision-engine"],
  allowed_purposes: ["aupc-receipt", "decision-certificate"],
});

test("Q0.5.1 accepts an active issuer identity with explicit scopes", () => {
  assert.doesNotThrow(() => assertSovereignIssuerIdentity(activeIdentity()));
});

test("Q0.5.1 denies a tenant or issuer identity substitution", () => {
  const identity = activeIdentity() as any;
  assert.throws(() => assertIssuerIdentityScope(identity, {
    tenant_id: "tenant-other", issuer_id: "issuer-alpha",
    environment: "production", workload_id: "aston-worker", purpose: "aupc-receipt",
  }), /identity_mismatch/);
  assert.throws(() => assertIssuerIdentityScope(identity, {
    tenant_id: "tenant-alpha", issuer_id: "issuer-other",
    environment: "production", workload_id: "aston-worker", purpose: "aupc-receipt",
  }), /identity_mismatch/);
});

test("Q0.5.1 requires active status and explicit environment/workload/purpose grants", () => {
  const identity = activeIdentity() as any;
  for (const status of ["pending", "suspended", "revoked"]) {
    assert.throws(() => assertIssuerIdentityScope({ ...identity, status }, {
      tenant_id: identity.tenant_id, issuer_id: identity.issuer_id,
      environment: "production", workload_id: "aston-worker", purpose: "aupc-receipt",
    }), /not_active/);
  }
  assert.throws(() => assertIssuerIdentityScope(identity, {
    tenant_id: identity.tenant_id, issuer_id: identity.issuer_id,
    environment: "development", workload_id: "aston-worker", purpose: "aupc-receipt",
  }), /scope_not_granted/);
  assert.throws(() => assertIssuerIdentityScope(identity, {
    tenant_id: identity.tenant_id, issuer_id: identity.issuer_id,
    environment: "production", workload_id: "unknown-worker", purpose: "aupc-receipt",
  }), /scope_not_granted/);
  assert.throws(() => assertIssuerIdentityScope(identity, {
    tenant_id: identity.tenant_id, issuer_id: identity.issuer_id,
    environment: "production", workload_id: "aston-worker", purpose: "unknown-purpose",
  }), /scope_not_granted/);
});

test("Q0.5.1 rejects unknown fields, duplicate scopes, and active identities without activation time", () => {
  const identity = activeIdentity() as any;
  assert.throws(() => assertSovereignIssuerIdentity({ ...identity, private_key: "never" }), /fields_invalid/);
  assert.throws(() => assertSovereignIssuerIdentity({
    ...identity, allowed_purposes: ["aupc-receipt", "aupc-receipt"],
  }), /purposes_invalid/);
  assert.throws(() => assertSovereignIssuerIdentity({ ...identity, activated_at: null }), /activation_missing/);
});

test("Q0.5.1 explicit delegation must remain within parent tenant and scope", () => {
  const parent = activeIdentity() as any;
  const grant = {
    schema: "aston.crypto.issuer-delegation",
    schema_version: "1.0.0",
    tenant_id: "tenant-alpha",
    grant_id: "grant-001",
    delegator_issuer_id: "issuer-alpha",
    delegate_issuer_id: "issuer-agent-01",
    allowed_environments: ["staging"],
    allowed_workloads: ["aston-worker"],
    allowed_purposes: ["aupc-receipt"],
    valid_from: "2026-12-09T10:02:00.000Z",
    valid_until: "2026-12-10T10:02:00.000Z",
    approved_by: "security-approver",
    approval_reference: "approval-001",
    revoked_at: null,
  };
  assert.doesNotThrow(() => assertIssuerDelegationGrant(grant, parent));
  assert.throws(() => assertIssuerDelegationGrant({
    ...grant, allowed_purposes: ["aupc-receipt", "root-admin"],
  }, parent), /exceeds_parent_scope/);
  assert.throws(() => assertIssuerDelegationGrant({
    ...grant, tenant_id: "tenant-other",
  }, parent), /descriptor_invalid/);
});

test("Q0.5.1 canonical descriptor serialization is independent of object key order", () => {
  assert.equal(
    canonicalizeIssuerTrustDescriptor({ b: 2, a: { y: 1, x: 0 } }),
    canonicalizeIssuerTrustDescriptor({ a: { x: 0, y: 1 }, b: 2 }),
  );
});
