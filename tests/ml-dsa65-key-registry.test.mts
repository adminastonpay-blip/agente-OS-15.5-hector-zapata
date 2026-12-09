import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { MlDsa65KeyRegistry } from "../src/do/ml-dsa65-key-registry.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  const record = value as Record<string, unknown>;
  return "{" + Object.keys(record).sort().map((key) => JSON.stringify(key) + ":" + canonical(record[key])).join(",") + "}";
}
async function sha(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function lengthBytes(length: number): number[] {
  if (length < 0x80) return [length];
  const bytes: number[] = [];
  while (length > 0) { bytes.unshift(length & 0xff); length >>>= 8; }
  return [0x80 | bytes.length, ...bytes];
}
function tlv(tag: number, content: number[]): number[] { return [tag, ...lengthBytes(content.length), ...content]; }
const ML_DSA_65_OID = [0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x03, 0x12];
function spki(oid = ML_DSA_65_OID): string {
  const algorithm = tlv(0x30, tlv(0x06, oid));
  const bitString = tlv(0x03, [0x00, ...new Array(1952).fill(0x5a)]);
  const der = new Uint8Array(tlv(0x30, [...algorithm, ...bitString]));
  let binary = "";
  for (const byte of der) binary += String.fromCharCode(byte);
  return btoa(binary);
}
class MemorySql {
  rows: any[] = [];
  exec(query: string, ...args: any[]) {
    if (query.startsWith("SELECT version, event_id")) {
      return { toArray: () => [...this.rows].sort((a, b) => a.version - b.version) };
    }
    if (query.startsWith("INSERT INTO aston_ml_dsa65_registry_events")) {
      const [version,event_id,registry_id,tenant_id,issuer_id,key_id,event_type,previous_event_hash,event_hash,recorded_at,event_json] = args;
      this.rows.push({ version,event_id,registry_id,tenant_id,issuer_id,key_id,event_type,previous_event_hash,event_hash,recorded_at,event_json });
    }
    return { toArray: () => [] };
  }
}
function createRegistry(sql = new MemorySql()) {
  const registry = new MlDsa65KeyRegistry({ storage: { sql } } as any);
  return { registry, sql };
}
async function makeEvent(
  event_type: "KEY_REGISTERED" | "KEY_ACTIVATED" | "KEY_RETIRED" | "KEY_REVOKED" | "KEY_COMPROMISE_DECLARED",
  version: number,
  previous_event_hash: string | null,
  tenant_id = "tenant-alpha",
  issuer_id = "issuer-alpha",
  key_id = "mldsa65-key-001",
) {
  const event: any = {
    schema_version: "1.0.0",
    event_id: "event-" + version,
    registry_id: "aston-mldsa65-registry-test",
    tenant_id, issuer_id, key_id, event_type, version, previous_event_hash,
    effective_at: `2026-12-09T10:0${version}:00.000Z`,
    recorded_at: `2026-12-09T10:0${version}:30.000Z`,
    actor: { actor_id: "operator-a", role: "registry-admin" },
    approval: { approver_id: "approver-b", reference: "approval-" + version, command_digest: "0".repeat(64) },
    reason_code: "controlled-test",
  };
  if (event_type === "KEY_REGISTERED") {
    const public_key_spki_der_b64 = spki();
    const binary = atob(public_key_spki_der_b64);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    event.public_key = {
      profile_id: "aston.sig.ml-dsa-65.v1",
      algorithm: "ML-DSA-65",
      encoding: "DER-SPKI",
      public_key_spki_der_b64,
      fingerprint_sha256: await shaBytes(bytes),
    };
  }
  const { approval, ...command } = event;
  const { command_digest: _digest, ...approvedFields } = approval;
  event.approval.command_digest = await sha(canonical({ ...command, approval: approvedFields }));
  return event;
}
async function shaBytes(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function post(registry: MlDsa65KeyRegistry, path: string, body: unknown) {
  return registry.fetch(new Request("https://registry.test" + path, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
}

test("Q0.4.4: appends ML-DSA-65 registration and activation, then resolves tenant-scoped key", async () => {
  const { registry } = createRegistry();
  const registered = await makeEvent("KEY_REGISTERED", 1, null);
  const first = await post(registry, "/v1/events/append", registered);
  assert.equal(first.status, 201);
  const firstBody = await first.json() as any;
  const activated = await makeEvent("KEY_ACTIVATED", 2, firstBody.event_hash);
  assert.equal((await post(registry, "/v1/events/append", activated)).status, 201);
  const resolved = await post(registry, "/v1/keys/resolve", {
    tenant_id: "tenant-alpha", issuer_id: "issuer-alpha", key_id: "mldsa65-key-001",
  });
  assert.equal(resolved.status, 200);
  const body = await resolved.json() as any;
  assert.equal(body.key.algorithm, "ML-DSA-65");
  assert.equal(body.key.status, "active");
  assert.equal(body.key.tenant_id, "tenant-alpha");
  assert.equal(body.registry_version, 2);
});

test("Q0.4.4: tenant and issuer are both mandatory trust-resolution boundaries", async () => {
  const { registry } = createRegistry();
  const registered = await makeEvent("KEY_REGISTERED", 1, null);
  const first = await post(registry, "/v1/events/append", registered);
  const hash = (await first.json() as any).event_hash;
  assert.equal((await post(registry, "/v1/events/append", await makeEvent("KEY_ACTIVATED", 2, hash))).status, 201);
  assert.equal((await post(registry, "/v1/keys/resolve", {
    tenant_id: "tenant-other", issuer_id: "issuer-alpha", key_id: "mldsa65-key-001",
  })).status, 404);
  assert.equal((await post(registry, "/v1/keys/resolve", {
    tenant_id: "tenant-alpha", issuer_id: "issuer-other", key_id: "mldsa65-key-001",
  })).status, 404);
});

test("Q0.4.4: rejects non-ML-DSA OIDs and private material before persistence", async () => {
  const { registry, sql } = createRegistry();
  const invalid = await makeEvent("KEY_REGISTERED", 1, null);
  const publicKey = invalid.public_key;
  const wrongDer = spki([0x2b, 0x06, 0x01, 0x04, 0x01, 0x82, 0x37, 0x15, 0x0a]);
  const binary = atob(wrongDer);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  publicKey.public_key_spki_der_b64 = wrongDer;
  publicKey.fingerprint_sha256 = await shaBytes(bytes);
  const { approval, ...command } = invalid;
  const { command_digest: _digest, ...approvedFields } = approval;
  invalid.approval.command_digest = await sha(canonical({ ...command, approval: approvedFields }));
  assert.equal((await post(registry, "/v1/events/append", invalid)).status, 400);
  assert.equal(sql.rows.length, 0);

  const privateField = await makeEvent("KEY_REGISTERED", 1, null);
  privateField.private_key_pkcs8 = "must-never-persist";
  assert.equal((await post(registry, "/v1/events/append", privateField)).status, 400);
  assert.equal(sql.rows.length, 0);
});

test("Q0.4.4: issuer IDs cannot be rebound across tenants", async () => {
  const { registry } = createRegistry();
  const first = await post(registry, "/v1/events/append", await makeEvent("KEY_REGISTERED", 1, null, "tenant-alpha", "issuer-shared"));
  assert.equal(first.status, 201);
  const hash = (await first.json() as any).event_hash;
  const collision = await makeEvent("KEY_REGISTERED", 2, hash, "tenant-beta", "issuer-shared", "key-beta");
  assert.equal((await post(registry, "/v1/events/append", collision)).status, 409);
});

test("Q0.4.4: enforces lifecycle order and prevents key ID reuse within an issuer", async () => {
  const { registry } = createRegistry();
  const registered = await makeEvent("KEY_REGISTERED", 1, null);
  const first = await post(registry, "/v1/events/append", registered);
  const hash = (await first.json() as any).event_hash;
  assert.equal((await post(registry, "/v1/events/append", await makeEvent("KEY_ACTIVATED", 2, hash))).status, 201);
  const secondHash = (await (await post(registry, "/v1/keys/resolve", {
    tenant_id: "tenant-alpha", issuer_id: "issuer-alpha", key_id: "mldsa65-key-001",
  })).json() as any).registry_head_hash;
  assert.equal((await post(registry, "/v1/events/append", await makeEvent("KEY_REGISTERED", 3, secondHash))).status, 409);
});

test("Q0.4.4: append-only history survives a new Durable Object instance", async () => {
  const { registry, sql } = createRegistry();
  const registered = await makeEvent("KEY_REGISTERED", 1, null);
  const first = await post(registry, "/v1/events/append", registered);
  const hash = (await first.json() as any).event_hash;
  await post(registry, "/v1/events/append", await makeEvent("KEY_ACTIVATED", 2, hash));
  const restarted = createRegistry(sql).registry;
  const resolved = await post(restarted, "/v1/keys/resolve", {
    tenant_id: "tenant-alpha", issuer_id: "issuer-alpha", key_id: "mldsa65-key-001",
  });
  assert.equal(resolved.status, 200);
  assert.equal((await resolved.json() as any).registry_version, 2);
});

test("Q0.4.4: concurrent duplicate appends serialize to one accepted lifecycle event", async () => {
  const { registry, sql } = createRegistry();
  const event = await makeEvent("KEY_REGISTERED", 1, null);
  const results = await Promise.all([
    post(registry, "/v1/events/append", event),
    post(registry, "/v1/events/append", event),
  ]);
  assert.deepEqual(results.map((response) => response.status).sort(), [201, 409]);
  assert.equal(sql.rows.length, 1);
});

test("Q0.4.4: compromise declaration is surfaced as a compromised trust state", async () => {
  const { registry } = createRegistry();
  const registered = await makeEvent("KEY_REGISTERED", 1, null);
  const first = await post(registry, "/v1/events/append", registered);
  const hash = (await first.json() as any).event_hash;
  const activated = await post(registry, "/v1/events/append", await makeEvent("KEY_ACTIVATED", 2, hash));
  const activatedHash = (await activated.json() as any).event_hash;
  assert.equal(activated.status, 201);
  assert.equal((await post(registry, "/v1/events/append", await makeEvent("KEY_COMPROMISE_DECLARED", 3, activatedHash))).status, 201);
  const resolved = await post(registry, "/v1/keys/resolve", {
    tenant_id: "tenant-alpha", issuer_id: "issuer-alpha", key_id: "mldsa65-key-001",
  });
  assert.equal((await resolved.json() as any).key.status, "compromised");
});

test("Q0.4.4: rejects pre-activation compromise and preserves compromise precedence after retirement", async () => {
  const { registry } = createRegistry();
  const registered = await post(registry, "/v1/events/append", await makeEvent("KEY_REGISTERED", 1, null));
  const registrationHash = (await registered.json() as any).event_hash;

  const premature = await post(registry, "/v1/events/append", await makeEvent("KEY_COMPROMISE_DECLARED", 2, registrationHash));
  assert.equal(premature.status, 409);

  const activated = await post(registry, "/v1/events/append", await makeEvent("KEY_ACTIVATED", 2, registrationHash));
  assert.equal(activated.status, 201);
  const activationHash = (await activated.json() as any).event_hash;
  const retired = await post(registry, "/v1/events/append", await makeEvent("KEY_RETIRED", 3, activationHash));
  assert.equal(retired.status, 201);
  const retirementHash = (await retired.json() as any).event_hash;
  assert.equal((await post(registry, "/v1/events/append", await makeEvent("KEY_COMPROMISE_DECLARED", 4, retirementHash))).status, 201);

  const resolved = await post(registry, "/v1/keys/resolve", {
    tenant_id: "tenant-alpha", issuer_id: "issuer-alpha", key_id: "mldsa65-key-001",
  });
  const body = await resolved.json() as any;
  assert.equal(resolved.status, 200);
  assert.equal(body.key.status, "compromised");
  assert.equal(body.key.valid_until, "2026-12-09T10:03:00.000Z");
  assert.equal(body.key.compromise_effective_at, "2026-12-09T10:04:00.000Z");
});
