import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { SovereignKeyRegistry } from "../src/do/sovereign-key-registry.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  const record = value as Record<string, unknown>;
  return "{" + Object.keys(record).sort().map(key => JSON.stringify(key) + ":" + canonical(record[key])).join(",") + "}";
}
async function sha(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
class MemorySql {
  rows: any[] = [];
  exec(query: string, ...args: any[]) {
    if (query.startsWith("SELECT version, registry_id")) {
      return { toArray: () => [...this.rows].sort((a,b) => a.version-b.version) };
    }
    if (query.startsWith("INSERT INTO aupc_registry_events")) {
      const [version,event_id,registry_id,issuer_id,key_id,event_type,previous_event_hash,event_hash,recorded_at,event_json] = args;
      this.rows.push({ version,event_id,registry_id,issuer_id,key_id,event_type,previous_event_hash,event_hash,recorded_at,event_json });
      return { toArray: () => [] };
    }
    return { toArray: () => [] };
  }
}
function createRegistry() {
  const sql = new MemorySql();
  const registry = new SovereignKeyRegistry({ storage: { sql } } as any);
  return { registry, sql };
}
async function event(
  event_type: "KEY_REGISTERED" | "KEY_ACTIVATED" | "KEY_REVOKED" | "KEY_COMPROMISE_DECLARED",
  version: number,
  previous_event_hash: string | null,
  issuer_id = "ASTON_OS",
) {
  const base: any = {
    schema_version: "1.0.0",
    event_id: "event-" + version,
    registry_id: "aston-registry-test",
    issuer_id,
    key_id: "aston-key-test",
    event_type,
    version,
    previous_event_hash,
    effective_at: "2026-12-06T10:00:00.000Z",
    recorded_at: "2026-12-06T10:01:00.000Z",
    actor: { actor_id: "operator-a", role: "registry-admin" },
    approval: { approver_id: "approver-b", reference: "approval-" + version, command_digest: "" },
    reason_code: "controlled-test",
  };
  if (event_type === "KEY_REGISTERED") {
    base.public_key = {
      algorithm: "Ed25519",
      public_key_raw_b64url: "A".repeat(43),
      fingerprint_sha256: await sha("Ed25519\n" + "A".repeat(43)),
    };
  }
  const { approval, ...command } = base;
  const { command_digest: _digest, ...approvedFields } = approval;
  base.approval.command_digest = await sha(canonical({ ...command, approval: approvedFields }));
  return base;
}
async function post(registry: SovereignKeyRegistry, path: string, body: unknown) {
  return registry.fetch(new Request("https://registry.test" + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
}

test("appends key lifecycle events and projects ordinary revocation separately", async () => {
  const { registry, sql } = createRegistry();
  const registered = await event("KEY_REGISTERED", 1, null);
  const first = await post(registry, "/v1/events/append", registered);
  assert.equal(first.status, 201);
  const firstBody = await first.json() as any;

  const activated = await event("KEY_ACTIVATED", 2, firstBody.event_hash);
  const second = await post(registry, "/v1/events/append", activated);
  assert.equal(second.status, 201);
  const secondBody = await second.json() as any;

  const revoked = await event("KEY_REVOKED", 3, secondBody.event_hash);
  const revokeResponse = await post(registry, "/v1/events/append", revoked);
  assert.equal(revokeResponse.status, 201);

  const lookup = await post(registry, "/v1/keys/resolve", { key_id: "aston-key-test" });
  assert.equal(lookup.status, 200);
  const result = await lookup.json() as any;
  assert.equal(result.key.status, "revoked");
  assert.equal(result.key.revoked_at, "2026-12-06T10:00:00.000Z");
  assert.equal(result.key.compromise_effective_at, null);
  assert.equal(sql.rows.length, 3);
});
test("rejects a lifecycle command whose exact approved digest does not match", async () => {
  const { registry } = createRegistry();
  const invalid = await event("KEY_REGISTERED", 1, null);
  invalid.approval.command_digest = "f".repeat(64);
  const response = await post(registry, "/v1/events/append", invalid);
  assert.equal(response.status, 403);
});

test("rejects private-key material and non-monotonic event versions", async () => {
  const { registry } = createRegistry();
  const invalid = await event("KEY_REGISTERED", 1, null);
  invalid.private_key_pkcs8 = "must-never-enter-registry";
  assert.equal((await post(registry, "/v1/events/append", invalid)).status, 400);
  const valid = await event("KEY_REGISTERED", 2, null);
  assert.equal((await post(registry, "/v1/events/append", valid)).status, 409);
});

test("fails closed when persisted append-only history is tampered with", async () => {
  const { registry, sql } = createRegistry();
  const registered = await event("KEY_REGISTERED", 1, null);
  assert.equal((await post(registry, "/v1/events/append", registered)).status, 201);
  const firstStored = JSON.parse(sql.rows[0].event_json);
  const activated = await event("KEY_ACTIVATED", 2, firstStored.event_hash);
  assert.equal((await post(registry, "/v1/events/append", activated)).status, 201);
  const persisted = JSON.parse(sql.rows[1].event_json);
  persisted.reason_code = "tampered";
  sql.rows[1].event_json = canonical(persisted);
  const lookup = await post(registry, "/v1/keys/resolve", { key_id: "aston-key-test" });
  assert.equal(lookup.status, 503);
});
test("scopes key identity by issuer and rejects ambiguous legacy lookups", async () => {
  const { registry } = createRegistry();
  const firstRegistered = await event("KEY_REGISTERED", 1, null, "ASTON_OS");
  const firstResponse = await post(registry, "/v1/events/append", firstRegistered);
  assert.equal(firstResponse.status, 201);
  const firstHash = (await firstResponse.json() as any).event_hash;

  const secondRegistered = await event("KEY_REGISTERED", 2, firstHash, "ASTON_PARTNER");
  const secondResponse = await post(registry, "/v1/events/append", secondRegistered);
  assert.equal(secondResponse.status, 201);
  const secondHash = (await secondResponse.json() as any).event_hash;

  const firstActivated = await event("KEY_ACTIVATED", 3, secondHash, "ASTON_OS");
  const thirdResponse = await post(registry, "/v1/events/append", firstActivated);
  assert.equal(thirdResponse.status, 201);
  const thirdHash = (await thirdResponse.json() as any).event_hash;

  const secondActivated = await event("KEY_ACTIVATED", 4, thirdHash, "ASTON_PARTNER");
  assert.equal((await post(registry, "/v1/events/append", secondActivated)).status, 201);

  const firstLookup = await post(registry, "/v2/keys/resolve", { issuer_id: "ASTON_OS", key_id: "aston-key-test" });
  const secondLookup = await post(registry, "/v2/keys/resolve", { issuer_id: "ASTON_PARTNER", key_id: "aston-key-test" });
  assert.equal(firstLookup.status, 200);
  assert.equal(secondLookup.status, 200);
  assert.equal((await firstLookup.json() as any).key.issuer_id, "ASTON_OS");
  assert.equal((await secondLookup.json() as any).key.issuer_id, "ASTON_PARTNER");

  const ambiguousLegacyLookup = await post(registry, "/v1/keys/resolve", { key_id: "aston-key-test" });
  assert.equal(ambiguousLegacyLookup.status, 409);
  assert.equal((await ambiguousLegacyLookup.json() as any).error, "key_lookup_ambiguous_issuer");
});
