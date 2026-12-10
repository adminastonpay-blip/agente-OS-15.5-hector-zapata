import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { handleIssuerLifecycle } from "../src/routes/issuer-lifecycle.ts";

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const tenantA = "tenant-alpha";
const operator = { actor: "operator-1", method: "access", tenant: tenantA, roles: ["issuer_admin"], clearance: "confidential" } as any;
const approver = { actor: "approver-1", method: "access", tenant: tenantA, roles: ["approver"], clearance: "confidential" } as any;
const identity = {
  schema: "aston.crypto.issuer-identity", schema_version: "1.0.0",
  tenant_id: tenantA, issuer_id: "issuer-primary", status: "pending",
  created_at: "2026-12-10T00:00:00.000Z", activated_at: null,
  allowed_environments: ["development", "staging"],
  allowed_workloads: ["workload-api"], allowed_purposes: ["attestation"],
};

async function fixture() {
  const pair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const signing = b64(new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", pair.privateKey)));
  const verifying = b64(new Uint8Array(await webcrypto.subtle.exportKey("raw", pair.publicKey)));
  const appended: any[] = [];
  const stubs = new Map<string, any>();
  const namespace = {
    idFromName(name: string) { return name; },
    get(id: string) {
      if (!stubs.has(id)) stubs.set(id, {
        async fetch(url: string, init?: RequestInit) {
          const path = new URL(url).pathname;
          if (path === "/v1/issuer-events/head") {
            const last = appended[appended.length - 1];
            return Response.json({ ok: true, version: appended.length, event_hash: last?.event_hash ?? null });
          }
          if (path === "/v1/issuer-events/append") {
            const event = JSON.parse(String(init?.body));
            const prior = appended.find(e => e.event_id === event.event_id);
            if (prior) {
              const { event_hash: _hash, ...priorUnsigned } = prior;
              const { event_hash: _incomingHash, ...incomingUnsigned } = event;
              if (JSON.stringify(priorUnsigned) === JSON.stringify(incomingUnsigned)) {
                return Response.json({ ok: true, idempotent: true, version: prior.version, event_hash: prior.event_hash }, { status: 200 });
              }
              return Response.json({ ok: false, error: "issuer_identity_event_id_conflict" }, { status: 409 });
            }
            const bytes = await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(event)));
            event.event_hash = Buffer.from(bytes).toString("hex");
            appended.push(event);
            return Response.json({ ok: true, version: event.version, event_hash: event.event_hash }, { status: 201 });
          }
          if (path === "/v1/issuer-events/history") return Response.json({ ok: true, events: appended, registry_version: appended.length });
          return Response.json({ ok: false }, { status: 404 });
        },
      });
      return stubs.get(id);
    },
  };
  const env: any = {
    SAFETY_APPROVER_TOKEN_SIGNING_KEY_PKCS8_B64URL: signing,
    SAFETY_APPROVER_TOKEN_PUBLIC_KEY_B64URL: verifying,
    SAFETY_APPROVER_TOKEN_ISSUER: "aston-test-issuer",
    SOVEREIGN_ISSUER_IDENTITIES: namespace,
  };
  return { env, appended };
}
const json = (data: unknown, status = 200) => Response.json(data, { status });
const command = () => ({
  issuer_id: "issuer-primary", event_type: "ISSUER_ENROLLED",
  event_id: "event-0001", recorded_at: new Date().toISOString(),
  reason_code: "initial-enrollment", identity,
});
const request = (path: string, body: unknown) => new Request("https://aston.test" + path, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});

test("issuer gateway requires independent Access approver and issuer_admin identities", async () => {
  const { env } = await fixture();
  const self = await handleIssuerLifecycle("/v1/issuer-identities/approve",
    request("/v1/issuer-identities/approve", { actor_id: approver.actor, approval_id: "approval-0001", command: command() }),
    env, approver, json);
  assert.equal(self?.status, 403);
  const wrongRole = await handleIssuerLifecycle("/v1/issuer-identities/commit",
    request("/v1/issuer-identities/commit", {}), env, approver, json);
  assert.equal(wrongRole?.status, 403);
});

test("issuer gateway signs exact tenant-scoped command and commits with trusted actor attribution", async () => {
  const { env, appended } = await fixture();
  const approvalResponse = await handleIssuerLifecycle("/v1/issuer-identities/approve",
    request("/v1/issuer-identities/approve", {
      actor_id: operator.actor, approval_id: "approval-0001", command: command(),
    }), env, approver, json);
  assert.equal(approvalResponse?.status, 201);
  const approved = await approvalResponse!.json() as any;
  assert.equal(typeof approved.approval_token, "string");
  const commitBody = { command: approved.approved_command, approval_id: "approval-0001", approval_token: approved.approval_token };
  const commit = await handleIssuerLifecycle("/v1/issuer-identities/commit",
    request("/v1/issuer-identities/commit", commitBody), env, operator, json);
  assert.equal(commit?.status, 201);
  assert.equal(appended.length, 1);
  assert.equal(appended[0].tenant_id, tenantA);
  assert.equal(appended[0].actor.actor_id, operator.actor);
  assert.equal(appended[0].approval.approver_id, approver.actor);

  const replay = await handleIssuerLifecycle("/v1/issuer-identities/commit",
    request("/v1/issuer-identities/commit", commitBody), env, operator, json);
  assert.equal(replay?.status, 200);
  assert.equal((await replay!.json() as any).idempotent, true);
  assert.equal(appended.length, 1);
});

test("issuer gateway rejects changed command and cross-tenant token reuse", async () => {
  const { env } = await fixture();
  const approvalResponse = await handleIssuerLifecycle("/v1/issuer-identities/approve",
    request("/v1/issuer-identities/approve", {
      actor_id: operator.actor, approval_id: "approval-0002", command: command(),
    }), env, approver, json);
  const approved = await approvalResponse!.json() as any;
  const tampered = { ...approved.approved_command, reason_code: "tampered" };
  const changed = await handleIssuerLifecycle("/v1/issuer-identities/commit",
    request("/v1/issuer-identities/commit", {
      command: tampered, approval_id: "approval-0002", approval_token: approved.approval_token,
    }), env, operator, json);
  assert.equal(changed?.status, 403);
  const otherTenant = { ...operator, tenant: "tenant-beta" };
  const crossTenant = await handleIssuerLifecycle("/v1/issuer-identities/commit",
    request("/v1/issuer-identities/commit", {
      command: approved.approved_command, approval_id: "approval-0002", approval_token: approved.approval_token,
    }), env, otherTenant, json);
  assert.equal(crossTenant?.status, 403);
});
