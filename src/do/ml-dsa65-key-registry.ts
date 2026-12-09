import {
  assertMlDsa65PublicKeyRegistration,
  type MlDsa65PublicKeyRegistration,
} from "../crypto/ml-dsa65-public-key-contract.ts";

type EventType = "KEY_REGISTERED" | "KEY_ACTIVATED" | "KEY_RETIRED" | "KEY_REVOKED" | "KEY_COMPROMISE_DECLARED";

interface PublicKeyDescriptor {
  profile_id: "aston.sig.ml-dsa-65.v1";
  algorithm: "ML-DSA-65";
  encoding: "DER-SPKI";
  public_key_spki_der_b64: string;
  fingerprint_sha256: string;
}

interface RegistryEvent {
  schema_version: "1.0.0";
  event_id: string;
  registry_id: string;
  tenant_id: string;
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
  public_key?: PublicKeyDescriptor;
  event_hash?: string;
}

interface StoredEvent {
  version: number;
  event_id: string;
  registry_id: string;
  tenant_id: string;
  issuer_id: string;
  key_id: string;
  event_type: EventType;
  event_json: string;
  event_hash: string;
  previous_event_hash: string | null;
  recorded_at: string;
}

interface ProjectedKey {
  tenant_id: string;
  issuer_id: string;
  key_id: string;
  profile_id: "aston.sig.ml-dsa-65.v1";
  algorithm: "ML-DSA-65";
  encoding: "DER-SPKI";
  public_key_spki_der_b64: string;
  fingerprint_sha256: string;
  status: "active" | "retired" | "revoked" | "compromised";
  valid_from: string;
  valid_until: string | null;
  revoked_at: string | null;
  compromise_effective_at: string | null;
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const DIGEST = /^[a-f0-9]{64}$/;
const EVENT_TYPES: EventType[] = [
  "KEY_REGISTERED", "KEY_ACTIVATED", "KEY_RETIRED", "KEY_REVOKED", "KEY_COMPROMISE_DECLARED",
];
const TOP_LEVEL_KEYS = [
  "schema_version", "event_id", "registry_id", "tenant_id", "issuer_id", "key_id",
  "event_type", "version", "previous_event_hash", "effective_at", "recorded_at",
  "actor", "approval", "reason_code", "public_key", "event_hash",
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
  if (Array.isArray(value)) return value.some(containsPrivateMaterial);
  if (!isRecord(value)) return false;
  return Object.entries(value).some(([key, child]) =>
    /private.?key|pkcs8|secret|seed|mnemonic|signing.?handle/i.test(key) || containsPrivateMaterial(child)
  );
}

function validEventShape(value: unknown): value is RegistryEvent {
  if (!isRecord(value) || containsPrivateMaterial(value) ||
      Object.keys(value).some((key) => !TOP_LEVEL_KEYS.includes(key))) return false;
  const event = value as unknown as RegistryEvent;
  if (event.schema_version !== "1.0.0" ||
      typeof event.event_id !== "string" || !ID.test(event.event_id) ||
      typeof event.registry_id !== "string" || !ID.test(event.registry_id) ||
      typeof event.tenant_id !== "string" || !ID.test(event.tenant_id) ||
      typeof event.issuer_id !== "string" || !ID.test(event.issuer_id) ||
      typeof event.key_id !== "string" || !ID.test(event.key_id) ||
      !EVENT_TYPES.includes(event.event_type) ||
      !Number.isSafeInteger(event.version) || event.version < 1 ||
      !(event.previous_event_hash === null || (typeof event.previous_event_hash === "string" && DIGEST.test(event.previous_event_hash))) ||
      typeof event.effective_at !== "string" || !Number.isFinite(Date.parse(event.effective_at)) ||
      typeof event.recorded_at !== "string" || !Number.isFinite(Date.parse(event.recorded_at)) ||
      !isRecord(event.actor) || Object.keys(event.actor).some((key) => !["actor_id", "role"].includes(key)) ||
      typeof event.actor.actor_id !== "string" || !ID.test(event.actor.actor_id) ||
      typeof event.actor.role !== "string" || !ID.test(event.actor.role) ||
      !isRecord(event.approval) || Object.keys(event.approval).some((key) => !["approver_id", "reference", "command_digest"].includes(key)) ||
      typeof event.approval.approver_id !== "string" || !ID.test(event.approval.approver_id) ||
      typeof event.approval.reference !== "string" || !ID.test(event.approval.reference) ||
      typeof event.approval.command_digest !== "string" || !DIGEST.test(event.approval.command_digest) ||
      event.actor.actor_id === event.approval.approver_id ||
      typeof event.reason_code !== "string" || !ID.test(event.reason_code)) return false;

  if (event.event_type === "KEY_REGISTERED") {
    if (!isRecord(event.public_key) ||
        Object.keys(event.public_key).some((key) => ![
          "profile_id", "algorithm", "encoding", "public_key_spki_der_b64", "fingerprint_sha256",
        ].includes(key)) ||
        event.public_key.profile_id !== "aston.sig.ml-dsa-65.v1" ||
        event.public_key.algorithm !== "ML-DSA-65" ||
        event.public_key.encoding !== "DER-SPKI" ||
        typeof event.public_key.public_key_spki_der_b64 !== "string" ||
        typeof event.public_key.fingerprint_sha256 !== "string" ||
        !DIGEST.test(event.public_key.fingerprint_sha256)) return false;
  } else if (event.public_key !== undefined) {
    return false;
  }
  return true;
}

function registrationFor(event: RegistryEvent): MlDsa65PublicKeyRegistration {
  const key = event.public_key!;
  return {
    schema_version: "1.0.0",
    profile_id: key.profile_id,
    algorithm: key.algorithm,
    encoding: key.encoding,
    tenant_id: event.tenant_id,
    issuer_id: event.issuer_id,
    key_id: event.key_id,
    public_key_spki_der_b64: key.public_key_spki_der_b64,
    fingerprint_sha256: key.fingerprint_sha256,
  };
}

function commandForDigest(event: RegistryEvent): Record<string, unknown> {
  const { event_hash: _eventHash, approval, ...command } = event;
  const { command_digest: _commandDigest, ...approvedFields } = approval;
  return { ...command, approval: approvedFields };
}

function validateTransition(history: RegistryEvent[], next: RegistryEvent): boolean {
  const events = history.filter((event) =>
    event.tenant_id === next.tenant_id && event.issuer_id === next.issuer_id && event.key_id === next.key_id
  );
  if (next.event_type === "KEY_REGISTERED") return events.length === 0;
  if (!events.some((event) => event.event_type === "KEY_REGISTERED")) return false;
  if (next.event_type === "KEY_ACTIVATED") {
    return !events.some((event) => ["KEY_ACTIVATED", "KEY_RETIRED", "KEY_REVOKED", "KEY_COMPROMISE_DECLARED"].includes(event.event_type));
  }
  if (next.event_type === "KEY_RETIRED") {
    return events.some((event) => event.event_type === "KEY_ACTIVATED") &&
      !events.some((event) => ["KEY_RETIRED", "KEY_REVOKED"].includes(event.event_type));
  }
  if (next.event_type === "KEY_REVOKED") {
    return events.some((event) => event.event_type === "KEY_ACTIVATED") &&
      !events.some((event) => event.event_type === "KEY_REVOKED");
  }
  return events.some((event) => event.event_type === "KEY_ACTIVATED") &&
    !events.some((event) => event.event_type === "KEY_COMPROMISE_DECLARED");
}

function project(events: RegistryEvent[], tenantId: string, issuerId: string, keyId: string): ProjectedKey | null {
  const history = events.filter((event) =>
    event.tenant_id === tenantId && event.issuer_id === issuerId && event.key_id === keyId
  );
  if (!history.length) return null;
  const registered = history.find((event) => event.event_type === "KEY_REGISTERED");
  if (!registered?.public_key) throw new Error("mldsa65_registry_key_history_incomplete");

  let activatedAt: string | null = null;
  let retiredAt: string | null = null;
  let revokedAt: string | null = null;
  let compromiseAt: string | null = null;
  let status: ProjectedKey["status"] = "retired";
  for (const event of history) {
    if (event.event_type === "KEY_ACTIVATED") {
      if (activatedAt !== null || revokedAt !== null || retiredAt !== null) throw new Error("mldsa65_registry_transition_invalid");
      activatedAt = event.effective_at;
      status = "active";
    } else if (event.event_type === "KEY_RETIRED") {
      if (activatedAt === null || retiredAt !== null || revokedAt !== null) throw new Error("mldsa65_registry_transition_invalid");
      retiredAt = event.effective_at;
      status = "retired";
    } else if (event.event_type === "KEY_REVOKED") {
      if (activatedAt === null || revokedAt !== null) throw new Error("mldsa65_registry_transition_invalid");
      revokedAt = event.effective_at;
      status = "revoked";
    } else if (event.event_type === "KEY_COMPROMISE_DECLARED") {
      if (compromiseAt !== null) throw new Error("mldsa65_registry_transition_invalid");
      compromiseAt = event.effective_at;
      status = "compromised";
    }
  }
  if (!activatedAt) throw new Error("mldsa65_registry_key_not_activated");
  return {
    tenant_id: tenantId, issuer_id: issuerId, key_id: keyId,
    ...registered.public_key, status, valid_from: activatedAt, valid_until: retiredAt,
    revoked_at: revokedAt, compromise_effective_at: compromiseAt,
  };
}

/**
 * Dedicated ML-DSA-65 public-key registry. Keep the Ed25519 SovereignKeyRegistry
 * unchanged; this Durable Object has its own namespace, schema and tenant-scoped API.
 */
export class MlDsa65KeyRegistry {
  private readonly sql: SqlStorage;

  constructor(state: DurableObjectState) {
    this.sql = state.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS aston_ml_dsa65_registry_events (
        version INTEGER PRIMARY KEY,
        event_id TEXT NOT NULL UNIQUE,
        registry_id TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        issuer_id TEXT NOT NULL,
        key_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        previous_event_hash TEXT,
        event_hash TEXT NOT NULL UNIQUE,
        recorded_at TEXT NOT NULL,
        event_json TEXT NOT NULL
      )
    `);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS idx_aston_mldsa65_tenant_issuer_key
      ON aston_ml_dsa65_registry_events (tenant_id, issuer_id, key_id, version)`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS aston_mldsa65_events_no_update
      BEFORE UPDATE ON aston_ml_dsa65_registry_events BEGIN
        SELECT RAISE(ABORT, 'aston_ml_dsa65_registry_events_are_append_only');
      END`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS aston_mldsa65_events_no_delete
      BEFORE DELETE ON aston_ml_dsa65_registry_events BEGIN
        SELECT RAISE(ABORT, 'aston_ml_dsa65_registry_events_are_append_only');
      END`);
  }

  private async readHistory(): Promise<RegistryEvent[]> {
    const rows = this.sql.exec(
      "SELECT version, event_id, registry_id, tenant_id, issuer_id, key_id, event_type, event_json, event_hash, previous_event_hash, recorded_at FROM aston_ml_dsa65_registry_events ORDER BY version ASC"
    ).toArray() as unknown as StoredEvent[];
    const events: RegistryEvent[] = [];
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      const event = JSON.parse(row.event_json) as RegistryEvent;
      const { event_hash: storedHash, ...unsignedEvent } = event;
      if (row.version !== index + 1 || event.version !== row.version ||
          row.event_id !== event.event_id || row.registry_id !== event.registry_id ||
          row.tenant_id !== event.tenant_id || row.issuer_id !== event.issuer_id ||
          row.key_id !== event.key_id || row.event_type !== event.event_type ||
          !validEventShape(event) || storedHash !== row.event_hash ||
          (index === 0 ? row.previous_event_hash !== null : row.previous_event_hash !== rows[index - 1].event_hash) ||
          event.previous_event_hash !== row.previous_event_hash || event.recorded_at !== row.recorded_at ||
          await sha256(canonical(unsignedEvent)) !== row.event_hash) {
        throw new Error("mldsa65_registry_event_chain_invalid");
      }
      if (event.event_type === "KEY_REGISTERED") await assertMlDsa65PublicKeyRegistration(registrationFor(event));
      events.push(event);
    }
    return events;
  }

  private appendQueue: Promise<void> = Promise.resolve();

  private enqueueAppend(body: RegistryEvent): Promise<Response> {
    const result = this.appendQueue.then(() => this.appendEvent(body));
    this.appendQueue = result.then(() => undefined, () => undefined);
    return result;
  }

  private async appendEvent(body: RegistryEvent): Promise<Response> {
    try {
      const history = await this.readHistory();
      const latest = history[history.length - 1];
      if (body.version !== history.length + 1 ||
          body.previous_event_hash !== (latest?.event_hash ?? null) ||
          (latest && Date.parse(body.recorded_at) < Date.parse(latest.recorded_at))) {
        return Response.json({ ok: false, error: "mldsa65_registry_sequence_conflict" }, { status: 409 });
      }
      if (latest && body.registry_id !== latest.registry_id) {
        return Response.json({ ok: false, error: "mldsa65_registry_scope_mismatch" }, { status: 409 });
      }
      if (await sha256(canonical(commandForDigest(body))) !== body.approval.command_digest) {
        return Response.json({ ok: false, error: "mldsa65_approved_command_digest_mismatch" }, { status: 403 });
      }
      if (history.some((event) => event.issuer_id === body.issuer_id && event.tenant_id !== body.tenant_id)) {
        return Response.json({ ok: false, error: "mldsa65_issuer_tenant_binding_conflict" }, { status: 409 });
      }
      if (!validateTransition(history, body)) {
        return Response.json({ ok: false, error: "mldsa65_registry_key_transition_invalid" }, { status: 409 });
      }
      const eventHash = await sha256(canonical(body));
      const persisted = { ...body, event_hash: eventHash };
      this.sql.exec(
        `INSERT INTO aston_ml_dsa65_registry_events
          (version, event_id, registry_id, tenant_id, issuer_id, key_id, event_type,
           previous_event_hash, event_hash, recorded_at, event_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        body.version, body.event_id, body.registry_id, body.tenant_id, body.issuer_id,
        body.key_id, body.event_type, body.previous_event_hash, eventHash,
        body.recorded_at, canonical(persisted),
      );
      await this.readHistory();
      return Response.json({ ok: true, version: body.version, event_hash: eventHash }, { status: 201 });
    } catch {
      return Response.json({ ok: false, error: "mldsa65_registry_storage_or_history_unavailable" }, { status: 503 });
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/v1/events/append") {
      const body = await request.json<unknown>().catch(() => null);
      if (!validEventShape(body) || body.event_hash !== undefined) {
        return Response.json({ ok: false, error: "invalid_mldsa65_registry_event" }, { status: 400 });
      }
      if (body.event_type === "KEY_REGISTERED") {
        try { await assertMlDsa65PublicKeyRegistration(registrationFor(body)); }
        catch { return Response.json({ ok: false, error: "invalid_mldsa65_public_key" }, { status: 400 }); }
      }
      return this.enqueueAppend(body);
    }

    if (request.method === "POST" && url.pathname === "/v1/keys/resolve") {
      const body = await request.json<unknown>().catch(() => null);
      if (!isRecord(body) || Object.keys(body).length !== 3 ||
          Object.keys(body).some((key) => !["tenant_id", "issuer_id", "key_id"].includes(key)) ||
          typeof body.tenant_id !== "string" || !ID.test(body.tenant_id) ||
          typeof body.issuer_id !== "string" || !ID.test(body.issuer_id) ||
          typeof body.key_id !== "string" || !ID.test(body.key_id)) {
        return Response.json({ ok: false, error: "invalid_mldsa65_key_lookup" }, { status: 400 });
      }
      try {
        const history = await this.readHistory();
        const key = project(history, body.tenant_id, body.issuer_id, body.key_id);
        if (!key) return Response.json({ ok: false, error: "mldsa65_key_unknown" }, { status: 404 });
        const last = history[history.length - 1];
        return Response.json({
          ok: true, key, registry_version: history.length, registry_head_hash: last?.event_hash ?? null,
        });
      } catch {
        return Response.json({ ok: false, error: "mldsa65_registry_history_unavailable" }, { status: 503 });
      }
    }
    return Response.json({ ok: false, error: "not_found" }, { status: 404 });
  }
}
