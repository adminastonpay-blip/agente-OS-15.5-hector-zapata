import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { issueCertificate, getCertificate } from "../src/provenance/certificate.ts";
import type { Env, Identity } from "../src/types.ts";

if (!globalThis.crypto) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto });
}

const identity: Identity = {
  actor: "characterization-actor",
  method: "apikey",
  tenant: "tenant-characterization",
  roles: ["operator"],
  clearance: "internal",
};

test("fails closed: signer failure does not persist an unsigned certificate", async () => {
  const originalGenerateKey = crypto.subtle.generateKey.bind(crypto.subtle);
  const persisted: Array<{ sql: string; values: unknown[] }> = [];

  const DB = {
    prepare(sql: string) {
      return {
        run: async () => ({ success: true }),
        bind(...values: unknown[]) {
          persisted.push({ sql, values });
          return { run: async () => ({ success: true }) };
        },
        first: async () => null,
      };
    },
  };

  try {
    crypto.subtle.generateKey = (async () => {
      throw new Error("characterization: signer unavailable");
    }) as typeof crypto.subtle.generateKey;

    await assert.rejects(
      issueCertificate(
        { DB } as unknown as Env,
        identity,
        {
          question: "Can the current issuer persist without a signature?",
          outcome: "Characterization only",
          evidence: [{ source: "synthetic-test", value: 1 }],
          policy_version: "test-policy-v1",
          ontology_version: "test-ontology-v1",
          model: "test-model",
        }
      ),
      /unsigned issuance is denied/
    );

    assert.equal(persisted.length, 0);
  } finally {
    crypto.subtle.generateKey = originalGenerateKey;
  }
});

test("characterizes tenant-scoped certificate retrieval", async () => {
  const expected = {
    certificate_version: "1.0",
    decision_id: "dec_characterization",
    tenant: "tenant-a",
    actor: "actor-a",
  };
  let query = "";
  let bound: unknown[] = [];

  const DB = {
    prepare(sql: string) {
      query = sql;
      return {
        bind(...values: unknown[]) {
          bound = values;
          return {
            first: async () => ({ payload: JSON.stringify(expected) }),
          };
        },
      };
    },
  };

  const result = await getCertificate(
    { DB } as unknown as Env,
    "tenant-a",
    "dec_characterization"
  );

  assert.match(query, /WHERE id = \? AND tenant = \?/);
  assert.deepEqual(bound, ["dec_characterization", "tenant-a"]);
  assert.equal(result?.decision_id, "dec_characterization");
});
