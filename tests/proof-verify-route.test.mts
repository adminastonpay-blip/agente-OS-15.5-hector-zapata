import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { canonicalizeJson, sha256Hex, signAttestation } from "../src/core/attestation.ts";
import { handleProofVerify } from "../src/routes/proof-verify.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const timestampAt = "2026-12-05T11:01:00.000Z";

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}
const json = (data: unknown, status = 200) => jsonResponse(data, status);
function request(body: unknown, method = "POST") {
  return new Request("https://aston.test/v1/proof/verify", {
    method,
    headers: { "content-type": "application/json" },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });
}

async function configuredFixture() {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const key = {
    key_id: "aston-route-test-key",
    algorithm: "Ed25519",
    public_key_raw_b64url: b64url(raw),
    status: "active",
    valid_from: "2026-12-01T00:00:00.000Z",
    valid_until: null,
    revoked_at: null,
    compromise_effective_at: null,
  };
  const receipt = await signAttestation({
    receipt_type: "ASTON_AUPC",
    schema_version: "1.0.0",
    receipt_id: "receipt-route-001",
    issuer: "ASTON_OS",
    tenant_id: "tenant-route-test",
  }, pair.privateKey, key.key_id, "attestation-route-001", "2026-12-05T11:00:00.000Z");
  const proof = { proof_type: "synthetic-test-only", value: "not a production timestamp" };
  const env = {
    AUPC_TRUST_REGISTRY: {
      fetch: async (_url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body));
        assert.deepEqual(Object.keys(body), ["key_id"], "registry lookup must match the strict key_id-only contract");
        return body.key_id === key.key_id
          ? jsonResponse({ ok: true, key })
          : jsonResponse({ ok: false }, 404);
      },
    },
    AUPC_TIMESTAMP_VERIFIER: {
      fetch: async (_url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body));
        if (body.proof?.value !== proof.value) return jsonResponse({ ok: false }, 400);
        return jsonResponse({
          ok: true,
          timestamp: {
            verified: true,
            timestamp: timestampAt,
            envelope_digest: await sha256Hex(canonicalizeJson(body.envelope)),
            source: "synthetic-test-timestamp-service",
          },
        });
      },
    },
  } as any;
  return {
    env,
    body: {
      schema_version: "1.0.0",
      evidence_package: {
        schema_version: "1.0.0",
        receipt,
        timestamp_proof: proof,
      },
    },
  };
}

test("public verify route returns VALID only after registry and timestamp services validate", async () => {
  const { env, body } = await configuredFixture();
  const response = await handleProofVerify("/v1/proof/verify", request(body), env, json);
  assert.equal(response?.status, 200);
  const result = await response!.json<any>();
  assert.equal(result.verification, "VALID");
  assert.equal(result.signature_valid, true);
  assert.equal(result.receipt_id, "receipt-route-001");
  assert.equal(result.limitations.some((item: string) => item.includes("convenience verifier")), true);
});

test("missing trust dependencies fails closed with INDETERMINATE and 503", async () => {
  const { body } = await configuredFixture();
  const response = await handleProofVerify("/v1/proof/verify", request(body), {} as any, json);
  assert.equal(response?.status, 503);
  const result = await response!.json<any>();
  assert.equal(result.verification, "INDETERMINATE");
});

test("malformed request is rejected before contacting trust services", async () => {
  let called = false;
  const env = {
    AUPC_TRUST_REGISTRY: { fetch: async () => { called = true; return jsonResponse({}); } },
    AUPC_TIMESTAMP_VERIFIER: { fetch: async () => { called = true; return jsonResponse({}); } },
  } as any;
  const response = await handleProofVerify("/v1/proof/verify", request({
    schema_version: "1.0.0",
    tenant_id: "attacker-controlled",
    evidence_package: {},
  }), env, json);
  assert.equal(response?.status, 400);
  assert.equal(called, false);
});

test("rejects unsupported trust_bundle_ref rather than implying bundle selection", async () => {
  const { env, body } = await configuredFixture();
  let called = false;
  env.AUPC_TRUST_REGISTRY.fetch = async () => { called = true; return jsonResponse({}); };
  const incompatible = {
    ...body,
    evidence_package: { ...body.evidence_package, trust_bundle_ref: "unimplemented-root:v1" },
  };
  const response = await handleProofVerify("/v1/proof/verify", request(incompatible), env, json);
  assert.equal(response?.status, 400);
  assert.equal(called, false);
});

test("unsupported methods return 405", async () => {
  const response = await handleProofVerify("/v1/proof/verify", request(null, "GET"), {} as any, json);
  assert.equal(response?.status, 405);
});

test("unknown public key cannot produce VALID", async () => {
  const { env, body } = await configuredFixture();
  env.AUPC_TRUST_REGISTRY.fetch = async () => jsonResponse({ ok: false }, 404);
  const response = await handleProofVerify("/v1/proof/verify", request(body), env, json);
  assert.equal(response?.status, 200);
  const result = await response!.json<any>();
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "key_unknown");
});
