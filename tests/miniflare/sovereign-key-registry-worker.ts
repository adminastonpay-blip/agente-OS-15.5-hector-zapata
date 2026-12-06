import { SovereignKeyRegistry } from "../../src/do/sovereign-key-registry.ts";

export { SovereignKeyRegistry };

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  const record = value as Record<string, unknown>;
  return "{" + Object.keys(record).sort().map(key => JSON.stringify(key) + ":" + canonical(record[key])).join(",") + "}";
}
async function sha(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
function b64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/[+]/g, "-").replaceAll("/", "_");
}
async function makeEvent(
  eventType: "KEY_REGISTERED" | "KEY_ACTIVATED" | "KEY_REVOKED",
  version: number,
  previousHash: string | null,
) {
  const value: any = {
    schema_version: "1.0.0",
    event_id: "miniflare-registry-event-" + version,
    registry_id: "aston-registry-miniflare",
    issuer_id: "ASTON_OS",
    key_id: "miniflare-signing-key",
    event_type: eventType,
    version,
    previous_event_hash: previousHash,
    effective_at: "2026-12-06T10:00:00.000Z",
    recorded_at: new Date(Date.UTC(2026, 11, 6, 10, version)).toISOString(),
    actor: { actor_id: "operator-miniflare", role: "registry-admin" },
    approval: { approver_id: "approver-miniflare", reference: "approval-" + version, command_digest: "" },
    reason_code: "miniflare-test",
  };
  if (eventType === "KEY_REGISTERED") {
    const publicKey = b64url(new Uint8Array(32));
    value.public_key = {
      algorithm: "Ed25519",
      public_key_raw_b64url: publicKey,
      fingerprint_sha256: await sha("Ed25519\n" + publicKey),
    };
  }
  const { approval, ...command } = value;
  const { command_digest: _digest, ...approvalFields } = approval;
  value.approval.command_digest = await sha(canonical({ ...command, approval: approvalFields }));
  return value;
}

export default {
  async fetch(request: Request, env: any): Promise<Response> {
    try {
      const mode = new URL(request.url).searchParams.get("mode") || "ready";
      if (mode === "ready") return Response.json({ ok: true, ready: true });
      const stub = env.AUPC_KEY_REGISTRY.get(env.AUPC_KEY_REGISTRY.idFromName("miniflare-registry-singleton"));
      const post = (path: string, body: unknown) => stub.fetch("https://registry-test.internal" + path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });

      if (mode === "seed") {
        const registered = await post("/v1/events/append", await makeEvent("KEY_REGISTERED", 1, null));
        const registeredBody = await registered.json() as any;
        if (registered.status !== 201) return Response.json({ ok: false, step: "register", status: registered.status, body: registeredBody }, { status: 500 });
        const activated = await post("/v1/events/append", await makeEvent("KEY_ACTIVATED", 2, registeredBody.event_hash));
        const activatedBody = await activated.json() as any;
        if (activated.status !== 201) return Response.json({ ok: false, step: "activate", status: activated.status, body: activatedBody }, { status: 500 });
        const revoked = await post("/v1/events/append", await makeEvent("KEY_REVOKED", 3, activatedBody.event_hash));
        const revokedBody = await revoked.json() as any;
        const ok = revoked.status === 201 && revokedBody.version === 3;
        return Response.json({ ok, registered: registered.status, activated: activated.status, revoked: revoked.status }, { status: ok ? 200 : 500 });
      }

      if (mode === "verify") {
        const lookup = await post("/v1/keys/resolve", { key_id: "miniflare-signing-key" });
        const body = await lookup.json() as any;
        const ok = lookup.status === 200 && body.key?.status === "revoked" &&
          body.key?.revoked_at === "2026-12-06T10:00:00.000Z" &&
          body.key?.compromise_effective_at === null && body.registry_version === 3;
        return Response.json({ ok, lookupStatus: lookup.status, registryVersion: body.registry_version, key: body.key }, { status: ok ? 200 : 500 });
      }
      return Response.json({ ok: false, error: "unknown_mode" }, { status: 400 });
    } catch (error) {
      return Response.json({ ok: false, error: String((error as Error)?.message || error).slice(0, 300) }, { status: 500 });
    }
  },
};
