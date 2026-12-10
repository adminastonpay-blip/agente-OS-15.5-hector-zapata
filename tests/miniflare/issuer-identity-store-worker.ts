import { SovereignIssuerIdentityStore } from "../../src/do/sovereign-issuer-identity-store.ts";
export { SovereignIssuerIdentityStore };

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  const object = value as Record<string, unknown>;
  return "{" + Object.keys(object).sort().map(k => JSON.stringify(k) + ":" + canonical(object[k])).join(",") + "}";
}
async function sha(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
async function event(type: "ISSUER_ENROLLED" | "ISSUER_ACTIVATED" | "ISSUER_SUSPENDED", version: number, previous: string | null) {
  const identity = {
    schema: "aston.crypto.issuer-identity", schema_version: "1.0.0",
    tenant_id: "tenant-alpha", issuer_id: "issuer-primary", status: "pending",
    created_at: "2026-12-10T10:00:00.000Z", activated_at: null,
    allowed_environments: ["development", "staging"],
    allowed_workloads: ["workload-api"], allowed_purposes: ["attestation"],
  };
  const value: Record<string, unknown> = {
    schema_version: "1.0.0", event_id: "issuer-event-" + version,
    tenant_id: "tenant-alpha", issuer_id: "issuer-primary", event_type: type,
    version, previous_event_hash: previous,
    recorded_at: new Date(Date.UTC(2026, 11, 10, 10, version)).toISOString(),
    actor: { actor_id: "operator-a", role: "issuer-admin" },
    approval: { approver_id: "approver-b", reference: "approval-" + version, command_digest: "" },
    reason_code: "miniflare-test",
  };
  if (type === "ISSUER_ENROLLED") value.identity = identity;
  const approval = value.approval as Record<string, unknown>;
  const { command_digest: _digest, ...approved } = approval;
  approval.command_digest = await sha(canonical({ ...value, approval: approved }));
  return value;
}
export default {
  async fetch(request: Request, env: any): Promise<Response> {
    const mode = new URL(request.url).searchParams.get("mode") || "ready";
    if (mode === "ready") return Response.json({ ok: true });
    const stub = env.ISSUER_IDENTITY_STORE.get(env.ISSUER_IDENTITY_STORE.idFromName("issuer-identity-ledger"));
    const base = "https://issuer-identity.internal";
    if (mode === "seed") {
      let previous: string | null = null;
      let finalEvent: Record<string, any> | null = null;
      for (const type of ["ISSUER_ENROLLED", "ISSUER_ACTIVATED", "ISSUER_SUSPENDED"] as const) {
        const version = previous === null ? 1 : type === "ISSUER_ACTIVATED" ? 2 : 3;
        finalEvent = await event(type, version, previous);
        const response = await stub.fetch(base + "/v1/issuer-events/append", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify(finalEvent),
        });
        const body = await response.json() as any;
        if (response.status !== 201) return Response.json({ ok: false, status: response.status, body }, { status: 500 });
        previous = body.event_hash;
      }
      if (!finalEvent) return Response.json({ ok: false, error: "missing_final_event" }, { status: 500 });
      const replay = await stub.fetch(base + "/v1/issuer-events/append", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(finalEvent),
      });
      const replayBody = await replay.json() as any;
      const conflicting = structuredClone(finalEvent);
      conflicting.reason_code = "different-command";
      const approval = conflicting.approval as Record<string, unknown>;
      const { command_digest: _digest, ...approved } = approval;
      approval.command_digest = await sha(canonical({ ...conflicting, approval: approved }));
      const conflict = await stub.fetch(base + "/v1/issuer-events/append", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(conflicting),
      });
      const conflictBody = await conflict.json() as any;
      const ok = replay.status === 200 && replayBody.idempotent === true &&
        replayBody.version === 3 && conflict.status === 409 &&
        conflictBody.error === "issuer_identity_event_id_conflict";
      return Response.json({ ok, version: 3, replayStatus: replay.status,
        replayIdempotent: replayBody.idempotent, conflictingReplayStatus: conflict.status },
        { status: ok ? 200 : 500 });
    }
    if (mode === "verify") {
      const resolved = await stub.fetch(base + "/v1/issuers/resolve?tenant_id=tenant-alpha&issuer_id=issuer-primary");
      const identity = await resolved.json() as any;
      const crossTenant = await stub.fetch(base + "/v1/issuers/resolve?tenant_id=tenant-beta&issuer_id=issuer-primary");
      const history = await stub.fetch(base + "/v1/issuer-events/history?tenant_id=tenant-alpha&issuer_id=issuer-primary");
      const events = await history.json() as any;
      const head = await stub.fetch(base + "/v1/issuer-events/head");
      const headBody = await head.json() as any;
      const ok = resolved.status === 200 && identity.identity?.status === "suspended" &&
        identity.version === 3 && crossTenant.status === 404 && events.events?.length === 3 &&
        head.status === 200 && headBody.version === 3 &&
        headBody.event_hash === events.events?.[2]?.event_hash;
      return Response.json({ ok, status: resolved.status, lifecycle: identity.identity?.status,
        crossTenantStatus: crossTenant.status, historyLength: events.events?.length,
        headVersion: headBody.version }, { status: ok ? 200 : 500 });
    }
    return Response.json({ ok: false, error: "unknown_mode" }, { status: 400 });
  },
};
