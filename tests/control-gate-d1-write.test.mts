import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { ControlGate } from "../src/core/control-gate.ts";
import { canonicalizeJson, sha256Hex } from "../src/core/attestation.ts";
import { verifyD1WritePermit } from "../src/core/d1-write-permit.ts";

const encode = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

test("ControlGate D1 flow: policy requires human approval, then issues a signed one-action permit", async () => {
  const pair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const privateKey = encode(new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", pair.privateKey)));
  const publicKey = encode(new Uint8Array(await webcrypto.subtle.exportKey("raw", pair.publicKey)));
  const identity = {
    actor: "operator-01", method: "access", tenant: "tenant-p1-test",
    roles: ["executor"], clearance: "confidential",
  } as any;
  const action = {
    action_type: "INSERT_TEST_MARKER",
    target_id: "aston-p1-local-d1",
    payload: { marker_id: "marker-p1-01", value: "synthetic-only" },
  };
  const actionDigest = await sha256Hex(canonicalizeJson(action));
  let approvalVerified = false;
  const env = {
    CONTROL_GATE_D1_SIGNING_KEY_PKCS8_B64URL: privateKey,
    CONTROL_GATE_D1_KEY_ID: "aston-p1-test-key",
    CONTROL_GATE_D1_PUBLIC_KEY_B64URL: publicKey,
    SAFETY: {
      idFromName(name: string) { assert.equal(name, "tenant-p1-test::safety"); return name; },
      get() {
        return { async fetch(url: string) {
          if (url.endsWith("/evaluate")) return Response.json({
            status: "pending_approval", approval_id: "apr-p1-d1-0001",
            policy: { decision: "require_approval", risk: "high" },
          });
          if (url.endsWith("/approval/verify")) {
            approvalVerified = true;
            return Response.json({
              tenant_id: identity.tenant, action_digest: actionDigest,
              policy_digest: "c".repeat(64), approval_digest: "d".repeat(64),
            });
          }
          return new Response("not found", { status: 404 });
        } };
      },
    },
  } as any;
  const gate = new ControlGate(env);
  const pending = await gate.authorizeD1Write(identity, action);
  assert.equal(pending.ok, false);
  if (!pending.ok) {
    assert.equal(pending.reason, "human_approval_required");
    assert.equal(pending.approval_id, "apr-p1-d1-0001");
  }
  const authorized = await gate.authorizeD1Write(identity, action, "apr-p1-d1-0001");
  assert.equal(authorized.ok, true);
  assert.equal(approvalVerified, true);
  if (!authorized.ok) return;
  const verified = await verifyD1WritePermit(env, authorized.permit, {
    tenant_id: identity.tenant, actor_id: identity.actor,
    action_type: action.action_type, target_id: action.target_id, payload: action.payload,
  });
  assert.equal(verified?.approval_id, "apr-p1-d1-0001");
  assert.equal(verified?.action_digest, actionDigest);
});

test("ControlGate D1 flow: missing SafetyInterlock approval evidence fails closed", async () => {
  const pair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const env = {
    CONTROL_GATE_D1_SIGNING_KEY_PKCS8_B64URL: encode(new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", pair.privateKey))),
    CONTROL_GATE_D1_KEY_ID: "aston-p1-test-key",
    SAFETY: { idFromName(name: string) { return name; }, get() {
      return { async fetch() { return Response.json({ tenant_id: "tenant-p1-test" }); } };
    } },
  } as any;
  const gate = new ControlGate(env);
  const result = await gate.authorizeD1Write({
    actor: "operator-01", method: "access", tenant: "tenant-p1-test",
    roles: ["executor"], clearance: "confidential",
  } as any, { action_type: "INSERT_TEST_MARKER", target_id: "aston-p1-local-d1", payload: {} }, "apr-p1-missing");
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "human_approval_not_verified_for_exact_action");
});
