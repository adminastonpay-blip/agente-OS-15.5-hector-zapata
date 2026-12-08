/**
 * Sovereign AUPC public-key lifecycle registry.
 *
 * This SQLite Durable Object stores public keys and append-only lifecycle
 * events only. It never accepts or stores private signing material.
 *
 * The DO is intended to be reachable only through a private service binding.
 * The calling administrative service MUST authenticate actors, enforce
 * separation of duties, and validate approval provenance before forwarding
 * lifecycle commands. The DO independently checks the exact command digest,
 * actor/approver separation, event sequence, and hash chain.
 */
type EventType =
  | "KEY_REGISTERED"
  | "KEY_ACTIVATED"
  | "KEY_RETIRED"
  | "KEY_REVOKED"
  | "KEY_COMPROMISE_DECLARED";

interface KeyMaterial {
  algorithm: "Ed25519";
  public_key_raw_b64url: string;
  fingerprint_sha256: string;
}

interface RegistryEvent {
  schema_version: "1.0.0";
  event_id: string;
  registry_id: string;
  issuer_id: string;
  key_id: string;
  event_type: EventType;
  version: number;
  previous_event_hash: string | null;
  effective_at: string;
  recorded_at: string;
  actor: { actor_id: string; role: string };
  approval: { approver_id: string; reference: string; command_digest: string };
  reason_code: string;
  public_key?: KeyMaterial;
  event_hash?: string;
}

interface StoredEvent {
  version: number;
  registry_id: string;
  issuer_id: string;
  key_id: string;
  event_type: EventType;
  event_json: string;
  event_hash: string;
  previous_event_hash: string | null;
  recorded_at: string;
}

interface ProjectedKey {
  issuer_id: string;
  key_id: string;
  algorithm: "Ed25519";
  public_key_raw_b64url: string;
  status: "active" | "retired" | "revoked";
  valid_from: string;
  valid_until: string | null;
  revoked_at: string | null;
  compromise_effective_at: string | null;
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const DIGEST = /^[a-f0-9]{64}$/;
const B64URL_32 = /^[A-Za-z0-9_-]{43}$/;
const EVENT_TYPES: EventType[] = [
  "KEY_REGISTERED", "KEY_ACTIVATED", "KEY_RETIRED",
  "KEY_REVOKED", "KEY_COMPROMISE_DECLARED",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  const record = value as Record<string, unknown>;
  return "{" + Object.keys(record).sort().map((key) =>
    JSON.stringify(key) + ":" + canonical(record[key])
  ).join(",") + "}";
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function containsPrivateMaterial(value: unknown): boolean {
  if (!isRecord(value) && !Array.isArray(value)) return false;
  if (Array.isArray(value)) return value.some(containsPrivateMaterial);
  return Object.entries(value as Record<string, unknown>).some(([key, child]) =>
    /private.?key|pkcs8|secret|seed|mnemonic/i.test(key) || containsPrivateMaterial(child)
  );
}

function validEvent(value: unknown): value is RegistryEvent {
  if (!isRecord(value) || containsPrivateMaterial(value) ||
      Object.keys(value).some((key) => !["schema_version", "event_id", "registry_id", "issuer_id", "key_id", "event_type", "version", "previous_event_hash", "effective_at", "recorded_at", "actor", "approval", "reason_code", "public_key", "event_hash"].includes(key))) return false;
  const e = value as unknown as RegistryEvent;
  if (e.schema_version !== "1.0.0" ||
      typeof e.event_id !== "string" || !ID.test(e.event_id) ||
      typeof e.registry_id !== "string" || !ID.test(e.registry_id) ||
      typeof e.issuer_id !== "string" || !ID.test(e.issuer_id) ||
      typeof e.key_id !== "string" || !ID.test(e.key_id) ||
      !EVENT_TYPES.includes(e.event_type) ||
      !Number.isSafeInteger(e.version) || e.version < 1 ||
      !(e.previous_event_hash === null || (typeof e.previous_event_hash === "string" && DIGEST.test(e.previous_event_hash))) ||
      typeof e.effective_at !== "string" || !Number.isFinite(Date.parse(e.effective_at)) ||
      typeof e.recorded_at !== "string" || !Number.isFinite(Date.parse(e.recorded_at)) ||
      !isRecord(e.actor) || Object.keys(e.actor).some((key) => !["actor_id", "role"].includes(key)) ||
      typeof e.actor.actor_id !== "string" || !ID.test(e.actor.actor_id) ||
      typeof e.actor.role !== "string" || !ID.test(e.actor.role) ||
      !isRecord(e.approval) || Object.keys(e.approval).some((key) => !["approver_id", "reference", "command_digest"].includes(key)) ||
      typeof e.approval.approver_id !== "string" ||
      !ID.test(e.approval.approver_id) || typeof e.approval.reference !== "string" ||
      !ID.test(e.approval.reference) || typeof e.approval.command_digest !== "string" ||
      !DIGEST.test(e.approval.command_digest) ||
      e.actor.actor_id === e.approval.approver_id ||
      typeof e.reason_code !== "string" || !ID.test(e.reason_code)) return false;

  if (e.event_type === "KEY_REGISTERED") {
    if (!isRecord(e.public_key) ||
        Object.keys(e.public_key).some((key) => !["algorithm", "public_key_raw_b64url", "fingerprint_sha256"].includes(key)) ||
        e.public_key.algorithm !== "Ed25519" ||
        typeof e.public_key.public_key_raw_b64url !== "string" ||
        !B64URL_32.test(e.public_key.public_key_raw_b64url) ||
        typeof e.public_key.fingerprint_sha256 !== "string" ||
        !DIGEST.test(e.public_key.fingerprint_sha256)) return false;
  } else if (e.public_key !== undefined) {
    return false;
  }
  return true;
}

function commandForDigest(event: RegistryEvent): Record<string, unknown> {
  const { event_hash: _eventHash, approval, ...command } = event;
  const { command_digest: _commandDigest, ...approvedFields } = approval;
  return { ...command, approval: approvedFields };
}

function validateTransition(history: RegistryEvent[], next: RegistryEvent): boolean {
  const keyEvents = history.filter((event) => event.issuer_id === next.issuer_id && event.key_id === next.key_id);
  if (next.event_type === "KEY_REGISTERED") return keyEvents.length === 0;
  if (!keyEvents.some((event) => event.event_type === "KEY_REGISTERED")) return false;
  if (next.event_type === "KEY_ACTIVATED") return !keyEvents.some((event) => ["KEY_ACTIVATED", "KEY_RETIRED", "KEY_REVOKED"].includes(event.event_type));
  if (next.event_type === "KEY_RETIRED") return keyEvents.some((event) => event.event_type === "KEY_ACTIVATED") && !keyEvents.some((event) => ["KEY_RETIRED", "KEY_REVOKED"].includes(event.event_type));
  if (next.event_type === "KEY_REVOKED") return keyEvents.some((event) => event.event_type === "KEY_ACTIVATED") && !keyEvents.some((event) => event.event_type === "KEY_REVOKED");
  return !keyEvents.some((event) => event.event_type === "KEY_COMPROMISE_DECLARED");
}

function project(events: RegistryEvent[], issuerId: string, keyId: string): ProjectedKey | null {
  const history = events.filter((event) => event.issuer_id === issuerId && event.key_id === keyId);
  if (!history.length) return null;
  const registered = history.find((event) => event.event_type === "KEY_REGISTERED");
  if (!registered?.public_key) throw new Error("registry_key_history_incomplete");

  let activatedAt: string | null = null;
  let retiredAt: string | null = null;
  let revokedAt: string | null = null;
  let compromiseAt: string | null = null;
  let status: ProjectedKey["status"] = "retired";

  for (const event of history) {
    if (event.event_type === "KEY_ACTIVATED") {
      if (activatedAt !== null || revokedAt !== null || retiredAt !== null) {
        throw new Error("registry_key_transition_invalid");
      }
      activatedAt = event.effective_at;
      status = "active";
    } else if (event.event_type === "KEY_RETIRED") {
      if (activatedAt === null || retiredAt !== null || revokedAt !== null) {
        throw new Error("registry_key_transition_invalid");
      }
      retiredAt = event.effective_at;
      status = "retired";
    } else if (event.event_type === "KEY_REVOKED") {
      if (activatedAt === null || revokedAt !== null) {
        throw new Error("registry_key_transition_invalid");
      }
      revokedAt = event.effective_at;
      status = "revoked";
    } else if (event.event_type === "KEY_COMPROMISE_DECLARED") {
      if (compromiseAt !== null) throw new Error("registry_key_transition_invalid");
      compromiseAt = event.effective_at;
    }
  }
  if (!activatedAt) throw new Error("registry_key_not_activated");
  return {
    issuer_id: issuerId,
    key_id: keyId,
    algorithm: registered.public_key.algorithm,
    public_key_raw_b64url: registered.public_key.public_key_raw_b64url,
    status,
    valid_from: activatedAt,
    valid_until: retiredAt,
    revoked_at: revokedAt,
    compromise_effective_at: compromiseAt,
  };
}

export class SovereignKeyRegistry {
  private readonly sql: SqlStorage;

  constructor(state: DurableObjectState) {
    this.sql = state.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS aupc_registry_events (
        version INTEGER PRIMARY KEY,
        event_id TEXT NOT NULL UNIQUE,
        registry_id TEXT NOT NULL,
        issuer_id TEXT NOT NULL,
        key_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        previous_event_hash TEXT,
        event_hash TEXT NOT NULL UNIQUE,
        recorded_at TEXT NOT NULL,
        event_json TEXT NOT NULL
      )
    `);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS idx_aupc_registry_issuer_key_version
      ON aupc_registry_events (issuer_id, key_id, version)`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS aupc_registry_events_no_update
      BEFORE UPDATE ON aupc_registry_events BEGIN
        SELECT RAISE(ABORT, 'aupc_registry_events_are_append_only');
      END`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS aupc_registry_events_no_delete
      BEFORE DELETE ON aupc_registry_events BEGIN
        SELECT RAISE(ABORT, 'aupc_registry_events_are_append_only');
      END`);
  }

  private async readHistory(): Promise<RegistryEvent[]> {
    const rows = this.sql.exec(
      "SELECT version, registry_id, issuer_id, key_id, event_type, event_json, event_hash, previous_event_hash, recorded_at FROM aupc_registry_events ORDER BY version ASC"
    ).toArray() as unknown as StoredEvent[];
    const events: RegistryEvent[] = [];
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      const event = JSON.parse(row.event_json) as RegistryEvent;
      const { event_hash: storedHash, ...unsignedEvent } = event;
      if (row.version !== index + 1 || event.version !== row.version ||
          row.registry_id !== event.registry_id || row.issuer_id !== event.issuer_id ||
          row.key_id !== event.key_id || row.event_type !== event.event_type ||
          !validEvent(event) || storedHash !== row.event_hash ||
          (index === 0 ? row.previous_event_hash !== null : row.previous_event_hash !== rows[index - 1].event_hash) ||
          event.previous_event_hash !== row.previous_event_hash || event.recorded_at !== row.recorded_at ||
          await sha256(canonical(unsignedEvent)) !== row.event_hash) {
        throw new Error("registry_event_chain_invalid");
      }
      events.push(event);
    }
    return events;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/v1/events/append") {
      const body = await request.json<unknown>().catch(() => null);
      if (!validEvent(body) || body.event_hash !== undefined) {
        return Response.json({ ok: false, error: "invalid_registry_event" }, { status: 400 });
      }
      try {
        const history = await this.readHistory();
        const latest = history[history.length - 1];
        const expectedVersion = history.length + 1;
        if (body.version !== expectedVersion ||
            body.previous_event_hash !== (latest?.event_hash ?? null) ||
            (latest && Date.parse(body.recorded_at) < Date.parse(latest.recorded_at))) {
          return Response.json({ ok: false, error: "registry_sequence_conflict" }, { status: 409 });
        }
        if (latest && body.registry_id !== latest.registry_id) {
          return Response.json({ ok: false, error: "registry_scope_mismatch" }, { status: 409 });
        }
        if (await sha256(canonical(commandForDigest(body))) !== body.approval.command_digest) {
          return Response.json({ ok: false, error: "approved_command_digest_mismatch" }, { status: 403 });
        }
        if (!validateTransition(history, body)) {
          return Response.json({ ok: false, error: "registry_key_transition_invalid" }, { status: 409 });
        }
        if (body.event_type === "KEY_REGISTERED") {
          const encoded = body.public_key!.public_key_raw_b64url.replace(/-/g, "+").replace(/_/g, "/");
          const raw = Uint8Array.from(atob(encoded + "=".repeat((4 - (encoded.length % 4)) % 4)), (char) => char.charCodeAt(0));
          const canonicalKey = btoa(String.fromCharCode(...raw)).replace(/=/g, "").replace(/[+]/g, "-").replaceAll("/", "_");
          if (raw.length !== 32 || canonicalKey !== body.public_key!.public_key_raw_b64url ||
              await sha256("Ed25519\n" + canonicalKey) !== body.public_key!.fingerprint_sha256) {
            return Response.json({ ok: false, error: "registry_public_key_fingerprint_invalid" }, { status: 400 });
          }
        }
        const eventHash = await sha256(canonical(body));
        const persisted = { ...body, event_hash: eventHash };
        this.sql.exec(
          `INSERT INTO aupc_registry_events
            (version, event_id, registry_id, issuer_id, key_id, event_type,
             previous_event_hash, event_hash, recorded_at, event_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          body.version, body.event_id, body.registry_id, body.issuer_id, body.key_id,
          body.event_type, body.previous_event_hash, eventHash, body.recorded_at, canonical(persisted),
        );
        // Re-read the persisted hash chain after the append.
        await this.readHistory();
        return Response.json({ ok: true, version: body.version, event_hash: eventHash }, { status: 201 });
      } catch {
        return Response.json({ ok: false, error: "registry_storage_or_history_unavailable" }, { status: 503 });
      }
    }

    if (request.method === "POST" && (url.pathname === "/v1/keys/resolve" || url.pathname === "/v2/keys/resolve")) {
      const body = await request.json<unknown>().catch(() => null);
      const issuerScoped = url.pathname === "/v2/keys/resolve";
      const allowedKeys = issuerScoped ? ["issuer_id", "key_id"] : ["key_id"];
      if (!isRecord(body) || Object.keys(body).some((key) => !allowedKeys.includes(key)) ||
          typeof body.key_id !== "string" || !ID.test(body.key_id) ||
          (issuerScoped && (typeof body.issuer_id !== "string" || !ID.test(body.issuer_id)))) {
        return Response.json({ ok: false, error: "invalid_key_lookup" }, { status: 400 });
      }
      try {
        const history = await this.readHistory();
        const matchingIssuers = [...new Set(history.filter((event) => event.key_id === body.key_id).map((event) => event.issuer_id))];
        if (!issuerScoped && matchingIssuers.length > 1) {
          return Response.json({ ok: false, error: "key_lookup_ambiguous_issuer" }, { status: 409 });
        }
        const issuerId = issuerScoped ? body.issuer_id as string : matchingIssuers[0];
        const key = issuerId ? project(history, issuerId, body.key_id) : null;
        if (!key) return Response.json({ ok: false, error: "key_unknown" }, { status: 404 });
        const last = history[history.length - 1];
        return Response.json({
          ok: true,
          key,
          registry_version: history.length,
          registry_head_hash: last?.event_hash ?? null,
        });
      } catch {
        return Response.json({ ok: false, error: "registry_history_unavailable" }, { status: 503 });
      }
    }

    return Response.json({ ok: false, error: "not_found" }, { status: 404 });
  }
}
