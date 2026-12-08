import test from "node:test";
import assert from "node:assert/strict";
import { handleDefense } from "../src/routes/defense.ts";
import { webcrypto } from "node:crypto";
import { verifySafetyApproverToken } from "../src/core/safety-approver-token.ts";

test("DEFENSE-APPROVAL-ACTOR-001 / non-approver identities cannot issue human decisions", async () => {
  let safetyCalls = 0;
  const identity = {
    actor: "verified-operator-17", method: "access", tenant: "tenant-alpha",
    roles: ["executor"], clearance: "internal",
  } as any;
  const env = { SAFETY: { idFromName(name: string) { return name; }, get() {
    return { async fetch() { safetyCalls += 1; return Response.json({ status: "approved" }); } };
  } } } as any;
  const response = await handleDefense(
    "/v1/defense/approve",
    new Request("https://aston.test/v1/defense/approve", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ approval_id: "apr_fixture_001", approved: true, operator: "attacker" }),
    }),
    env, identity, (data, status = 200) => Response.json(data, { status }),
  );
  assert.equal(response?.status, 403);
  assert.equal(safetyCalls, 0);
});

test("DEFENSE-APPROVAL-INPUT-002 / malformed approval values fail closed before reaching SAFETY", async () => {
  let safetyCalls = 0;
  const identity = {
    actor: "verified-operator-17",
    method: "access",
    tenant: "tenant-alpha",
    roles: ["approver"],
    clearance: "internal",
  } as any;
  const env = {
    SAFETY: {
      idFromName(name: string) { return name; },
      get(_id: string) {
        return {
          async fetch() {
            safetyCalls += 1;
            return Response.json({ status: "approved" });
          },
        };
      },
    },
  } as any;

  for (const body of [
    { approval_id: "apr_fixture_002", approved: "false" },
    { approval_id: { forged: true }, approved: true },
  ]) {
    const response = await handleDefense(
      "/v1/defense/approve",
      new Request("https://aston.test/v1/defense/approve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      env,
      identity,
      (data, status = 200) => Response.json(data, { status }),
    );
    assert.equal(response?.status, 400);
  }
  assert.equal(safetyCalls, 0);
});


test("DEFENSE-APPROVAL-ACTOR-002 / Access approver receives a short-lived signed token bound to pending action", async () => {
  const pair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const encode = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
  const env = {
    SAFETY_APPROVER_TOKEN_SIGNING_KEY_PKCS8_B64URL: encode(new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", pair.privateKey))),
    SAFETY_APPROVER_TOKEN_PUBLIC_KEY_B64URL: encode(new Uint8Array(await webcrypto.subtle.exportKey("raw", pair.publicKey))),
    SAFETY_APPROVER_TOKEN_ISSUER: "aston-route-test",
    SAFETY: {
      idFromName(name: string) { return name; },
      get() {
        return { async fetch(url: string, init: RequestInit) {
          const body = JSON.parse(String(init.body));
          if (url.endsWith("/approval/context")) return Response.json({
            approval_id: body.approval_id, tenant_id: "tenant-alpha", requester_actor: "original-requester",
            action_digest: "a".repeat(64), expires_at: Date.now() + 60_000,
          });
          const claims = await verifySafetyApproverToken(env as any, body.operator_token, {
            approval_id: body.approval_id, tenant_id: "tenant-alpha", action_digest: "a".repeat(64),
          });
          assert.equal(claims?.sub, "verified-human-approver");
          assert.equal(claims?.roles.includes("approver"), true);
          return Response.json({ status: "approved", approval_id: body.approval_id });
        } };
      },
    },
  } as any;
  const identity = {
    actor: "verified-human-approver", method: "access", tenant: "tenant-alpha",
    roles: ["approver"], clearance: "confidential",
  } as any;
  const response = await handleDefense(
    "/v1/defense/approve",
    new Request("https://aston.test/v1/defense/approve", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ approval_id: "apr_fixture_003", approved: true }),
    }),
    env, identity, (data, status = 200) => Response.json(data, { status }),
  );
  assert.equal(response?.status, 200);
});


test("DEFENSE-APPROVAL-SELF-001 / requester cannot approve their own pending defense action", async () => {
  let decideCalls = 0;
  const identity = {
    actor: "same-requester-and-approver", method: "access", tenant: "tenant-alpha",
    roles: ["approver"], clearance: "internal",
  } as any;
  const env = {
    SAFETY: {
      idFromName(name: string) { return name; },
      get() { return { async fetch(url: string, init: RequestInit) {
        const body = JSON.parse(String(init.body));
        if (url.endsWith("/approval/context")) return Response.json({
          approval_id: body.approval_id, tenant_id: "tenant-alpha",
          requester_actor: identity.actor, action_digest: "b".repeat(64), expires_at: Date.now() + 60_000,
        });
        decideCalls += 1;
        return Response.json({ status: "approved" });
      } }; },
    },
  } as any;
  const response = await handleDefense(
    "/v1/defense/approve",
    new Request("https://aston.test/v1/defense/approve", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ approval_id: "apr_self_001", approved: true }),
    }),
    env, identity, (data, status = 200) => Response.json(data, { status }),
  );
  assert.equal(response?.status, 403);
  assert.equal(decideCalls, 0);
});
