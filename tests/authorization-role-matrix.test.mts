import test from "node:test";
import assert from "node:assert/strict";
import type { Identity } from "../src/types";
import { anonymousIdentity, authorizeApiRequest } from "../src/security/mvsp-access.ts";

const identities: Record<string, Identity> = {
  anonymous: anonymousIdentity(),
  viewer: { actor: "viewer", method: "access", tenant: "tenant-a", roles: ["viewer"], clearance: "internal" },
  executor: { actor: "executor", method: "access", tenant: "tenant-a", roles: ["executor"], clearance: "internal" },
  admin: { actor: "admin", method: "access", tenant: "tenant-a", roles: ["admin", "executor"], clearance: "confidential" },
  policy_admin: { actor: "policy-admin", method: "access", tenant: "tenant-a", roles: ["policy_admin"], clearance: "confidential" },
  issuer_admin: { actor: "issuer-admin", method: "access", tenant: "tenant-a", roles: ["issuer_admin"], clearance: "confidential" },
  issuer_auditor: { actor: "issuer-auditor", method: "access", tenant: "tenant-a", roles: ["issuer_auditor"], clearance: "confidential" },
  approver: { actor: "approver", method: "access", tenant: "tenant-a", roles: ["approver"], clearance: "confidential" },
  sensor: { actor: "sensor", method: "sensor", tenant: "ops", roles: ["sensor"], clearance: "secret" },
  apikey: { actor: "apikey:test", method: "apikey", tenant: "default", roles: ["admin", "executor"], clearance: "confidential" },
};

function req(method: string, path: string, headers?: Record<string, string>) {
  return new Request(`https://aston.test${path}`, { method, headers });
}

function decision(role: string, method: string, path: string, headers?: Record<string, string>) {
  return authorizeApiRequest(req(method, path, headers), path, identities[role]);
}

test("role matrix: private reads are available to verified identities, never anonymous callers", () => {
  assert.deepEqual(decision("anonymous", "GET", "/v1/engineering/audit"), {
    allowed: false, status: 401, error: "authentication_required",
  });
  for (const role of ["viewer", "executor", "admin", "policy_admin", "sensor", "apikey"]) {
    assert.deepEqual(decision(role, "GET", "/v1/engineering/audit"), { allowed: true }, role);
  }
});

test("role matrix: ordinary writes require admin or executor capability", () => {
  for (const role of ["anonymous", "viewer", "policy_admin", "sensor"]) {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const expected = role === "anonymous"
        ? { allowed: false, status: 401, error: "authentication_required" }
        : { allowed: false, status: 403, error: "privileged_role_required" };
      assert.deepEqual(decision(role, method, "/v1/operations/run"), expected, `${role} ${method}`);
    }
  }
  for (const role of ["executor", "admin", "apikey"]) {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      assert.deepEqual(decision(role, method, "/v1/operations/run"), { allowed: true }, `${role} ${method}`);
    }
  }
});

test("role matrix: policy mutation is isolated to policy_admin capability", () => {
  assert.deepEqual(decision("anonymous", "POST", "/v1/access/policies"), {
    allowed: false, status: 401, error: "authentication_required",
  });
  for (const role of ["viewer", "executor", "admin", "sensor", "apikey"]) {
    assert.deepEqual(decision(role, "POST", "/v1/access/policies"), {
      allowed: false, status: 403, error: "privileged_role_required",
    }, role);
  }
  assert.deepEqual(decision("policy_admin", "POST", "/v1/access/policies"), { allowed: true });
});

test("role matrix: explicit public endpoints remain public without granting private access", () => {
  assert.deepEqual(decision("anonymous", "GET", "/health"), { allowed: true });
  assert.deepEqual(decision("anonymous", "HEAD", "/v1/capabilities"), { allowed: true });
  assert.deepEqual(decision("anonymous", "POST", "/v1/chat"), { allowed: true });
  assert.deepEqual(decision("anonymous", "POST", "/v1/operations/run"), {
    allowed: false, status: 401, error: "authentication_required",
  });
});

test("presented but unverified credentials never downgrade to anonymous access", () => {
  for (const headers of [
    { Authorization: "Bearer invalid" },
    { "Cf-Access-Jwt-Assertion": "invalid.jwt.value" },
    { "X-Sensor-Key": "invalid" },
  ]) {
    assert.deepEqual(decision("anonymous", "GET", "/health", headers), {
      allowed: false, status: 401, error: "invalid_credentials",
    });
  }
});

test("role composition is explicit: policy_admin alone is not executor and sensor is not privileged", () => {
  const policyAndViewer: Identity = {
    ...identities.policy_admin, roles: ["policy_admin", "viewer"],
  };
  const sensorAndViewer: Identity = {
    ...identities.sensor, roles: ["sensor", "viewer"],
  };
  assert.deepEqual(
    authorizeApiRequest(req("POST", "/v1/operations/run"), "/v1/operations/run", policyAndViewer),
    { allowed: false, status: 403, error: "privileged_role_required" },
  );
  assert.deepEqual(
    authorizeApiRequest(req("POST", "/v1/operations/run"), "/v1/operations/run", sensorAndViewer),
    { allowed: false, status: 403, error: "privileged_role_required" },
  );
});

test("issuer lifecycle writes require distinct dedicated Cloudflare Access roles", () => {
  assert.deepEqual(decision("anonymous", "POST", "/v1/issuer-identities/approve"), {
    allowed: false, status: 401, error: "authentication_required",
  });
  assert.deepEqual(decision("approver", "POST", "/v1/issuer-identities/approve"), { allowed: true });
  assert.deepEqual(decision("issuer_admin", "POST", "/v1/issuer-identities/approve"), {
    allowed: false, status: 403, error: "privileged_role_required",
  });
  assert.deepEqual(decision("anonymous", "POST", "/v1/issuer-identities/commit"), {
    allowed: false, status: 401, error: "authentication_required",
  });
  assert.deepEqual(decision("issuer_admin", "POST", "/v1/issuer-identities/commit"), { allowed: true });
  assert.deepEqual(decision("approver", "POST", "/v1/issuer-identities/commit"), {
    allowed: false, status: 403, error: "privileged_role_required",
  });
  assert.deepEqual(decision("apikey", "POST", "/v1/issuer-identities/commit"), {
    allowed: false, status: 403, error: "privileged_role_required",
  });
});

test("issuer identity history is limited to explicitly scoped Access readers", () => {
  assert.deepEqual(decision("anonymous", "GET", "/v1/issuer-identities/history"), {
    allowed: false, status: 401, error: "authentication_required",
  });
  for (const role of ["apikey", "viewer", "executor", "sensor"]) {
    assert.deepEqual(decision(role, "GET", "/v1/issuer-identities/history"), {
      allowed: false, status: 403, error: "privileged_role_required",
    }, role);
  }
  assert.deepEqual(decision("issuer_admin", "GET", "/v1/issuer-identities/history"), { allowed: true });
  assert.deepEqual(decision("approver", "GET", "/v1/issuer-identities/history"), { allowed: true });
  assert.deepEqual(decision("issuer_auditor", "GET", "/v1/issuer-identities/history"), { allowed: true });
});
