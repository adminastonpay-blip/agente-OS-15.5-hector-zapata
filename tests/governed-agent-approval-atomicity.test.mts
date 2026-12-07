import test from "node:test";
import assert from "node:assert/strict";
import { approvePlan, executePlan } from "../src/agents/governed.ts";

const PLAN_ID = "plan-atomicity-fixture";
const TENANT = "tenant-atomicity-fixture";

function fixtureDb(initialStatus = "pending_approval") {
  const state: any = {
    plan: {
      id: PLAN_ID, tenant: TENANT, agent_id: "agent-fixture", goal: "controlled task",
      status: initialStatus, budget_calls: 5, budget_cost: 10, used_calls: 0, used_cost: 0,
    },
    approvals: [],
    failApprovalInsert: false,
    failExecutionConsume: false,
  };

  const DB: any = {
    prepare(sql: string) {
      let args: any[] = [];
      const statement: any = {
        sql,
        get args() { return args; },
        bind(...values: any[]) { args = values; return statement; },
        async all() {
          if (sql.includes("FROM access_policies")) {
            return { results: [{
              id: "policy-allow", tenant: TENANT, role: "*", object_type: "agent_plan",
              action: "execute", purpose: "agent", clearance: "*", effect: "allow", priority: 100,
            }] };
          }
          if (sql.includes("FROM agent_actions")) return { results: [] };
          return { results: [] };
        },
        async first() {
          if (sql.includes("FROM agent_plans")) return { ...state.plan };
          if (sql.includes("FROM agent_plan_approvals")) {
            const approval = state.approvals.find((item: any) =>
              item.tenant === args[0] && item.plan_id === args[1] &&
              item.consumed_at === null && item.expires_at > args[2]
            );
            return approval ? { ...approval } : null;
          }
          return null;
        },
        async run() {
          if (sql.includes("INSERT INTO access_decisions")) return { success: true, meta: { changes: 1 } };
          if (sql.includes("UPDATE agent_plans SET status = ?, used_calls")) {
            if (state.plan.status === "executing") {
              state.plan.status = args[0];
              state.plan.used_calls = args[1];
              state.plan.used_cost = args[2];
              return { success: true, meta: { changes: 1 } };
            }
            return { success: true, meta: { changes: 0 } };
          }
          return { success: true, meta: { changes: 1 } };
        },
      };
      return statement;
    },
    async batch(statements: any[]) {
      const before = structuredClone(state);
      let previousChanges = 0;
      const results: any[] = [];
      try {
        for (const statement of statements) {
          const { sql, args } = statement;
          let changes = 0;
          if (sql.includes("UPDATE agent_plans SET status = 'approved'")) {
            if (state.plan.tenant === args[1] && state.plan.id === args[2] &&
                state.plan.status === "pending_approval") {
              state.plan.status = "approved";
              changes = 1;
            }
          } else if (sql.includes("INSERT INTO agent_plan_approvals")) {
            if (previousChanges === 1) {
              if (state.failApprovalInsert) throw new Error("fixture_approval_insert_failure");
              state.approvals.push({
                id: args[0], tenant: args[1], plan_id: args[2], plan_digest: args[3],
                approver_actor: args[4], auth_method: "access", access_decision_id: args[5],
                reason: args[6], created_at: args[7], expires_at: args[8], consumed_at: null,
              });
              changes = 1;
            }
          } else if (sql.includes("UPDATE agent_plans SET status = 'executing'")) {
            const approval = state.approvals.find((item: any) =>
              item.id === args[3] && item.tenant === args[4] && item.plan_id === args[5] &&
              item.plan_digest === args[6] && item.consumed_at === null && item.expires_at > args[7]
            );
            if (state.plan.tenant === args[1] && state.plan.id === args[2] &&
                state.plan.status === "approved" && approval) {
              state.plan.status = "executing";
              changes = 1;
            }
          } else if (sql.includes("UPDATE agent_plan_approvals SET consumed_at")) {
            if (previousChanges === 1) {
              if (state.failExecutionConsume) throw new Error("fixture_approval_consume_failure");
              const approval = state.approvals.find((item: any) =>
                item.id === args[1] && item.tenant === args[2] && item.plan_id === args[3] &&
                item.plan_digest === args[4] && item.consumed_at === null && item.expires_at > args[5]
              );
              if (approval) {
                approval.consumed_at = args[0];
                changes = 1;
              }
            }
          }
          previousChanges = changes;
          results.push({ success: true, meta: { changes } });
        }
        return results;
      } catch (error) {
        Object.assign(state, before);
        throw error;
      }
    },
  };

  return { DB, state };
}

const approver = {
  actor: "human-approver@example.test", method: "access" as const, tenant: TENANT,
  roles: ["agent_approver"], clearance: "confidential" as const,
};
const executor = {
  actor: "operator@example.test", method: "access" as const, tenant: TENANT,
  roles: ["executor"], clearance: "confidential" as const,
};

test("GOV-ATOMIC-01 / concurrent human approvals create exactly one approval record", async () => {
  const { DB, state } = fixtureDb();
  const outcomes = await Promise.allSettled([
    approvePlan({ DB } as any, approver as any, PLAN_ID, { approve: true, reason: "approved A" }),
    approvePlan({ DB } as any, approver as any, PLAN_ID, { approve: true, reason: "approved B" }),
  ]);
  assert.equal(outcomes.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(state.plan.status, "approved");
  assert.equal(state.approvals.length, 1);
});

test("GOV-ATOMIC-02 / approval insert failure rolls the plan state back", async () => {
  const { DB, state } = fixtureDb();
  state.failApprovalInsert = true;
  await assert.rejects(
    approvePlan({ DB } as any, approver as any, PLAN_ID, { approve: true }),
    /fixture_approval_insert_failure/,
  );
  assert.equal(state.plan.status, "pending_approval");
  assert.equal(state.approvals.length, 0);
});

test("GOV-ATOMIC-03 / concurrent executions consume one approval and claim once", async () => {
  const { DB, state } = fixtureDb();
  await approvePlan({ DB } as any, approver as any, PLAN_ID, { approve: true });
  const outcomes = await Promise.allSettled([
    executePlan({ DB } as any, executor as any, PLAN_ID),
    executePlan({ DB } as any, executor as any, PLAN_ID),
  ]);
  assert.equal(outcomes.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(state.approvals.length, 1);
  assert.notEqual(state.approvals[0].consumed_at, null);
  assert.equal(state.plan.status, "completed");
});

test("GOV-ATOMIC-04 / execution claim failure rolls back and leaves approval retryable", async () => {
  const { DB, state } = fixtureDb();
  await approvePlan({ DB } as any, approver as any, PLAN_ID, { approve: true });
  state.failExecutionConsume = true;
  await assert.rejects(executePlan({ DB } as any, executor as any, PLAN_ID), /fixture_approval_consume_failure/);
  assert.equal(state.plan.status, "approved");
  assert.equal(state.approvals[0].consumed_at, null);

  state.failExecutionConsume = false;
  const result = await executePlan({ DB } as any, executor as any, PLAN_ID);
  assert.equal(result.status, "completed");
  assert.notEqual(state.approvals[0].consumed_at, null);
});

test("GOV-ATOMIC-05 / source keeps D1 changes() guards and conditional execution transition", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../src/agents/governed.ts", import.meta.url), "utf8");
  assert.match(source, /INSERT INTO agent_plan_approvals[\s\S]*WHERE changes\(\) = 1/);
  assert.match(source, /UPDATE agent_plan_approvals SET consumed_at[\s\S]*changes\(\) = 1/);
  assert.match(source, /status = 'executing'[\s\S]*status = 'approved'/);
  assert.match(source, /status = \?[,\s\S]*status = 'executing'/);
});
