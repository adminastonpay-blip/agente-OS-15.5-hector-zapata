import {
  assertSovereignIssuerIdentity,
  canonicalizeIssuerTrustDescriptor,
  type SovereignIssuerIdentity,
} from "../crypto/sovereign-issuer-identity";

type LifecycleEventType = "ISSUER_ENROLLED" | "ISSUER_ACTIVATED" | "ISSUER_SUSPENDED" | "ISSUER_REVOKED";

interface LifecycleEvent {
  schema_version: "1.0.0";
  event_id: string;
  tenant_id: string;
  issuer_id: string;
  event_type: LifecycleEventType;
  version: number;
  previous_event_hash: string | null;
  recorded_at: string;
  actor: { actor_id: string; role: string };
  approval: { approver_id: string; reference: string; command_digest: string };
  reason_code: string;
  identity?: SovereignIssuerIdentity;
  event_hash?: string;
}

interface StoredEvent {
  version: number;
  event_id: string;
  tenant_id: string;
  issuer_id: string;
  event_type: LifecycleEventType;
  event_json: string;
  event_hash: string;
  previous_event_hash: string | null;
  recorded_at: string;
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const DIGEST = /^[a-f0-9]{64}$/;
const TYPES: LifecycleEventType[] = ["ISSUER_ENROLLED", "ISSUER_ACTIVATED", "ISSUER_SUSPENDED", "ISSUER_REVOKED"];
const FIELDS = ["schema_version", "event_id", "tenant_id", "issuer_id", "event_type", "version",
  "previous_event_hash", "recorded_at", "actor", "approval", "reason_code", "identity", "event_hash"];

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function canonical(value: unknown): string {
  return canonicalizeIssuerTrustDescriptor(value);
}
async function sha256(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
function containsPrivateMaterial(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsPrivateMaterial);
  if (!record(value)) return false;
  return Object.entries(value).some(([key, child]) =>
    /private.?key|pkcs8|secret|seed|mnemonic|signing.?handle/i.test(key) || containsPrivateMaterial(child));
}
function validEvent(value: unknown): value is LifecycleEvent {
  if (!record(value) || containsPrivateMaterial(value) ||
      Object.keys(value).some(key => !FIELDS.includes(key))) return false;
  const e = value as unknown as LifecycleEvent;
  if (e.schema_version !== "1.0.0" || typeof e.event_id !== "string" || !ID.test(e.event_id) ||
      typeof e.tenant_id !== "string" || !ID.test(e.tenant_id) ||
      typeof e.issuer_id !== "string" || !ID.test(e.issuer_id) || !TYPES.includes(e.event_type) ||
      !Number.isSafeInteger(e.version) || e.version < 1 ||
      !(e.previous_event_hash === null || (typeof e.previous_event_hash === "string" && DIGEST.test(e.previous_event_hash))) ||
      typeof e.recorded_at !== "string" || !Number.isFinite(Date.parse(e.recorded_at)) ||
      !record(e.actor) || Object.keys(e.actor).some(k => !["actor_id", "role"].includes(k)) ||
      typeof e.actor.actor_id !== "string" || !ID.test(e.actor.actor_id) ||
      typeof e.actor.role !== "string" || !ID.test(e.actor.role) ||
      !record(e.approval) || Object.keys(e.approval).some(k => !["approver_id", "reference", "command_digest"].includes(k)) ||
      typeof e.approval.approver_id !== "string" || !ID.test(e.approval.approver_id) ||
      typeof e.approval.reference !== "string" || !ID.test(e.approval.reference) ||
      typeof e.approval.command_digest !== "string" || !DIGEST.test(e.approval.command_digest) ||
      e.actor.actor_id === e.approval.approver_id ||
      typeof e.reason_code !== "string" || !ID.test(e.reason_code)) return false;
  if (e.event_type === "ISSUER_ENROLLED") {
    if (!e.identity || e.identity.tenant_id !== e.tenant_id || e.identity.issuer_id !== e.issuer_id) return false;
    try { assertSovereignIssuerIdentity(e.identity); } catch { return false; }
  } else if (e.identity !== undefined) return false;
  return true;
}
function commandForDigest(event: LifecycleEvent): Record<string, unknown> {
  const { event_hash: _hash, approval, ...command } = event;
  const { command_digest: _digest, ...approved } = approval;
  return { ...command, approval: approved };
}
function transition(history: LifecycleEvent[], next: LifecycleEvent): boolean {
  const issuer = history.filter(e => e.tenant_id === next.tenant_id && e.issuer_id === next.issuer_id);
  if (next.event_type === "ISSUER_ENROLLED") return issuer.length === 0 && next.identity?.status === "pending";
  if (!issuer.some(e => e.event_type === "ISSUER_ENROLLED")) return false;
  const last = issuer[issuer.length - 1];
  if (last.event_type === "ISSUER_REVOKED") return false;
  if (next.event_type === "ISSUER_ACTIVATED") return last.event_type === "ISSUER_ENROLLED" || last.event_type === "ISSUER_SUSPENDED";
  if (next.event_type === "ISSUER_SUSPENDED") return last.event_type === "ISSUER_ACTIVATED";
  if (next.event_type === "ISSUER_REVOKED") return true;
  return false;
}

/**
 * Q0.5.2 durable issuer identity ledger. This object is deliberately not bound to
 * a public Worker route in this slice. Its caller must authenticate the actor,
 * independently authorize the approver, and derive tenant context from trusted
 * identity before invoking lifecycle mutations.
 */
export class SovereignIssuerIdentityStore {
  private readonly sql: SqlStorage;
  private appendQueue: Promise<void> = Promise.resolve();

  constructor(state: DurableObjectState) {
    this.sql = state.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS aston_issuer_identity_events (
        version INTEGER PRIMARY KEY,
        event_id TEXT NOT NULL UNIQUE,
        tenant_id TEXT NOT NULL,
        issuer_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        previous_event_hash TEXT,
        event_hash TEXT NOT NULL UNIQUE,
        recorded_at TEXT NOT NULL,
        event_json TEXT NOT NULL
      )
    `);
    this.sql.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_aston_issuer_identity_tenant_issuer
      ON aston_issuer_identity_events (tenant_id, issuer_id)
      WHERE event_type = 'ISSUER_ENROLLED'`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS idx_aston_issuer_identity_lookup
      ON aston_issuer_identity_events (tenant_id, issuer_id, version)`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS aston_issuer_identity_no_update
      BEFORE UPDATE ON aston_issuer_identity_events BEGIN
        SELECT RAISE(ABORT, 'aston_issuer_identity_events_are_append_only');
      END`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS aston_issuer_identity_no_delete
      BEFORE DELETE ON aston_issuer_identity_events BEGIN
        SELECT RAISE(ABORT, 'aston_issuer_identity_events_are_append_only');
      END`);
  }

  private async history(): Promise<LifecycleEvent[]> {
    const rows = this.sql.exec("SELECT version,event_id,tenant_id,issuer_id,event_type,event_json,event_hash,previous_event_hash,recorded_at FROM aston_issuer_identity_events ORDER BY version ASC").toArray() as unknown as StoredEvent[];
    const events: LifecycleEvent[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const event = JSON.parse(row.event_json) as LifecycleEvent;
      const { event_hash: storedHash, ...unsigned } = event;
      if (row.version !== i + 1 || event.version !== row.version || row.event_id !== event.event_id ||
          row.tenant_id !== event.tenant_id || row.issuer_id !== event.issuer_id ||
          row.event_type !== event.event_type || !validEvent(event) || storedHash !== row.event_hash ||
          row.previous_event_hash !== (i ? rows[i - 1].event_hash : null) ||
          event.previous_event_hash !== row.previous_event_hash || event.recorded_at !== row.recorded_at ||
          await sha256(canonical(unsigned)) !== row.event_hash) throw new Error("aston_issuer_identity_chain_invalid");
      events.push(event);
    }
    return events;
  }

  private enqueue(event: LifecycleEvent): Promise<Response> {
    const result = this.appendQueue.then(() => this.append(event));
    this.appendQueue = result.then(() => undefined, () => undefined);
    return result;
  }

  private async append(event: LifecycleEvent): Promise<Response> {
    try {
      // Validate the complete append-only chain before accepting even an idempotent replay.
      // Otherwise a replay could return a stored hash while bypassing detection of ledger tampering.
      const history = await this.history();
      const existingRows = this.sql.exec(
        "SELECT event_json,event_hash,version FROM aston_issuer_identity_events WHERE event_id = ?",
        event.event_id,
      ).toArray() as unknown as Array<{ event_json: string; event_hash: string; version: number }>;
      if (existingRows.length > 0) {
        const existing = JSON.parse(existingRows[0].event_json) as LifecycleEvent;
        const { event_hash: _existingHash, ...existingCommand } = existing;
        if (canonical(existingCommand) !== canonical(event)) {
          return Response.json({ ok: false, error: "issuer_identity_event_id_conflict" }, { status: 409 });
        }
        return Response.json({
          ok: true, idempotent: true, version: existingRows[0].version,
          event_hash: existingRows[0].event_hash,
        }, { status: 200 });
      }
      const latest = history[history.length - 1];
      if (event.version !== history.length + 1 || event.previous_event_hash !== (latest?.event_hash ?? null))
        return Response.json({ ok: false, error: "issuer_identity_sequence_conflict" }, { status: 409 });
      if (latest && Date.parse(event.recorded_at) < Date.parse(latest.recorded_at))
        return Response.json({ ok: false, error: "issuer_identity_time_regression" }, { status: 409 });
      if (await sha256(canonical(commandForDigest(event))) !== event.approval.command_digest)
        return Response.json({ ok: false, error: "issuer_identity_approval_digest_mismatch" }, { status: 403 });
      if (!transition(history, event))
        return Response.json({ ok: false, error: "issuer_identity_transition_invalid" }, { status: 409 });
      const hash = await sha256(canonical(event));
      const persisted = { ...event, event_hash: hash };
      this.sql.exec(`INSERT INTO aston_issuer_identity_events
        (version,event_id,tenant_id,issuer_id,event_type,previous_event_hash,event_hash,recorded_at,event_json)
        VALUES (?,?,?,?,?,?,?,?,?)`, event.version,event.event_id,event.tenant_id,event.issuer_id,event.event_type,
        event.previous_event_hash,hash,event.recorded_at,canonical(persisted));
      await this.history();
      return Response.json({ ok: true, version: event.version, event_hash: hash }, { status: 201 });
    } catch {
      return Response.json({ ok: false, error: "issuer_identity_store_unavailable" }, { status: 503 });
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/v1/issuer-events/head") {
      try {
        const events = await this.history();
        const latest = events[events.length - 1];
        return Response.json({ ok: true, version: events.length, event_hash: latest?.event_hash ?? null });
      } catch {
        return Response.json({ ok: false, error: "issuer_identity_history_unavailable" }, { status: 503 });
      }
    }
    if (request.method === "POST" && url.pathname === "/v1/issuer-events/append") {
      const body = await request.json<unknown>().catch(() => null);
      if (!validEvent(body) || body.event_hash !== undefined)
        return Response.json({ ok: false, error: "invalid_issuer_identity_event" }, { status: 400 });
      return this.enqueue(body);
    }
    if (request.method === "GET" && url.pathname === "/v1/issuers/resolve") {
      const tenant = url.searchParams.get("tenant_id");
      const issuer = url.searchParams.get("issuer_id");
      if (!tenant || !ID.test(tenant) || !issuer || !ID.test(issuer))
        return Response.json({ ok: false, error: "invalid_issuer_identity_lookup" }, { status: 400 });
      try {
        const history = (await this.history()).filter(e => e.tenant_id === tenant && e.issuer_id === issuer);
        const enrolled = history.find(e => e.event_type === "ISSUER_ENROLLED");
        if (!enrolled?.identity) return Response.json({ ok: false, error: "issuer_identity_not_found" }, { status: 404 });
        const last = history[history.length - 1];
        const status = last.event_type === "ISSUER_ACTIVATED" ? "active" :
          last.event_type === "ISSUER_SUSPENDED" ? "suspended" :
          last.event_type === "ISSUER_REVOKED" ? "revoked" : "pending";
        const identity = { ...enrolled.identity, status };
        if (!identity.activated_at) {
          const activation = history.find(e => e.event_type === "ISSUER_ACTIVATED");
          if (activation) identity.activated_at = activation.recorded_at;
        }
        return Response.json({ ok: true, identity, version: last.version, event_hash: last.event_hash });
      } catch {
        return Response.json({ ok: false, error: "issuer_identity_history_unavailable" }, { status: 503 });
      }
    }
    if (request.method === "GET" && url.pathname === "/v1/issuer-events/history") {
      const tenant = url.searchParams.get("tenant_id");
      const issuer = url.searchParams.get("issuer_id");
      if (!tenant || !ID.test(tenant) || !issuer || !ID.test(issuer))
        return Response.json({ ok: false, error: "invalid_issuer_identity_lookup" }, { status: 400 });
      try {
        const events = (await this.history()).filter(e => e.tenant_id === tenant && e.issuer_id === issuer);
        return Response.json({ ok: true, events, registry_version: (await this.history()).length });
      } catch {
        return Response.json({ ok: false, error: "issuer_identity_history_unavailable" }, { status: 503 });
      }
    }
    return Response.json({ ok: false, error: "not_found" }, { status: 404 });
  }
}
