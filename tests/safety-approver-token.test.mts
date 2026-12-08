import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { issueSafetyApproverToken, verifySafetyApproverToken } from "../src/core/safety-approver-token.ts";

const encode = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

async function signClaims(claims: Record<string, unknown>, privateKey: CryptoKey): Promise<string> {
  const header = encode(new TextEncoder().encode(JSON.stringify({ alg: "EdDSA", typ: "JWT" })));
  const payload = encode(new TextEncoder().encode(JSON.stringify(claims)));
  const input = header + "." + payload;
  const signature = await webcrypto.subtle.sign(
    { name: "Ed25519" }, privateKey, new TextEncoder().encode(input),
  );
  return input + "." + encode(new Uint8Array(signature));
}

test("SafetyInterlock approver token: verifies Ed25519 signature and exact approval scope", async () => {
  const pair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const privateKey = encode(new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", pair.privateKey)));
  const publicKey = encode(new Uint8Array(await webcrypto.subtle.exportKey("raw", pair.publicKey)));
  const env = {
    SAFETY_APPROVER_TOKEN_SIGNING_KEY_PKCS8_B64URL: privateKey,
    SAFETY_APPROVER_TOKEN_PUBLIC_KEY_B64URL: publicKey,
    SAFETY_APPROVER_TOKEN_ISSUER: "aston-p1-test-issuer",
  } as any;
  const token = await issueSafetyApproverToken(env, {
    sub: "human-approver-01",
    tenant_id: "tenant-p1-test",
    roles: ["approver"],
    approval_id: "apr-p1-00000001",
    action_digest: "a".repeat(64),
  });
  const expected = {
    approval_id: "apr-p1-00000001",
    tenant_id: "tenant-p1-test",
    action_digest: "a".repeat(64),
  };
  const claims = await verifySafetyApproverToken(env, token, expected);
  assert.equal(claims?.sub, "human-approver-01");
  assert.equal(claims?.roles.includes("approver"), true);
  assert.equal(await verifySafetyApproverToken(env, token + "x", expected), null);
  assert.equal(await verifySafetyApproverToken(env, token, { ...expected, tenant_id: "other-tenant" }), null);
  assert.equal(await verifySafetyApproverToken(env, token, { ...expected, action_digest: "b".repeat(64) }), null);

  const claimsPayload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
  const wrongIssuer = await signClaims({ ...claimsPayload, iss: "aston-untrusted-issuer" }, pair.privateKey);
  const wrongAudience = await signClaims({ ...claimsPayload, aud: "another-service" }, pair.privateKey);
  const now = Math.floor(Date.now() / 1000);
  const expired = await signClaims({ ...claimsPayload, iat: now - 91, exp: now - 1 }, pair.privateKey);
  assert.equal(await verifySafetyApproverToken(env, wrongIssuer, expected), null);
  assert.equal(await verifySafetyApproverToken(env, wrongAudience, expected), null);
  assert.equal(await verifySafetyApproverToken(env, expired, expected), null);
});

test("SafetyInterlock approver token: fails closed without configured trust key", async () => {
  assert.equal(await verifySafetyApproverToken({} as any, "not.a.jwt", {
    approval_id: "apr-p1-00000001",
    tenant_id: "tenant-p1-test",
    action_digest: "a".repeat(64),
  }), null);
});
