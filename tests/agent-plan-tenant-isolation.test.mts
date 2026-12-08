import test from "node:test";
import assert from "node:assert/strict";
import { listPlans, getPlanDetail, approvePlan, executePlan } from "../src/agents/governed.ts";

const alphaPlan = {
  id: "plan-shared-id",
  tenant: "tenant-alpha",
  agent_id: "agent-alpha",
  goal: "alpha confidential plan",
  created_by: "actor-tenant-alpha",
  status: "pending_approval",
  budget_calls: 5,
  budget_cost: 10,
  used_calls: 0,
  used_cost: 0,
};

const alphaAction = {
  id: "action-alpha",
  plan_id: "plan-shared-id",
  tenant: "tenant-alpha",
  action: "read",
  object_type: "fixture",
  payload: "{}",
};

function fixtureDb() {
  const calls: Array<{ kind: string; sql: string; args: unknown[] }> = [];
  const DB = {
    prepare(sql: string) {
      let args: unknown[] = [];
      const statement: any = {
        bind(...values: unknown[]) { args = values; return statement; },
        async all() {
          calls.push({ kind: "all", sql, args });
          if (sql.includes("FROM access_policies")) {
            return { results: [{ id: "policy-agent-plan-approver", role: "*", object_type: "agent_plan", action: "execute", purpose: "agent", clearance: "*", effect: "allow" }] };
          }
          if (sql.includes("FROM agent_plans")) {
            return { results: args[0] === "tenant-alpha" ? [alphaPlan] : [] };
          }
          if (sql.includes("FROM agent_actions")) {
            return { results: args[0] === "tenant-alpha" ? [alphaAction] : [] };
          }
          return { results: [] };
        },
        async first() {
          calls.push({ kind: "first", sql, args });
          if (sql.includes("FROM agent_plans")) {
            return args[0] === "tenant-alpha" && args[1] === alphaPlan.id ? alphaPlan : null;
          }
          return null;
        },
        async run() {
          calls.push({ kind: "run", sql, args });
          return { success: true, meta: { changes: 1 } };
        },
      };
      return statement;
    },
  };
  return { DB, calls };
}

const identity = (tenant: string, roles = ["executor"]) => ({
  actor: `actor-${tenant}`,
  method: "access" as const,
  tenant,
  roles,
  clearance: "confidential" as const,
});

test("AGENT-TEN-01 / plan listing is scoped to the caller tenant", async () => {
  const { DB, calls } = fixtureDb();
  const alpha = await listPlans({ DB } as any, identity("tenant-alpha") as any);
  const beta = await listPlans({ DB } as any, identity("tenant-beta") as any);
  assert.deepEqual(alpha.map((plan: any) => plan.id), ["plan-shared-id"]);
  assert.deepEqual(beta, []);
  assert.ok(calls.every((call) => call.sql.includes("WHERE tenant = ?")));
  assert.deepEqual(calls.map((call) => call.args[0]), ["tenant-alpha", "tenant-beta"]);
});

test("AGENT-TEN-02 / plan detail hides a colliding plan ID owned by another tenant", async () => {
  const { DB, calls } = fixtureDb();
  const alpha = await getPlanDetail({ DB } as any, identity("tenant-alpha") as any, "plan-shared-id");
  const beta = await getPlanDetail({ DB } as any, identity("tenant-beta") as any, "plan-shared-id");
  assert.equal(alpha?.tenant, "tenant-alpha");
  assert.deepEqual(alpha?.actions.map((action: any) => action.id), ["action-alpha"]);
  assert.equal(beta, null);
  const betaPlanLookup = calls.find((call) =>
    call.kind === "first" && call.args[0] === "tenant-beta"
  );
  assert.ok(betaPlanLookup);
  assert.match(betaPlanLookup.sql, /WHERE tenant = \? AND id = \?/);
  assert.equal(calls.some((call) =>
    call.sql.includes("FROM agent_actions") && call.args[0] === "tenant-beta"
  ), false);
});

test("AGENT-TEN-03 / another tenant cannot approve or execute a colliding plan ID", async () => {
  const { DB, calls } = fixtureDb();
  await assert.rejects(
    () => approvePlan({ DB } as any, identity("tenant-beta", ["agent_approver"]) as any,
      "plan-shared-id", { approve: true, reason: "cross-tenant attempt" }),
    /plan not found/,
  );
  await assert.rejects(
    () => executePlan({ DB } as any, identity("tenant-beta") as any, "plan-shared-id"),
    /plan not found/,
  );
  assert.equal(calls.some((call) => call.kind === "run"), false);
  assert.ok(calls.every((call) =>
    !call.sql.includes("FROM agent_plans") || call.sql.includes("WHERE tenant = ? AND id = ?")
  ));
});

test("AGENT-TEN-04 / missing tenant scope returns no plans and cannot resolve a plan", async () => {
  const { DB } = fixtureDb();
  assert.deepEqual(await listPlans({ DB } as any, identity("") as any), []);
  assert.equal(await getPlanDetail({ DB } as any, identity("") as any, "plan-shared-id"), null);
});


test("AGENT-APPROVAL-SELF-01 / plan creator cannot approve their own plan", async () => {
  const { DB, calls } = fixtureDb();
  await assert.rejects(
    () => approvePlan({ DB } as any, identity("tenant-alpha", ["agent_approver"]) as any,
      "plan-shared-id", { approve: true, reason: "self approval attempt" }),
    /requester_cannot_approve_own_plan/,
  );
  assert.equal(calls.some((call) => call.kind === "run" &&
    (call.sql.includes("INSERT INTO agent_plan_approvals") || call.sql.includes("UPDATE agent_plans"))), false);
});
