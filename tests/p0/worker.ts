import {
  canonicalizeJson,
  importEd25519PrivateKey,
  importEd25519PublicKey,
  sha256Hex,
  signAttestation,
} from "../../src/core/attestation";

interface P0Env {
  P0_DB?: D1Database;
  P0_LOCAL_ONLY?: string;
  P0_PERMIT_PUBLIC_KEY_B64URL?: string;
  P0_AUPC_SIGNING_KEY_PKCS8_B64URL?: string;
  P0_AUPC_KEY_ID?: string;
}

const ADAPTER_ID = "aston-p0-d1-local";
const DATABASE_ID = "aston-p0-local";
const TABLE = "p0_action_markers";
const ISSUER = "ASTON_P0_TEST_ISSUER";
const PERMIT_KEY_ID = "aston-p0-permit-test-key";
const DIGEST = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

type PermitPayload = {
  schema_version: "1.0.0";
  permit_id: string;
  issuer: string;
  key_id: string;
  issued_at: string;
  expires_at: string;
  tenant_id: string;
  actor_id: string;
  delegation_ref: string;
  purpose: string;
  policy_digest: string;
  approval_ref: string;
  approval_digest: string;
  action_type: "INSERT_TEST_MARKER";
  adapter_id: string;
  target_id: string;
  payload_digest: string;
};

type SignedPermit = { payload: PermitPayload; signature: string };

function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

function decodeBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new TypeError("p0_key_encoding_invalid");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function validId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value);
}

async function verifyPermit(
  signed: SignedPermit,
  actionEnvelope: Record<string, unknown>,
  env: P0Env,
): Promise<{ ok: true; payload: PermitPayload; actionDigest: string } | { ok: false; reason: string }> {
  if (!signed || typeof signed !== "object" || !signed.payload ||
      typeof signed.signature !== "string" || !/^[A-Za-z0-9_-]+$/.test(signed.signature)) {
    return { ok: false, reason: "permit_envelope_invalid" };
  }
  const p = signed.payload;
  const expectedKeys = [
    "schema_version", "permit_id", "issuer", "key_id", "issued_at", "expires_at",
    "tenant_id", "actor_id", "delegation_ref", "purpose", "policy_digest",
    "approval_ref", "approval_digest", "action_type", "adapter_id", "target_id",
    "payload_digest",
  ].sort();
  if (Object.keys(p).sort().join("|") !== expectedKeys.join("|") ||
      p.schema_version !== "1.0.0" || !validId(p.permit_id) ||
      p.issuer !== ISSUER || p.key_id !== PERMIT_KEY_ID ||
      !validId(p.tenant_id) || !validId(p.actor_id) ||
      !validId(p.delegation_ref) || !validId(p.approval_ref) ||
      p.purpose !== "p0_local_d1_marker" ||
      !DIGEST.test(p.policy_digest) || !DIGEST.test(p.approval_digest) ||
      p.action_type !== "INSERT_TEST_MARKER" || p.adapter_id !== ADAPTER_ID ||
      p.target_id !== DATABASE_ID || !DIGEST.test(p.payload_digest) ||
      !Number.isFinite(Date.parse(p.issued_at)) ||
      !Number.isFinite(Date.parse(p.expires_at))) {
    return { ok: false, reason: "permit_schema_or_scope_invalid" };
  }

  const now = Date.now();
  const issuedAt = Date.parse(p.issued_at);
  const expiresAt = Date.parse(p.expires_at);
  if (issuedAt > now + 30_000 || expiresAt <= now || expiresAt <= issuedAt ||
      expiresAt - issuedAt > 5 * 60_000) {
    return { ok: false, reason: "permit_expired_or_time_invalid" };
  }

  if (env.P0_LOCAL_ONLY !== "true" || !env.P0_PERMIT_PUBLIC_KEY_B64URL) {
    return { ok: false, reason: "p0_local_trust_configuration_missing" };
  }

  const actionDigest = await sha256Hex(canonicalizeJson(actionEnvelope));
  if (actionDigest !== p.payload_digest ||
      actionEnvelope.schema_version !== "1.0.0" ||
      actionEnvelope.action_type !== "INSERT_TEST_MARKER" ||
      actionEnvelope.adapter_id !== ADAPTER_ID ||
      actionEnvelope.target_id !== DATABASE_ID ||
      actionEnvelope.table !== TABLE ||
      typeof actionEnvelope.marker_value !== "string" ||
      !/^aston-p0-test-[a-f0-9-]{16,64}$/.test(actionEnvelope.marker_value)) {
    return { ok: false, reason: "action_digest_or_allowlist_mismatch" };
  }

  try {
    const publicKey = await importEd25519PublicKey(decodeBase64Url(env.P0_PERMIT_PUBLIC_KEY_B64URL));
    const signature = decodeBase64Url(signed.signature);
    const valid = await crypto.subtle.verify(
      { name: "Ed25519" },
      publicKey,
      signature,
      new TextEncoder().encode(canonicalizeJson(p)),
    );
    return valid
      ? { ok: true, payload: p, actionDigest }
      : { ok: false, reason: "permit_signature_invalid" };
  } catch {
    return { ok: false, reason: "permit_signature_invalid" };
  }
}

async function handleExecute(request: Request, env: P0Env): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (env.P0_LOCAL_ONLY !== "true" || !env.P0_DB) {
    return json({ ok: false, error: "p0_local_database_required" }, 503);
  }

  const body = await request.json<{
    permit?: SignedPermit;
    action_envelope?: Record<string, unknown>;
  }>().catch(() => null);
  if (!body?.permit || !body.action_envelope) {
    return json({ ok: false, error: "invalid_p0_request" }, 400);
  }

  const authorization = await verifyPermit(body.permit, body.action_envelope, env);
  if (!authorization.ok) return json({ ok: false, status: "DENIED", reason_code: authorization.reason }, 403);

  const { payload, actionDigest } = authorization;
  const operationId = crypto.randomUUID();
  const traceId = crypto.randomUUID();
  const markerValue = String(body.action_envelope.marker_value);

  try {
    // D1 batch is a single atomic transaction. A uniqueness violation in either
    // statement rolls back both permit consumption and marker insertion.
    await env.P0_DB.batch([
      env.P0_DB.prepare(
        "INSERT INTO p0_permit_consumptions (permit_id, operation_id, tenant_id, actor_id, action_digest, consumed_at) VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
      ).bind(payload.permit_id, operationId, payload.tenant_id, payload.actor_id, actionDigest),
      env.P0_DB.prepare(
        "INSERT INTO p0_action_markers (permit_id, operation_id, tenant_id, actor_id, marker_value, action_digest, committed_at) VALUES (?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
      ).bind(payload.permit_id, operationId, payload.tenant_id, payload.actor_id, markerValue, actionDigest),
    ]);
  } catch {
    const consumed = await env.P0_DB.prepare(
      "SELECT permit_id FROM p0_permit_consumptions WHERE permit_id = ?",
    ).bind(payload.permit_id).first();
    if (consumed) return json({ ok: false, status: "DENIED", reason_code: "permit_replay" }, 409);
    return json({ ok: false, status: "FAILED", reason_code: "d1_atomic_batch_failed" }, 503);
  }

  try {
    const row = await env.P0_DB.prepare(
      "SELECT id, permit_id, operation_id, tenant_id, actor_id, marker_value, action_digest, committed_at FROM p0_action_markers WHERE operation_id = ? AND tenant_id = ?",
    ).bind(operationId, payload.tenant_id).first<Record<string, unknown>>();
    if (!row) return json({ ok: false, status: "UNKNOWN", reason_code: "committed_row_readback_missing", operation_id }, 503);

    const storedRow = {
      id: Number(row.id),
      permit_id: String(row.permit_id),
      operation_id: String(row.operation_id),
      tenant_id: String(row.tenant_id),
      actor_id: String(row.actor_id),
      marker_value: String(row.marker_value),
      action_digest: String(row.action_digest),
      committed_at: String(row.committed_at),
    };
    const storedRowDigest = await sha256Hex(canonicalizeJson(storedRow));
    const resultStatement = {
      schema_version: "1.0.0",
      canonicalization: "ASTON_CANONICAL_JSON_V1",
      adapter_id: ADAPTER_ID,
      adapter_version: "p0.1.0",
      operation_id: operationId,
      permit_id: payload.permit_id,
      tenant_id: payload.tenant_id,
      actor_id: payload.actor_id,
      trace_id: traceId,
      action_digest: actionDigest,
      action_type: "INSERT_TEST_MARKER",
      database_id: DATABASE_ID,
      table: TABLE,
      row_id: storedRow.id,
      stored_row_digest: storedRowDigest,
      outcome: "committed",
      committed_at: storedRow.committed_at,
      timestamp_source: "D1_SQLITE_STRFTIME_UTC",
    };
    const resultDigest = await sha256Hex(canonicalizeJson(resultStatement));
    const evidenceRef = "p0-evidence:" + operationId;

    await env.P0_DB.prepare(
      "INSERT INTO p0_adapter_evidence (operation_id, permit_id, tenant_id, actor_id, trace_id, result_statement, result_digest, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
    ).bind(
      operationId, payload.permit_id, payload.tenant_id, payload.actor_id,
      traceId, canonicalizeJson(resultStatement), resultDigest,
    ).run();

    if (!env.P0_AUPC_SIGNING_KEY_PKCS8_B64URL || !env.P0_AUPC_KEY_ID) {
      return json({ ok: false, status: "UNKNOWN", reason_code: "p0_aupc_signing_configuration_missing", operation_id }, 503);
    }
    const privateKey = await importEd25519PrivateKey(
      decodeBase64Url(env.P0_AUPC_SIGNING_KEY_PKCS8_B64URL),
    );
    const receiptPayload = {
      receipt_type: "ASTON_AUPC",
      schema_version: "1.0.0",
      issuer: "ASTON_OS_P0_LOCAL_TEST",
      tenant_id: payload.tenant_id,
      principal: { actor_id: payload.actor_id, delegation_ref: payload.delegation_ref },
      operation: {
        operation_id: operationId,
        permit_id: payload.permit_id,
        action_digest: actionDigest,
        action_type: "INSERT_TEST_MARKER",
        target_id: DATABASE_ID,
        trace_id: traceId,
      },
      governance: {
        purpose: payload.purpose,
        policy_digest: payload.policy_digest,
        authorization_source: "ephemeral_p0_test_issuer",
        control_gate: "not_exercised_in_p0_adapter_test",
        safety_interlock: "not_exercised_in_p0_adapter_test",
        approval_ref: payload.approval_ref,
        approval_digest: payload.approval_digest,
      },
      execution: {
        state: "executed",
        outcome: "succeeded",
        adapter_id: ADAPTER_ID,
        adapter_receipt_digest: resultDigest,
        result_digest: resultDigest,
        evidence_ref: evidenceRef,
      },
      evidence: {
        digest: resultDigest,
        references: [evidenceRef],
        statement: resultStatement,
      },
    };
    const receipt = await signAttestation(
      receiptPayload,
      privateKey,
      env.P0_AUPC_KEY_ID,
      crypto.randomUUID(),
    );

    return json({
      ok: true,
      status: "EXECUTED",
      operation_id: operationId,
      permit_id: payload.permit_id,
      tenant_id: payload.tenant_id,
      actor_id: payload.actor_id,
      action_digest: actionDigest,
      target_id: DATABASE_ID,
      trace_id: traceId,
      result_digest: resultDigest,
      result_statement: resultStatement,
      evidence_ref: evidenceRef,
      receipt,
    }, 201);
  } catch {
    // The database effect may already be committed. Never claim failure or retry.
    return json({ ok: false, status: "UNKNOWN", reason_code: "post_commit_evidence_or_receipt_failure", operation_id }, 503);
  }
}

async function handleState(env: P0Env): Promise<Response> {
  if (env.P0_LOCAL_ONLY !== "true" || !env.P0_DB) {
    return json({ ok: false, error: "p0_local_database_required" }, 503);
  }
  const [consumptions, markers, evidence] = await Promise.all([
    env.P0_DB.prepare("SELECT COUNT(*) AS count FROM p0_permit_consumptions").first<{ count: number }>(),
    env.P0_DB.prepare("SELECT COUNT(*) AS count FROM p0_action_markers").first<{ count: number }>(),
    env.P0_DB.prepare("SELECT COUNT(*) AS count FROM p0_adapter_evidence").first<{ count: number }>(),
  ]);
  return json({
    ok: true,
    database_id: DATABASE_ID,
    counts: {
      permit_consumptions: Number(consumptions?.count ?? 0),
      action_markers: Number(markers?.count ?? 0),
      adapter_evidence: Number(evidence?.count ?? 0),
    },
  });
}

export default {
  async fetch(request: Request, env: P0Env): Promise<Response> {
    if (env.P0_LOCAL_ONLY !== "true") return json({ ok: false, error: "p0_local_only" }, 404);
    const path = new URL(request.url).pathname;
    if (path === "/health") return json({ ok: true, environment: "local-p0" });
    if (path === "/execute") return handleExecute(request, env);
    if (path === "/__p0/state" && request.method === "GET") return handleState(env);
    return json({ ok: false, error: "not_found" }, 404);
  },
};
