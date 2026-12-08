import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { issueCertificate, getCertificate } from "../src/provenance/certificate.ts";
import type { Env, Identity } from "../src/types";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const identity: Identity = {
  actor: "operator-a",
  method: "apikey",
  tenant: "tenant-a",
  roles: ["operator"],
  clearance: "internal",
};

function memoryDb() {
  const rows = new Map<string, { tenant: string; payload: string }>();
  const db = {
    prepare(sql: string) {
      if (sql.startsWith("INSERT OR REPLACE")) {
        return {
          bind(id: string, tenant: string, _replayKey: string, payload: string) {
            return { run: async () => { rows.set(id, { tenant, payload }); return {}; } };
          },
        };
      }
      if (sql.startsWith("SELECT payload")) {
        return {
          bind(id: string, tenant: string) {
            return {
              first: async <T>() => {
                const row = rows.get(id);
                return (row?.tenant === tenant ? { payload: row.payload } : null) as T | null;
              },
            };
          },
        };
      }
      return { run: async () => ({}) };
    },
  };
  return { db, rows };
}

test("certificate retrieval is tenant-scoped", async () => {
  const { db } = memoryDb();
  const env = { DB: db } as unknown as Env;
  const cert = await issueCertificate(env, identity, {
    question: "Canary question",
    outcome: "allow",
    context: { fixture: "tenant-boundary" },
  });

  assert.ok(await getCertificate(env, "tenant-a", cert.decision_id));
  assert.equal(await getCertificate(env, "tenant-b", cert.decision_id), null);
});

test("signature payload does not include tenant or actor fields", async () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(crypto.subtle, "sign");
  const original = crypto.subtle.sign.bind(crypto.subtle);
  let signedPayload = "";
  const wrapped = async (algorithm: AlgorithmIdentifier, key: CryptoKey, data: BufferSource) => {
    signedPayload = new TextDecoder().decode(data);
    return original(algorithm, key, data);
  };
  Object.defineProperty(crypto.subtle, "sign", { configurable: true, value: wrapped });

  try {
    await issueCertificate({} as Env, identity, {
      question: "Payload binding characterization",
      outcome: "allow",
    });
  } finally {
    if (originalDescriptor) Object.defineProperty(crypto.subtle, "sign", originalDescriptor);
    else delete (crypto.subtle as unknown as { sign?: unknown }).sign;
  }

  assert.ok(signedPayload.length > 0, "expected the signing path to be exercised");
  const payload = JSON.parse(signedPayload) as Record<string, unknown>;
  assert.equal("tenant" in payload, false);
  assert.equal("actor" in payload, false);
  assert.equal("decision_id" in payload, true);
  assert.equal("input_hash" in payload, true);
  assert.equal("context_hash" in payload, true);
});

test("signing failure is characterized as an unsigned certificate and is still persisted", async () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(crypto.subtle, "sign");
  Object.defineProperty(crypto.subtle, "sign", {
    configurable: true,
    value: async () => { throw new Error("test signer unavailable"); },
  });

  const { db, rows } = memoryDb();
  const env = { DB: db } as unknown as Env;
  let cert: Awaited<ReturnType<typeof issueCertificate>>;
  try {
    cert = await issueCertificate(env, identity, {
      question: "Signer failure characterization",
      outcome: "allow",
    });
  } finally {
    if (originalDescriptor) Object.defineProperty(crypto.subtle, "sign", originalDescriptor);
    else delete (crypto.subtle as unknown as { sign?: unknown }).sign;
  }

  assert.equal(cert.signature, undefined);
  assert.equal(cert.sig_alg, undefined);
  const stored = rows.get(cert.decision_id);
  assert.ok(stored, "certificate should have been persisted");
  const storedCert = JSON.parse(stored.payload) as typeof cert;
  assert.equal(storedCert.signature, undefined);
  assert.equal(storedCert.sig_alg, undefined);
});
