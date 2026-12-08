import test from "node:test";
import assert from "node:assert/strict";
import { SafetyInterlock } from "../src/do/safety-interlock.ts";
import { webcrypto } from "node:crypto";
import { issueSafetyApproverToken } from "../src/core/safety-approver-token.ts";
import { canonicalizeJson, sha256Hex } from "../src/core/attestation.ts";

type Row = Record<string, any>;

class FakeSqlStorage {
  pending = new Map<string, Row>();
  audit: Row[] = [];
  logs: Row[] = [];
  lastChanges = 0;

  exec(query: string, ...args: any[]) {
    const q = query.replace(/\s+/g, " ").trim();
    let rows: Row[] = [];

    if (/^CREATE TABLE|^CREATE TRIGGER/i.test(q)) {
      rows = [];
    } else if (q.startsWith("SELECT event_hash FROM audit_events")) {
      const tenant = String(args[0]);
      const last = this.audit.filter((r) => r.tenant === tenant).at(-1);
      rows = last ? [{ event_hash: last.event_hash }] : [];
    } else if (q.startsWith("SELECT record_json, previous_hash, event_hash FROM audit_events")) {
      const tenant = String(args[0]);
      rows = this.audit.filter((r) => r.tenant === tenant).map((r) => ({ record_json: r.record_json, previous_hash: r.previous_hash, event_hash: r.event_hash }));
    } else if (q.startsWith("INSERT INTO audit_events")) {
      const [ts, tenant, actor, event_type, record_json, previous_hash, event_hash] = args;
      this.audit.push({ ts, tenant, actor, event_type, record_json, previous_hash, event_hash });
    } else if (q.startsWith("INSERT INTO pending_approvals")) {
      const [id, action_json, identity_json, policy_json, created_at, expires_at] = args;
      // The production INSERT supplies status as the SQL literal 'pending', not a bind parameter.
      this.pending.set(String(id), { id, action_json, identity_json, policy_json, created_at, expires_at, status: "pending" });
    } else if (q.startsWith("SELECT * FROM pending_approvals WHERE id = ?")) {
      const row = this.pending.get(String(args[0]));
      rows = row ? [{ ...row }] : [];
    } else if (q.startsWith("UPDATE pending_approvals SET status = ?, decided_by = ?, decided_at = ? WHERE id = ? AND status = 'pending' AND expires_at > ?")) {
      const [status, decided_by, decided_at, id, now] = args;
      const row = this.pending.get(String(id));
      if (row && row.status === "pending" && row.expires_at > now) { Object.assign(row, { status, decided_by, decided_at }); this.lastChanges = 1; }
    } else if (q.startsWith("SELECT changes() AS changed")) {
      rows = [{ changed: this.lastChanges }];
    } else if (q.startsWith("UPDATE pending_approvals SET status = 'expired' WHERE id = ?")) {
      const row = this.pending.get(String(args[0]));
      if (row) row.status = "expired";
    } else if (q.startsWith("INSERT INTO execution_log")) {
      const [ts, action_tool, decision, risk, score, actor, detail] = args;
      this.logs.push({ ts, action_tool, decision, risk, score, actor, detail });
    } else if (q.startsWith("SELECT id, action_json, policy_json, created_at, expires_at, status FROM pending_approvals")) {
      rows = [...this.pending.values()].filter((r) => r.status === "pending").slice(-50).reverse();
    } else if (q.startsWith("SELECT ts, action_tool, decision, risk, score, actor, detail FROM execution_log")) {
      const limit = Number(args[0] ?? 30);
      rows = this.logs.slice(-limit).reverse();
    } else {
      throw new Error("Unexpected SQL in SafetyInterlock test harness: " + q);
    }

    return { toArray: () => rows };
  }
}

async function createInterlock() {
  const sql = new FakeSqlStorage();
  const state = {
    storage: {
      sql,
      async getAlarm() { return null; },
      async setAlarm(_when: number) {},
    },
  } as any;
  const pair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const encode = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
  const env = {
    SAFETY_APPROVER_TOKEN_SIGNING_KEY_PKCS8_B64URL: encode(new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", pair.privateKey))),
    SAFETY_APPROVER_TOKEN_PUBLIC_KEY_B64URL: encode(new Uint8Array(await webcrypto.subtle.exportKey("raw", pair.publicKey))),
    SAFETY_APPROVER_TOKEN_ISSUER: "aston-safety-test-issuer",
  };
  return { interlock: new SafetyInterlock(state, env as any), sql, env };
}

const identity = {
  actor: "agent-actor-01",
  method: "access",
  tenant: "tenant-alpha",
  roles: ["executor"],
  clearance: "internal",
} as const;

test("AST-013C-DO-001 / actual SafetyInterlock class gates high-impact defense mitigation and records approval", async () => {
  const { interlock, sql, env } = await createInterlock();
  const evaluate = await interlock.fetch(new Request("https://safety.internal/evaluate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      action: { tool: "defense_mitigate", args: { mode: "block_ip", ip: "192.0.2.10" } },
      identity,
    }),
  }));
  assert.equal(evaluate.status, 200);
  const gate = await evaluate.json<any>();
  assert.equal(gate.status, "pending_approval");
  assert.equal(gate.policy.decision, "require_approval");
  assert.ok(gate.approval_id);

  const pendingResponse = await interlock.fetch(new Request("https://safety.internal/pending"));
  const pending = await pendingResponse.json<any>();
  assert.equal(pending.pending.length, 1);
  assert.equal(pending.pending[0].id, gate.approval_id);

  const operator = "verified-human-operator-09";
  const action = { tool: "defense_mitigate", args: { mode: "block_ip", ip: "192.0.2.10" } };
  const operator_token = await issueSafetyApproverToken(env as any, {
    sub: operator, tenant_id: identity.tenant, roles: ["approver"],
    approval_id: gate.approval_id,
    action_digest: await sha256Hex(canonicalizeJson(action)),
  });
  const decisionResponse = await interlock.fetch(new Request("https://safety.internal/decide", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ approval_id: gate.approval_id, approved: true, operator_token }),
  }));
  const decision = await decisionResponse.json<any>();
  assert.equal(decision.status, "approved");
  assert.equal(decision.decided_by, operator);

  const replayResponse = await interlock.fetch(new Request("https://safety.internal/decide", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ approval_id: gate.approval_id, approved: true, operator_token }),
  }));
  const replay = await replayResponse.json<any>();
  assert.equal(replay.error, "already approved");
  assert.equal(replay.status, 409);

  const logResponse = await interlock.fetch(new Request("https://safety.internal/log?limit=10"));
  const log = await logResponse.json<any>();
  assert.ok(log.entries.some((entry: Row) => entry.actor === operator && entry.decision === "approved"));
  assert.equal(sql.pending.get(gate.approval_id)?.status, "approved");

  const auditResponse = await interlock.fetch(new Request("https://safety.internal/audit/verify?tenant=tenant-alpha"));
  const audit = await auditResponse.json<any>();
  assert.equal(audit.intact, true);
  assert.equal(audit.events, 2);
});

test("AST-013C-DO-002 / actual SafetyInterlock class denies critical action without secret clearance", async () => {
  const { interlock, sql, env } = await createInterlock();
  const response = await interlock.fetch(new Request("https://safety.internal/evaluate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      action: { tool: "disable_pool", args: { pool: "pool-alpha" } },
      identity,
    }),
  }));
  assert.equal(response.status, 200);
  const result = await response.json<any>();
  assert.equal(result.status, "denied");
  assert.equal(result.policy.decision, "deny");
  assert.equal(sql.pending.size, 0);
});

test("AST-013C-DO-003 / expired human approval cannot be approved or logged as a decision", async () => {
  const { interlock, sql, env } = await createInterlock();
  const originalNow = Date.now;
  let now = 1_700_000_000_000;
  Date.now = () => now;
  try {
    const evaluate = await interlock.fetch(new Request("https://safety.internal/evaluate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: { tool: "defense_mitigate", args: { mode: "block_ip", ip: "192.0.2.11" } },
        identity,
      }),
    }));
    assert.equal(evaluate.status, 200);
    const gate = await evaluate.json<any>();
    assert.equal(gate.status, "pending_approval");
    assert.ok(gate.expires_at);

    now = gate.expires_at + 1;
    const decisionResponse = await interlock.fetch(new Request("https://safety.internal/decide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        approval_id: gate.approval_id,
        approved: true,
        operator_token: "invalid.signature.token",
      }),
    }));
    const decision = await decisionResponse.json<any>();
    assert.equal(decision.status, 410);
    assert.equal(decision.error, "approval expired");
    assert.equal(sql.pending.get(gate.approval_id)?.status, "expired");
    assert.equal(sql.logs.length, 1);
    assert.equal(sql.logs[0].decision, "require_approval");
    assert.equal(sql.audit.length, 1);
  } finally {
    Date.now = originalNow;
  }
});


test("AST-013C-DO-004 / SafetyInterlock rejects unsigned or tampered operator tokens fail-closed", async () => {
  const { interlock, sql } = await createInterlock();
  const evaluate = await interlock.fetch(new Request("https://safety.internal/evaluate", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({
      action: { tool: "defense_mitigate", args: { mode: "block_ip", ip: "192.0.2.12" } },
      identity,
    }),
  }));
  const gate = await evaluate.json<any>();
  const unsigned = await interlock.fetch(new Request("https://safety.internal/decide", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ approval_id: gate.approval_id, approved: true, operator: "fake-human" }),
  }));
  assert.equal(unsigned.status, 401);
  const tampered = await interlock.fetch(new Request("https://safety.internal/decide", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ approval_id: gate.approval_id, approved: true, operator_token: null }),
  }));
  assert.equal(tampered.status, 401);
  assert.equal(sql.pending.get(gate.approval_id)?.status, "pending");
  assert.equal(sql.logs.length, 1);
});


test("AST-013C-DO-005 / SafetyInterlock rejects a signed approval by the original requester", async () => {
  const { interlock, sql, env } = await createInterlock();
  const evaluate = await interlock.fetch(new Request("https://safety.internal/evaluate", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({
      action: { tool: "defense_mitigate", args: { mode: "block_ip", ip: "192.0.2.13" } },
      identity,
    }),
  }));
  const gate = await evaluate.json<any>();
  assert.equal(gate.status, "pending_approval");
  const requesterToken = await issueSafetyApproverToken(env as any, {
    sub: identity.actor, tenant_id: identity.tenant, roles: ["approver"],
    approval_id: gate.approval_id,
    action_digest: await sha256Hex(canonicalizeJson({ tool: "defense_mitigate", args: { mode: "block_ip", ip: "192.0.2.13" } })),
  });
  const decisionResponse = await interlock.fetch(new Request("https://safety.internal/decide", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ approval_id: gate.approval_id, approved: true, operator_token: requesterToken }),
  }));
  const decision = await decisionResponse.json<any>();
  assert.equal(decisionResponse.status, 403);
  assert.equal(decision.error, "requester_cannot_approve_own_action");
  assert.equal(sql.pending.get(gate.approval_id)?.status, "pending");
  assert.equal(sql.logs.at(-1)?.decision, "require_approval");
});
