import type { Env, Identity } from "../types";
import {
  importEd25519PrivateKey,
  signAttestation,
  canonicalizeJson,
  sha256Hex,
  type JsonValue,
} from "../core/attestation";

interface TrustedProofRecord {
  operation_id: string;
  tenant_id: string;
  actor_id: string;
  authority_ref: string;
  action_digest: string;
  target_digest: string;
  policy_digest: string;
  control_gate: "allowed";
  safety_interlock: "allowed";
  approval_required: boolean;
  human_approval: "verified" | "not_required";
  execution_state: "simulated" | "executed";
  adapter_receipt_digest: string | null;
  outcome: "simulated" | "succeeded" | "failed" | "unknown";
  evidence_digest: string;
  evidence_refs: string[];
}

const DIGEST = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

function decodeBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new TypeError("aupc_signing_key_invalid_encoding");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function validRecord(value: unknown): value is TrustedProofRecord {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  return typeof r.operation_id === "string" && ID.test(r.operation_id) &&
    typeof r.tenant_id === "string" && r.tenant_id.length > 0 &&
    typeof r.actor_id === "string" && r.actor_id.length > 0 &&
    typeof r.authority_ref === "string" && ID.test(r.authority_ref) &&
    typeof r.action_digest === "string" && DIGEST.test(r.action_digest) &&
    typeof r.target_digest === "string" && DIGEST.test(r.target_digest) &&
    typeof r.policy_digest === "string" && DIGEST.test(r.policy_digest) &&
    r.control_gate === "allowed" && r.safety_interlock === "allowed" &&
    typeof r.approval_required === "boolean" &&
    (r.human_approval === "verified" || r.human_approval === "not_required") &&
    (r.execution_state === "simulated" || r.execution_state === "executed") &&
    (r.adapter_receipt_digest === null ||
      (typeof r.adapter_receipt_digest === "string" && DIGEST.test(r.adapter_receipt_digest))) &&
    ["simulated", "succeeded", "failed", "unknown"].includes(String(r.outcome)) &&
    typeof r.evidence_digest === "string" && DIGEST.test(r.evidence_digest) &&
    Array.isArray(r.evidence_refs) && r.evidence_refs.length <= 64 &&
    r.evidence_refs.every((ref) => typeof ref === "string" && ID.test(ref));
}

/**
 * Issues a signed receipt only from an authenticated, trusted proof-source
 * record. Client-supplied claims are never copied into the signed payload.
 * The source binding is deliberately unconfigured by default (fail closed).
 */
export async function handleProofIssue(
  path: string,
  req: Request,
  env: Env,
  identity: Identity,
  json: (data: unknown, status?: number) => Response,
): Promise<Response | null> {
  if (path !== "/v1/proof/issue") return null;
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (identity.method === "public" || !identity.tenant || !identity.actor) {
    return json({ ok: false, error: "authenticated_tenant_identity_required" }, 401);
  }
  if (!env.AUPC_PROOF_SOURCE) {
    return json({ ok: false, error: "aupc_proof_source_unavailable" }, 503);
  }
  if (!env.AUPC_RECEIPTS) {
    return json({ ok: false, error: "aupc_receipt_store_unavailable" }, 503);
  }
  if (!env.AUPC_SIGNING_KEY_PKCS8_B64URL || !env.AUPC_KEY_ID) {
    return json({ ok: false, error: "aupc_signing_configuration_unavailable" }, 503);
  }

  const body = await req.json<unknown>().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ ok: false, error: "invalid_proof_request" }, 400);
  }
  const request = body as Record<string, unknown>;
  if (request.schema_version !== "1.0.0" ||
      typeof request.operation_id !== "string" || !ID.test(request.operation_id) ||
      (request.requested_receipt !== undefined && request.requested_receipt !== "AUPC_EXECUTION")) {
    return json({ ok: false, error: "invalid_proof_request" }, 400);
  }
  // Extra client fields (including tenant, actor, policy and outcome) are not trusted.
  let sourceResponse: Response;
  try {
    sourceResponse = await env.AUPC_PROOF_SOURCE.fetch("https://aston-proof-source.internal/v1/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        operation_id: request.operation_id,
        tenant_id: identity.tenant,
        actor_id: identity.actor,
      }),
    });
  } catch {
    return json({ ok: false, error: "aupc_proof_source_unavailable" }, 503);
  }
  if (!sourceResponse.ok) {
    return json({ ok: false, error: sourceResponse.status === 404 ? "proof_operation_not_found" : "proof_record_unavailable" },
      sourceResponse.status === 404 ? 404 : 503);
  }
  const recordValue = await sourceResponse.json<unknown>().catch(() => null);
  if (!validRecord(recordValue)) {
    return json({ ok: false, error: "proof_record_invalid" }, 503);
  }
  const record = recordValue;
  if (record.tenant_id !== identity.tenant || record.actor_id !== identity.actor ||
      record.operation_id !== request.operation_id) {
    return json({ ok: false, error: "proof_record_identity_mismatch" }, 403);
  }
  if (record.approval_required && record.human_approval !== "verified") {
    return json({ ok: false, error: "human_approval_required" }, 403);
  }
  if (!record.approval_required && record.human_approval !== "not_required" &&
      record.human_approval !== "verified") {
    return json({ ok: false, error: "human_approval_state_invalid" }, 403);
  }
  if (record.execution_state === "executed" &&
      (!record.adapter_receipt_digest || record.outcome === "simulated" || record.outcome === "unknown")) {
    return json({ ok: false, error: "execution_evidence_incomplete" }, 409);
  }
  if (record.execution_state === "simulated" && record.outcome !== "simulated") {
    return json({ ok: false, error: "simulation_state_mismatch" }, 409);
  }

  try {
    const sourceDigest = await sha256Hex(canonicalizeJson(record));
    const tenantPartition = await sha256Hex(`ASTON_AUPC_RECEIPT_STORE_V1:${record.tenant_id}`);
    const receiptStore = env.AUPC_RECEIPTS.get(
      env.AUPC_RECEIPTS.idFromName(`aston-aupc-tenant-v1:${tenantPartition}`),
    );
    const privateKey = await importEd25519PrivateKey(decodeBase64Url(env.AUPC_SIGNING_KEY_PKCS8_B64URL));
    const receiptId = crypto.randomUUID();
    const payload: JsonValue = {
      receipt_type: "ASTON_AUPC",
      schema_version: "1.0.0",
      receipt_id: receiptId,
      issuer: "ASTON_OS",
      tenant_id: record.tenant_id,
      principal: { actor_id: record.actor_id, authority_ref: record.authority_ref },
      operation: {
        operation_id: record.operation_id,
        action_digest: record.action_digest,
        target_digest: record.target_digest,
      },
      governance: {
        policy_digest: record.policy_digest,
        control_gate: record.control_gate,
        safety_interlock: record.safety_interlock,
        approval_required: record.approval_required,
        human_approval: record.human_approval,
      },
      execution: {
        state: record.execution_state,
        adapter_receipt_digest: record.adapter_receipt_digest,
        outcome: record.outcome,
      },
      evidence: { digest: record.evidence_digest, references: record.evidence_refs },
    };
    const envelope = await signAttestation(
      payload, privateKey, env.AUPC_KEY_ID, crypto.randomUUID(),
    );
    let storedResponse: Response;
    try {
      storedResponse = await receiptStore.fetch("https://aupc-receipts.internal/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenant_id: record.tenant_id,
          operation_id: record.operation_id,
          receipt_id: receiptId,
          source_digest: sourceDigest,
          envelope,
        }),
      });
    } catch {
      return json({ ok: false, error: "aupc_receipt_store_unavailable" }, 503);
    }
    const stored = await storedResponse.json<{
      ok?: boolean; created?: boolean; receipt_id?: string; envelope?: unknown; error?: string;
    }>().catch(() => null);
    if (!storedResponse.ok || !stored?.ok || !stored.envelope || !stored.receipt_id) {
      const status = storedResponse.status === 409 ? 409 : 503;
      return json({ ok: false, error: stored?.error || "aupc_receipt_persistence_failed" }, status);
    }
    return json({
      ok: true,
      receipt: stored.envelope,
      idempotent_replay: stored.created !== true,
    }, stored.created === true ? 201 : 200);
  } catch {
    return json({ ok: false, error: "aupc_receipt_signing_failed" }, 503);
  }
}
