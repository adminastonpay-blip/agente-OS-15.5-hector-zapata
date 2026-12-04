import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { handleProofIssue } from "../src/routes/proof.ts";
import {
  importEd25519PublicKey,
  verifyAttestation,
} from "../src/core/attestation.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const identity = {
  actor: "operator-1", method: "apikey" as const, tenant: "tenant-a",
  roles: ["operator", "executor"], clearance: "internal" as const,
};
const digest = "a".repeat(64);
const record = {
  operation_id: "op-123", tenant_id: "tenant-a", actor_id: "operator-1",
  authority_ref: "auth-123", action_digest: digest, target_digest: digest,
  policy_digest: digest, control_gate: "allowed" as const, safety_interlock: "allowed" as const,
  approval_required: true, human_approval: "verified" as const,
  execution_state: "simulated" as const, adapter_receipt_digest: null,
  outcome: "simulated" as const, evidence_digest: digest, evidence_refs: ["evidence-1"],
};
function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}
function makeEnv(overrides: Record<string, unknown> = {}) {
  const pairPromise = crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const source = { fetch: async (_url: string, _init: RequestInit) => response(record) };
  return pairPromise.then(async (pair) => {
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
    const rawPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const b64 = btoa(String.fromCharCode(...pkcs8)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
    return {
      env: { AUPC_PROOF_SOURCE: source, AUPC_SIGNING_KEY_PKCS8_B64URL: b64, AUPC_KEY_ID: "test-key-1", ...overrides } as any,
      publicKey: await importEd25519PublicKey(rawPublic),
      source,
    };
  });
}
function req(body: unknown) {
  return new Request("https://worker.test/v1/proof/issue", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
const json = (data: unknown, status = 200) => response(data, status);

test("issues a verifiable AUPC receipt from trusted source data", async () => {
  const { env, publicKey, source } = await makeEnv();
  let sourceRequest: any;
  source.fetch = async (_url: string, init: RequestInit) => {
    sourceRequest = JSON.parse(String(init.body));
    return response(record);
  };
  const result = await handleProofIssue("/v1/proof/issue", req({
    schema_version: "1.0.0", operation_id: "op-123",
    tenant_id: "attacker-tenant", outcome: "succeeded",
  }), env, identity, json);
  assert.equal(result?.status, 201);
  const body = await result!.json<any>();
  assert.equal(body.ok, true);
  assert.equal(await verifyAttestation(body.receipt, publicKey), true);
  assert.equal(body.receipt.payload.tenant_id, "tenant-a");
  assert.equal(body.receipt.payload.execution.state, "simulated");
  assert.equal(body.receipt.payload.execution.outcome, "simulated");
  assert.deepEqual(sourceRequest, {
    operation_id: "op-123", tenant_id: "tenant-a", actor_id: "operator-1",
  });
});

test("fails closed when proof source or signing configuration is missing", async () => {
  const { env } = await makeEnv();
  const noSource = await handleProofIssue("/v1/proof/issue", req({ schema_version: "1.0.0", operation_id: "op-123" }),
    { ...env, AUPC_PROOF_SOURCE: undefined }, identity, json);
  assert.equal(noSource?.status, 503);
  const noKey = await handleProofIssue("/v1/proof/issue", req({ schema_version: "1.0.0", operation_id: "op-123" }),
    { ...env, AUPC_SIGNING_KEY_PKCS8_B64URL: undefined }, identity, json);
  assert.equal(noKey?.status, 503);
});

test("rejects anonymous identity and invalid request", async () => {
  const { env } = await makeEnv();
  const anonymous = await handleProofIssue("/v1/proof/issue", req({ schema_version: "1.0.0", operation_id: "op-123" }),
    { ...identity, method: "public" }, env, json);
  assert.equal(anonymous?.status, 401);
  const invalid = await handleProofIssue("/v1/proof/issue", req({ schema_version: "2.0", operation_id: "op-123" }),
    env, identity, json);
  assert.equal(invalid?.status, 400);
});

test("rejects cross-tenant or cross-actor proof records", async () => {
  const { env, source } = await makeEnv();
  source.fetch = async () => response({ ...record, tenant_id: "tenant-b" });
  const result = await handleProofIssue("/v1/proof/issue", req({ schema_version: "1.0.0", operation_id: "op-123" }),
    env, identity, json);
  assert.equal(result?.status, 403);
});

test("requires human approval when policy marks it mandatory", async () => {
  const { env, source } = await makeEnv();
  source.fetch = async () => response({ ...record, human_approval: "not_required" });
  const result = await handleProofIssue("/v1/proof/issue", req({ schema_version: "1.0.0", operation_id: "op-123" }),
    env, identity, json);
  assert.equal(result?.status, 403);
});

test("never labels simulation as executed and requires adapter evidence for execution", async () => {
  const { env, source } = await makeEnv();
  source.fetch = async () => response({ ...record, execution_state: "executed", outcome: "succeeded" });
  const result = await handleProofIssue("/v1/proof/issue", req({ schema_version: "1.0.0", operation_id: "op-123" }),
    env, identity, json);
  assert.equal(result?.status, 409);
});
