import type { Env, Identity } from "../../src/types";
import { ControlGate } from "../../src/core/control-gate";
import { verifyD1WritePermit, type D1WritePermit } from "../../src/core/d1-write-permit";
import { canonicalizeJson, sha256Hex } from "../../src/core/attestation";
import { handleDefense } from "../../src/routes/defense";
import { handleProofIssue } from "../../src/routes/proof";
import { resolveIdentity } from "../../src/lib/identity";
import { SafetyInterlock } from "../../src/do/safety-interlock";
import { AupcReceiptStore } from "../../src/do/aupc-receipt-store";

export { SafetyInterlock, AupcReceiptStore };

interface P1Env extends Env {
  P1_DB?: D1Database;
  P1_PROOF_SOURCE?: DurableObjectNamespace;
  P1_LOCAL_ONLY?: string;
}


const APPROVER: Identity = {
  actor: "approver-p1-test@example.invalid",
  method: "access",
  tenant: "default",
  roles: ["approver"],
  clearance: "confidential",
};
const TARGET_ID = "aston-p1-local";
const TABLE = "p1_action_markers";
const ADAPTER_ID = "aston-p1-d1-local";

function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export class P1ProofSource {
  private readonly db?: D1Database;
  constructor(_state: DurableObjectState, env: P1Env) {
    this.db = env.P1_DB;
  }
  async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname !== "/v1/resolve" || request.method !== "POST") {
      return json({ ok: false, error: "not_found" }, 404);
    }
    if (!this.db) return json({ ok: false, error: "proof_source_database_unavailable" }, 503);
    const body = await request.json<{
      operation_id?: string; tenant_id?: string; actor_id?: string;
    }>().catch(() => null);
    if (!body?.operation_id || !body.tenant_id || !body.actor_id) {
      return json({ ok: false, error: "invalid_proof_lookup" }, 400);
    }
    try {
      const row = await this.db.prepare(
        "SELECT record_json FROM p1_proof_records WHERE operation_id = ? AND tenant_id = ? AND actor_id = ?",
      ).bind(body.operation_id, body.tenant_id, body.actor_id)
        .first<{ record_json: string }>();
      if (!row) return json({ ok: false, error: "proof_record_not_found" }, 404);
      return json(JSON.parse(row.record_json));
    } catch {
      return json({ ok: false, error: "proof_source_read_failed" }, 503);
    }
  }
}

async function preparePermit(env: P1Env, identity: Identity): Promise<
  | { ok: true; identity: Identity; action: { action_type: string; target_id: string; payload: { marker_value: string } }; permit: D1WritePermit; approval_id: string }
  | { ok: false; response: Response }
> {
  if (env.P1_LOCAL_ONLY !== "true" || !env.P1_DB || !env.SAFETY) {
    return { ok: false, response: json({ ok: false, error: "p1_local_bindings_required" }, 503) };
  }
  const action = {
    action_type: "INSERT_TEST_MARKER",
    target_id: TARGET_ID,
    payload: { marker_value: "aston-p1-test-" + crypto.randomUUID() },
  };
  const gate = new ControlGate(env);
  const initial = await gate.authorizeD1Write(identity, action);
  if (initial.ok || initial.reason !== "human_approval_required" || !initial.approval_id) {
    return { ok: false, response: json({ ok: false, error: "expected_human_approval", gate: initial }, 409) };
  }

  const approvalResponse = await handleDefense(
    "/v1/defense/approve",
    new Request("https://aston-p1.local/v1/defense/approve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ approval_id: initial.approval_id, approved: true }),
    }),
    env,
    APPROVER,
    json,
  );
  if (!approvalResponse) {
    return { ok: false, response: json({ ok: false, error: "approval_route_not_handled" }, 500) };
  }
  const approval = await approvalResponse.json<Record<string, unknown>>().catch(() => ({}));
  if (!approvalResponse.ok || approval.ok !== true) {
    return { ok: false, response: json({ ok: false, error: "signed_human_approval_failed", approval }, approvalResponse.status) };
  }

  const authorized = await gate.authorizeD1Write(identity, action, initial.approval_id);
  if (!authorized.ok) {
    return { ok: false, response: json({ ok: false, error: "control_gate_permit_issuance_failed", gate: authorized }, authorized.status) };
  }
  return {
    ok: true,
    identity,
    action,
    permit: authorized.permit,
    approval_id: initial.approval_id,
  };
}

async function executeAdapter(
  env: P1Env,
  identity: Identity,
  permit: unknown,
  action: { action_type: string; target_id: string; payload: { marker_value: string } },
): Promise<Response> {
  if (env.P1_LOCAL_ONLY !== "true" || !env.P1_DB) {
    return json({ ok: false, error: "p1_local_database_required" }, 503);
  }
  const verified = await verifyD1WritePermit(env, permit, {
    tenant_id: identity.tenant,
    actor_id: identity.actor,
    action_type: action.action_type,
    target_id: action.target_id,
    payload: action.payload,
  });
  if (!verified) return json({ ok: false, status: "DENIED", reason_code: "control_gate_permit_invalid" }, 403);
  if (action.action_type !== "INSERT_TEST_MARKER" || action.target_id !== TARGET_ID ||
      typeof action.payload.marker_value !== "string" ||
      !/^aston-p1-test-[a-f0-9-]{16,64}$/.test(action.payload.marker_value)) {
    return json({ ok: false, status: "DENIED", reason_code: "p1_action_allowlist_mismatch" }, 403);
  }

  const operationId = crypto.randomUUID();
  const traceId = crypto.randomUUID();
  const permitId = verified.permit_id;
  try {
    await env.P1_DB.batch([
      env.P1_DB.prepare(
        "INSERT INTO p1_permit_consumptions (permit_id, operation_id, tenant_id, actor_id, action_digest, consumed_at) VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
      ).bind(permitId, operationId, verified.tenant_id, verified.actor_id, verified.action_digest),
      env.P1_DB.prepare(
        "INSERT INTO p1_action_markers (permit_id, operation_id, tenant_id, actor_id, marker_value, action_digest, committed_at) VALUES (?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
      ).bind(permitId, operationId, verified.tenant_id, verified.actor_id, action.payload.marker_value, verified.action_digest),
    ]);
  } catch {
    const consumed = await env.P1_DB.prepare(
      "SELECT permit_id FROM p1_permit_consumptions WHERE permit_id = ?",
    ).bind(permitId).first();
    if (consumed) return json({ ok: false, status: "DENIED", reason_code: "permit_replay" }, 409);
    return json({ ok: false, status: "FAILED", reason_code: "d1_atomic_batch_failed" }, 503);
  }

  try {
    const row = await env.P1_DB.prepare(
      "SELECT id, permit_id, operation_id, tenant_id, actor_id, marker_value, action_digest, committed_at FROM p1_action_markers WHERE operation_id = ? AND tenant_id = ?",
    ).bind(operationId, verified.tenant_id).first<Record<string, unknown>>();
    if (!row) return json({ ok: false, status: "UNKNOWN", reason_code: "committed_row_readback_missing" }, 503);
    const stored = {
      id: Number(row.id),
      permit_id: String(row.permit_id),
      operation_id: String(row.operation_id),
      tenant_id: String(row.tenant_id),
      actor_id: String(row.actor_id),
      marker_value: String(row.marker_value),
      action_digest: String(row.action_digest),
      committed_at: String(row.committed_at),
    };
    const storedRowDigest = await sha256Hex(canonicalizeJson(stored));
    const resultStatement = {
      schema_version: "1.0.0",
      canonicalization: "ASTON_CANONICAL_JSON_V1",
      adapter_id: ADAPTER_ID,
      adapter_version: "p1.0.0",
      operation_id: operationId,
      permit_id: permitId,
      tenant_id: verified.tenant_id,
      actor_id: verified.actor_id,
      trace_id: traceId,
      action_digest: verified.action_digest,
      action_type: verified.action_type,
      target_id: verified.target_id,
      database_id: "aston-p1-local",
      table: TABLE,
      row_id: stored.id,
      stored_row_digest: storedRowDigest,
      outcome: "committed",
      committed_at: stored.committed_at,
      timestamp_source: "D1_SQLITE_STRFTIME_UTC",
    };
    const resultDigest = await sha256Hex(canonicalizeJson(resultStatement));
    const evidenceRef = "p1-evidence:" + operationId;
    await env.P1_DB.prepare(
      "INSERT INTO p1_adapter_evidence (operation_id, permit_id, tenant_id, actor_id, trace_id, result_statement, result_digest, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
    ).bind(operationId, permitId, verified.tenant_id, verified.actor_id, traceId,
      canonicalizeJson(resultStatement), resultDigest).run();

    const proofRecord = {
      operation_id: operationId,
      tenant_id: verified.tenant_id,
      actor_id: verified.actor_id,
      authority_ref: verified.approval_id,
      action_digest: verified.action_digest,
      target_digest: await sha256Hex(verified.target_id),
      policy_digest: verified.policy_digest,
      control_gate: "allowed" as const,
      safety_interlock: "allowed" as const,
      approval_required: true,
      human_approval: "verified" as const,
      execution_state: "executed" as const,
      adapter_receipt_digest: resultDigest,
      outcome: "succeeded" as const,
      evidence_digest: resultDigest,
      evidence_refs: [evidenceRef],
    };
    await env.P1_DB.prepare(
      "INSERT INTO p1_proof_records (operation_id, tenant_id, actor_id, record_json, created_at) VALUES (?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
    ).bind(operationId, verified.tenant_id, verified.actor_id, canonicalizeJson(proofRecord)).run();

    return json({
      ok: true,
      status: "EXECUTED",
      operation_id: operationId,
      permit_id: permitId,
      trace_id: traceId,
      result_digest: resultDigest,
      result_statement: resultStatement,
      evidence_ref: evidenceRef,
      proof_record: proofRecord,
    }, 201);
  } catch {
    // D1 may already contain the marker. Do not retry and do not fabricate success.
    return json({ ok: false, status: "UNKNOWN", reason_code: "post_commit_evidence_incomplete", operation_id: operationId }, 503);
  }
}

export default {
  async fetch(request: Request, env: P1Env): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === "/health") return json({ ok: true, local_only: env.P1_LOCAL_ONLY === "true" });
    if (path === "/p1/state" && request.method === "GET") {
      if (!env.P1_DB) return json({ ok: false, error: "p1_local_database_required" }, 503);
      const counts = await Promise.all([
        env.P1_DB.prepare("SELECT COUNT(*) AS count FROM p1_permit_consumptions").first<{ count: number }>(),
        env.P1_DB.prepare("SELECT COUNT(*) AS count FROM p1_action_markers").first<{ count: number }>(),
        env.P1_DB.prepare("SELECT COUNT(*) AS count FROM p1_adapter_evidence").first<{ count: number }>(),
        env.P1_DB.prepare("SELECT COUNT(*) AS count FROM p1_proof_records").first<{ count: number }>(),
      ]);
      return json({ counts: {
        permit_consumptions: Number(counts[0]?.count ?? 0),
        action_markers: Number(counts[1]?.count ?? 0),
        adapter_evidence: Number(counts[2]?.count ?? 0),
        proof_records: Number(counts[3]?.count ?? 0),
      } });
    }
    if (path === "/p1/prepare" && request.method === "POST") {
      const identity = await resolveIdentity(request, env);
      if (identity.method === "public") return json({ ok: false, error: "authenticated_test_identity_required" }, 401);
      const prepared = await preparePermit(env, identity);
      if (!prepared.ok) return prepared.response;
      return json({
        ok: true,
        approval_id: prepared.approval_id,
        permit: prepared.permit,
        action: prepared.action,
      });
    }
    if (path === "/p1/adapter" && request.method === "POST") {
      const body = await request.json<{ permit?: unknown; action?: { action_type: string; target_id: string; payload: { marker_value: string } } }>().catch(() => null);
      if (!body?.permit || !body.action) return json({ ok: false, error: "invalid_adapter_request" }, 400);
      const identity = await resolveIdentity(request, env);
      if (identity.method === "public") return json({ ok: false, error: "authenticated_test_identity_required" }, 401);
      return executeAdapter(env, identity, body.permit, body.action);
    }
    if (path === "/p1/execute" && request.method === "POST") {
      const identity = await resolveIdentity(request, env);
      if (identity.method === "public") return json({ ok: false, error: "authenticated_test_identity_required" }, 401);
      const prepared = await preparePermit(env, identity);
      if (!prepared.ok) return prepared.response;
      const executed = await executeAdapter(env, identity, prepared.permit, prepared.action);
      if (!executed.ok) return executed;
      const execution = await executed.json<Record<string, unknown>>();
      if (execution.status !== "EXECUTED" || typeof execution.operation_id !== "string") {
        return json({ ok: false, error: "adapter_execution_not_confirmed", execution }, 503);
      }
      if (!env.P1_PROOF_SOURCE) return json({ ok: false, error: "p1_proof_source_binding_missing" }, 503);
      const proofSourceStub = env.P1_PROOF_SOURCE.get(env.P1_PROOF_SOURCE.idFromName("p1-proof-source"));
      const proofEnv: Env = { ...env, AUPC_PROOF_SOURCE: proofSourceStub };
      const proofResponse = await handleProofIssue(
        "/v1/proof/issue",
        new Request("https://aston-p1.local/v1/proof/issue", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ schema_version: "1.0.0", operation_id: execution.operation_id }),
        }),
        proofEnv,
        prepared.identity,
        json,
      );
      if (!proofResponse) return json({ ok: false, error: "proof_route_not_handled" }, 500);
      const proofBody = await proofResponse.json<Record<string, unknown>>().catch(() => ({}));
      if (!proofResponse.ok || proofBody.ok !== true || !proofBody.receipt) {
        return json({ ok: false, error: "aupc_issuance_failed", proof: proofBody }, proofResponse.status);
      }
      return json({
        ok: true,
        status: "EXECUTED",
        governance: {
          identity: "authenticated_api_key_identity",
          control_gate: "allowed",
          safety_interlock: "allowed",
          human_approval: "verified_ed25519_jwt",
          d1_adapter: "executed",
          aupc: "issued_and_stored",
        },
        operation_id: execution.operation_id,
        permit_id: execution.permit_id,
        approval_id: prepared.approval_id,
        trace_id: execution.trace_id,
        result_digest: execution.result_digest,
        result_statement: execution.result_statement,
        evidence_ref: execution.evidence_ref,
        proof_record: execution.proof_record,
        permit: prepared.permit,
        action: prepared.action,
        receipt: proofBody.receipt,
      }, 201);
    }
    return json({ ok: false, error: "not_found" }, 404);
  },
};
