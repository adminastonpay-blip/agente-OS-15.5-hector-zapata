import test from "node:test";
import assert from "node:assert/strict";
import { evaluateAccess, listPolicies, secureReadObjects } from "../src/access/access.ts";

function recordingDb({ policies = [], objects = [] } = {}) {
  const calls = [];
  const DB = {
    prepare(sql) {
      let args = [];
      const statement = {
        bind(...values) { args = values; return statement; },
        async all() {
          calls.push({ kind: "all", sql, args });
          if (sql.includes("FROM access_policies")) {
            const tenant = args[0];
            return { results: policies.filter((p) => p.tenant === tenant) };
          }
          if (sql.includes("FROM objects")) {
            const tenant = args[0];
            const type = args.length > 1 ? args[1] : undefined;
            return { results: objects.filter((o) =>
              o.tenant === tenant && (!type || o.type_id === type)
            ) };
          }
          return { results: [] };
        },
        async run() {
          calls.push({ kind: "run", sql, args });
          return { success: true };
        },
      };
      return statement;
    },
  };
  return { DB, calls };
}

const identity = (tenant, roles = ["viewer"]) => ({
  actor: "actor-" + tenant,
  method: "access",
  tenant,
  roles,
  clearance: "internal",
});

const policies = [
  { id: "allow-alpha", tenant: "tenant-alpha", role: "*", object_type: "*", action: "read", purpose: "*", clearance: "*", effect: "allow", row_filter: null, restricted_fields: "[]" },
  { id: "allow-beta", tenant: "tenant-beta", role: "*", object_type: "*", action: "read", purpose: "*", clearance: "*", effect: "allow", row_filter: null, restricted_fields: "[]" },
];

const objects = [
  { id: "obj-alpha", tenant: "tenant-alpha", type_id: "fixture", properties: '{"owner":"alpha"}', version: 1, created_at: 1 },
  { id: "obj-beta", tenant: "tenant-beta", type_id: "fixture", properties: '{"owner":"beta"}', version: 1, created_at: 1 },
];

test("evaluateAccess loads only the authenticated tenant policy set", async () => {
  const { DB, calls } = recordingDb({ policies });
  await evaluateAccess({ DB }, identity("tenant-alpha"), {
    action: "read", object_type: "fixture", purpose: "test",
  });
  const policyRead = calls.find((c) => c.kind === "all" && c.sql.includes("FROM access_policies"));
  assert.ok(policyRead);
  assert.match(policyRead.sql, /WHERE tenant = \?/);
  assert.equal(policyRead.args[0], "tenant-alpha");
});

test("evaluateAccess defaults to deny and writes a tenant-scoped decision", async () => {
  const { DB, calls } = recordingDb();
  const result = await evaluateAccess({ DB }, identity("tenant-alpha"), {
    action: "read", object_type: "fixture",
  });
  assert.equal(result.effect, "deny");
  assert.equal(result.reason, "no_matching_policy_default_deny");
  const audit = calls.find((c) => c.kind === "run" && c.sql.includes("INSERT INTO access_decisions"));
  assert.ok(audit);
  assert.equal(audit.args[1], "tenant-alpha");
});

test("listPolicies never returns another tenant's policies", async () => {
  const { DB, calls } = recordingDb({ policies });
  const result = await listPolicies({ DB }, identity("tenant-alpha"));
  assert.deepEqual(result.map((p) => p.id), ["allow-alpha"]);
  const read = calls.find((c) => c.sql.includes("FROM access_policies"));
  assert.equal(read.args[0], "tenant-alpha");
});

test("secureReadObjects returns only the authenticated tenant's records", async () => {
  const { DB, calls } = recordingDb({ policies, objects });
  const result = await secureReadObjects({ DB }, identity("tenant-alpha"), { type_id: "fixture" });
  assert.equal(result.allowed, true);
  assert.deepEqual(result.items.map((item) => item.id), ["obj-alpha"]);
  const objectRead = calls.find((c) => c.sql.includes("FROM objects"));
  assert.match(objectRead.sql, /WHERE tenant = \? AND type_id = \?/);
  assert.deepEqual(objectRead.args.slice(0, 2), ["tenant-alpha", "fixture"]);
});

test("secureReadObjects does not disclose rows when access policy denies", async () => {
  const { DB, calls } = recordingDb({ objects });
  const result = await secureReadObjects({ DB }, identity("tenant-alpha"), {});
  assert.equal(result.allowed, false);
  assert.deepEqual(result.items, []);
  assert.equal(calls.some((c) => c.sql.includes("FROM objects")), false);
});

test("tenant supplied as an untrusted option is not accepted as the query scope", async () => {
  const { DB, calls } = recordingDb({ policies, objects });
  await secureReadObjects({ DB }, identity("tenant-alpha"), {
    type_id: "fixture",
    tenant: "tenant-beta",
  });
  const objectRead = calls.find((c) => c.sql.includes("FROM objects"));
  assert.equal(objectRead.args[0], "tenant-alpha");
});
