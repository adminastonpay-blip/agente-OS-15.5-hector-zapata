import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const updateSql = `UPDATE agent_plans SET status = ?, updated_at = ?
  WHERE tenant = ? AND id = ? AND status = 'pending_approval'`;
const receiptSql = `INSERT INTO agent_plan_approvals
  (id, tenant, plan_id, plan_digest, approver_actor, auth_method, access_decision_id, reason, created_at, expires_at)
  SELECT ?, ?, ?, ?, ?, 'access', ?, ?, ?, ?
  WHERE changes() = 1`;

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), "aston-governed-approval-"));
  const db = new DatabaseSync(join(directory, "approval.sqlite"));
  db.exec(`
    CREATE TABLE agent_plans (
      id TEXT PRIMARY KEY, tenant TEXT NOT NULL, status TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE agent_plan_approvals (
      id TEXT PRIMARY KEY, tenant TEXT NOT NULL, plan_id TEXT NOT NULL,
      plan_digest TEXT NOT NULL, approver_actor TEXT NOT NULL,
      auth_method TEXT NOT NULL CHECK (auth_method = 'access'),
      access_decision_id TEXT NOT NULL, reason TEXT,
      created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
      consumed_at INTEGER
    );
    INSERT INTO agent_plans VALUES ('plan-1', 'tenant-a', 'pending_approval', 1);
  `);
  return {
    db,
    close() { db.close(); rmSync(directory, { recursive: true, force: true }); },
  };
}

function approvalBatch(db, { approvalId, actor, now }) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const updated = db.prepare(updateSql).run("approved", now, "tenant-a", "plan-1");
    db.prepare(receiptSql).run(
      approvalId, "tenant-a", "plan-1", "digest-1", actor,
      "access-decision-" + actor, "concurrency test", now, now + 900_000,
    );
    db.exec("COMMIT");
    return Number(updated.changes);
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

test("competing stale approvers produce one transition and one durable receipt", async () => {
  const f = fixture();
  try {
    const observed = f.db.prepare(
      "SELECT status FROM agent_plans WHERE tenant = ? AND id = ?"
    ).get("tenant-a", "plan-1");
    assert.equal(observed.status, "pending_approval");

    const outcomes = await Promise.all([
      Promise.resolve().then(() => approvalBatch(f.db, {
        approvalId: "approval-a", actor: "approver-a", now: 10,
      })),
      Promise.resolve().then(() => approvalBatch(f.db, {
        approvalId: "approval-b", actor: "approver-b", now: 11,
      })),
    ]);

    assert.deepEqual(outcomes.sort(), [0, 1]);
    const plan = f.db.prepare(
      "SELECT status FROM agent_plans WHERE tenant = ? AND id = ?"
    ).get("tenant-a", "plan-1");
    const receipts = f.db.prepare(
      "SELECT id, approver_actor FROM agent_plan_approvals WHERE tenant = ? AND plan_id = ?"
    ).all("tenant-a", "plan-1");
    assert.equal(plan.status, "approved");
    assert.equal(receipts.length, 1);
    assert.ok(["approver-a", "approver-b"].includes(receipts[0].approver_actor));
  } finally { f.close(); }
});

test("a failed receipt insert rolls back the plan state transition", () => {
  const f = fixture();
  try {
    f.db.exec(`
      CREATE TRIGGER reject_approval_receipt
      BEFORE INSERT ON agent_plan_approvals
      BEGIN SELECT RAISE(ABORT, 'receipt_write_rejected'); END;
    `);
    assert.throws(() => approvalBatch(f.db, {
      approvalId: "approval-fail", actor: "approver-a", now: 20,
    }), /receipt_write_rejected/);
    const plan = f.db.prepare(
      "SELECT status FROM agent_plans WHERE tenant = ? AND id = ?"
    ).get("tenant-a", "plan-1");
    const count = f.db.prepare("SELECT COUNT(*) AS count FROM agent_plan_approvals").get().count;
    assert.equal(plan.status, "pending_approval");
    assert.equal(Number(count), 0);
  } finally { f.close(); }
});
