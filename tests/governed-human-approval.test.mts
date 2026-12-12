import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isVerifiedHumanApprover } from "../src/agents/governed.ts";

test("only a verified Access identity with the dedicated approver role can approve", () => {
  const base = {
    actor: "person@example.test",
    tenant: "tenant-fixture",
    roles: ["agent_approver"],
    clearance: "confidential" as const,
  };
  assert.equal(isVerifiedHumanApprover({ ...base, method: "access" }), true);
  assert.equal(isVerifiedHumanApprover({ ...base, method: "apikey" }), false);
  assert.equal(isVerifiedHumanApprover({ ...base, method: "sensor" }), false);
  assert.equal(isVerifiedHumanApprover({ ...base, method: "public" }), false);
  assert.equal(isVerifiedHumanApprover({ ...base, method: "access", roles: ["admin"] }), false);
});

test("execution cannot infer human approval from the plan status alone", () => {
  const source = readFileSync(new URL("../src/agents/governed.ts", import.meta.url), "utf8");
  assert.match(source, /FROM agent_plan_approvals/);
  assert.match(source, /plan_digest/);
  assert.match(source, /consumed_at IS NULL/);
  assert.match(source, /expires_at > \?/);
  assert.match(source, /approved_plan_digest_mismatch/);
  assert.match(source, /human_approval_missing_or_expired/);
  assert.doesNotMatch(source, /const humanApproved = true; \/\/ status approved/);
});

test("approval state transition and durable receipt are committed as one conditional D1 batch", () => {
  const source = readFileSync(new URL("../src/agents/governed.ts", import.meta.url), "utf8");
  const approvalPath = source.slice(source.indexOf('export async function approvePlan('), source.indexOf('export async function executePlan('));
  assert.match(approvalPath, /const results = await env\.DB\.batch\(statements\)/);
  assert.match(approvalPath, /WHERE tenant = \? AND id = \? AND status = 'pending_approval'/);
  assert.match(approvalPath, /SELECT \?, \?, \?, \?, \?, 'access', \?, \?, \?, \?\s+WHERE changes\(\) = 1/);
  assert.match(approvalPath, /results\[0\]\?\.meta\?\.changes/);
  assert.ok(
    approvalPath.indexOf("UPDATE agent_plans SET status") <
    approvalPath.indexOf("INSERT INTO agent_plan_approvals"),
    "the approval receipt must follow the conditional state transition in the same batch",
  );
});
