import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { signD1WritePermit, verifyD1WritePermit } from "../src/core/d1-write-permit.ts";

const encode = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

test("ControlGate D1 permit: Ed25519 signature binds tenant, actor, target and canonical payload", async () => {
  const pair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const privateKey = encode(new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", pair.privateKey)));
  const publicKey = encode(new Uint8Array(await webcrypto.subtle.exportKey("raw", pair.publicKey)));
  const env = {
    CONTROL_GATE_D1_SIGNING_KEY_PKCS8_B64URL: privateKey,
    CONTROL_GATE_D1_KEY_ID: "aston-p1-d1-test-key",
    CONTROL_GATE_D1_PUBLIC_KEY_B64URL: publicKey,
  } as any;
  const identity = {
    actor: "operator-01", method: "access", tenant: "tenant-p1-test",
    roles: ["executor"], clearance: "confidential",
  } as any;
  const action = {
    action_type: "INSERT_TEST_MARKER",
    target_id: "aston-p1-local-d1",
    payload: { marker_id: "marker-001", value: "synthetic-only" },
  };
  const permit = await signD1WritePermit(env, identity, action, {
    policy_digest: "c".repeat(64),
    approval_id: "apr-p1-00000001",
    approval_digest: "d".repeat(64),
  });
  const expected = {
    tenant_id: identity.tenant, actor_id: identity.actor,
    action_type: action.action_type, target_id: action.target_id, payload: action.payload,
  };
  const verified = await verifyD1WritePermit(env, permit, expected);
  assert.equal(verified?.tenant_id, identity.tenant);
  assert.equal(verified?.approval_id, "apr-p1-00000001");
  assert.equal(await verifyD1WritePermit(env, permit, { ...expected, tenant_id: "other-tenant" }), null);
  assert.equal(await verifyD1WritePermit(env, permit, {
    ...expected, payload: { marker_id: "marker-001", value: "tampered" },
  }), null);
  assert.equal(await verifyD1WritePermit(env, { ...permit, envelope: { ...permit.envelope, signature: "invalid" } }, expected), null);
});
