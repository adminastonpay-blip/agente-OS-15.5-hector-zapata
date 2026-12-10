import type { Env, Identity } from "../types";
import { canonicalizeIssuerTrustDescriptor } from "../crypto/sovereign-issuer-identity";
import { issueSafetyApproverToken, verifySafetyApproverToken } from "../core/safety-approver-token";

type EventType = "ISSUER_ENROLLED" | "ISSUER_ACTIVATED" | "ISSUER_SUSPENDED" | "ISSUER_REVOKED";
type Command = {
  issuer_id: string; event_type: EventType; event_id: string; recorded_at: string;
  reason_code: string; version: number; previous_event_hash: string | null;
  identity?: Record<string, unknown>;
};
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const DIGEST = /^[a-f0-9]{64}$/;
const TYPES: EventType[] = ["ISSUER_ENROLLED", "ISSUER_ACTIVATED", "ISSUER_SUSPENDED", "ISSUER_REVOKED"];

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function canonical(value: unknown): string { return canonicalizeIssuerTrustDescriptor(value); }
async function digest(value: unknown): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(value)));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
function decodeSubject(token: string): string | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const raw = atob(part.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - part.length % 4) % 4));
    const claims = JSON.parse(raw) as Record<string, unknown>;
    return typeof claims.sub === "string" ? claims.sub : null;
  } catch { return null; }
}
function parseCommand(value: unknown, includeChain: boolean): Command | null {
  if (!object(value) || Object.keys(value).some(k =>
    !["issuer_id", "event_type", "event_id", "recorded_at", "reason_code", "identity",
      ...(includeChain ? ["version", "previous_event_hash"] : [])].includes(k))) return null;
  const c = value as Record<string, unknown>;
  if (typeof c.issuer_id !== "string" || !ID.test(c.issuer_id) ||
      typeof c.event_type !== "string" || !TYPES.includes(c.event_type as EventType) ||
      typeof c.event_id !== "string" || !ID.test(c.event_id) ||
      typeof c.recorded_at !== "string" || !Number.isFinite(Date.parse(c.recorded_at)) ||
      Math.abs(Date.now() - Date.parse(c.recorded_at)) > 120_000 ||
      typeof c.reason_code !== "string" || !ID.test(c.reason_code)) return null;
  if (includeChain && (!Number.isSafeInteger(c.version) || Number(c.version) < 1 ||
      !(c.previous_event_hash === null || (typeof c.previous_event_hash === "string" && DIGEST.test(c.previous_event_hash))))) return null;
  if (c.event_type === "ISSUER_ENROLLED") {
    if (!object(c.identity) || c.identity.tenant_id === undefined ||
        c.identity.issuer_id !== c.issuer_id) return null;
  } else if (c.identity !== undefined) return null;
  return {
    issuer_id: c.issuer_id, event_type: c.event_type as EventType, event_id: c.event_id,
    recorded_at: c.recorded_at, reason_code: c.reason_code,
    ...(includeChain ? { version: Number(c.version), previous_event_hash: c.previous_event_hash as string | null } : {}),
    ...(c.identity ? { identity: c.identity } : {}),
  } as Command;
}
function canAct(identity: Identity): boolean {
  return identity.method === "access" && !!identity.actor && !!identity.tenant &&
    identity.roles.includes("issuer_admin");
}
function canRead(identity: Identity): boolean {
  return identity.method === "access" && !!identity.actor && !!identity.tenant &&
    (identity.roles.includes("issuer_admin") || identity.roles.includes("approver") || identity.roles.includes("issuer_auditor"));
}
function canApprove(identity: Identity): boolean {
  return identity.method === "access" && !!identity.actor && !!identity.tenant &&
    identity.roles.includes("approver");
}
function commandEvent(command: Command, tenant: string, actor: string, approver: string, approvalId: string) {
  return {
    schema_version: "1.0.0", event_id: command.event_id, tenant_id: tenant,
    issuer_id: command.issuer_id, event_type: command.event_type,
    version: command.version, previous_event_hash: command.previous_event_hash,
    recorded_at: command.recorded_at,
    actor: { actor_id: actor, role: "issuer_admin" },
    approval: { approver_id: approver, reference: approvalId, command_digest: "" },
    reason_code: command.reason_code,
    ...(command.identity ? { identity: { ...command.identity, tenant_id: tenant, issuer_id: command.issuer_id } } : {}),
  };
}
function unsignedCommand(event: ReturnType<typeof commandEvent>) {
  const { approval, ...rest } = event;
  return { ...rest, approval: { approver_id: approval.approver_id, reference: approval.reference } };
}

export async function handleIssuerLifecycle(
  path: string, req: Request, env: Env, identity: Identity,
  json: (data: unknown, status?: number) => Response,
): Promise<Response | null> {
  const historyPath = "/v1/issuer-identities/history";
  const approvePath = "/v1/issuer-identities/approve";
  const appendPath = "/v1/issuer-identities/commit";
  if (![historyPath, approvePath, appendPath].includes(path)) return null;
  if (!env.SOVEREIGN_ISSUER_IDENTITIES) return json({ ok: false, error: "issuer_identity_store_unavailable" }, 503);

  const stub = env.SOVEREIGN_ISSUER_IDENTITIES.get(env.SOVEREIGN_ISSUER_IDENTITIES.idFromName(identity.tenant));
  if (path === historyPath && req.method === "GET") {
    const issuer = new URL(req.url).searchParams.get("issuer_id") || "";
    if (!ID.test(issuer)) return json({ ok: false, error: "invalid_issuer_id" }, 400);
    const response = await stub.fetch("https://issuer.internal/v1/issuer-events/history?tenant_id=" +
      encodeURIComponent(identity.tenant) + "&issuer_id=" + encodeURIComponent(issuer));
    return new Response(response.body, { status: response.status, headers: response.headers });
  }
  if (path === approvePath && req.method === "POST") {
    if (!canApprove(identity)) return json({ ok: false, error: "verified_access_approver_required" }, 403);
    const body = await req.json<unknown>().catch(() => null);
    if (!object(body)) return json({ ok: false, error: "invalid_approval_command" }, 400);
    const command = parseCommand(body.command, false);
    const actorId = body.actor_id;
    const approvalId = body.approval_id;
    if (!command || typeof actorId !== "string" || !ID.test(actorId) ||
        typeof approvalId !== "string" || !ID.test(approvalId))
      return json({ ok: false, error: "invalid_approval_command" }, 400);
    if (actorId === identity.actor) return json({ ok: false, error: "requester_cannot_approve_own_issuer_change" }, 403);
    const headResponse = await stub.fetch("https://issuer.internal/v1/issuer-events/head");
    const head = await headResponse.json<{ version?: number; event_hash?: string | null }>()
      .catch((): { version?: number; event_hash?: string | null } => ({}));
    if (!headResponse.ok || !Number.isSafeInteger(head.version))
      return json({ ok: false, error: "issuer_identity_head_unavailable" }, 503);
    const event = commandEvent({ ...command, version: Number(head.version) + 1,
      previous_event_hash: head.event_hash ?? null }, identity.tenant, actorId, identity.actor, approvalId);
    const actionDigest = await digest(unsignedCommand(event));
    try {
      const approvalToken = await issueSafetyApproverToken(env, {
        sub: identity.actor, tenant_id: identity.tenant, roles: ["approver"],
        approval_id: approvalId, action_digest: actionDigest,
      });
      return json({ ok: true, approval_token: approvalToken, action_digest: actionDigest,
        approved_command: { ...command, version: event.version, previous_event_hash: event.previous_event_hash } }, 201);
    } catch {
      return json({ ok: false, error: "issuer_approval_signing_unavailable" }, 503);
    }
  }
  if (path === appendPath && req.method === "POST") {
    if (!canAct(identity)) return json({ ok: false, error: "verified_access_issuer_admin_required" }, 403);
    const body = await req.json<unknown>().catch(() => null);
    if (!object(body)) return json({ ok: false, error: "invalid_issuer_commit" }, 400);
    const command = parseCommand(body.command, true);
    if (!command || typeof body.approval_id !== "string" || !ID.test(body.approval_id) ||
        typeof body.approval_token !== "string")
      return json({ ok: false, error: "invalid_issuer_commit" }, 400);
    const approverId = decodeSubject(body.approval_token);
    if (!approverId || approverId === identity.actor)
      return json({ ok: false, error: "independent_approver_required" }, 403);
    const event = commandEvent(command, identity.tenant, identity.actor, approverId, body.approval_id);
    const actionDigest = await digest(unsignedCommand(event));
    const claims = await verifySafetyApproverToken(env, body.approval_token, {
      approval_id: body.approval_id, tenant_id: identity.tenant, action_digest: actionDigest,
    });
    if (!claims || claims.sub !== approverId || !claims.roles.includes("approver"))
      return json({ ok: false, error: "issuer_approval_token_invalid_or_out_of_scope" }, 403);
    event.approval.command_digest = actionDigest;
    const response = await stub.fetch("https://issuer.internal/v1/issuer-events/append", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(event),
    });
    return new Response(response.body, { status: response.status, headers: response.headers });
  }
  return json({ ok: false, error: "method_not_allowed" }, 405);
}
