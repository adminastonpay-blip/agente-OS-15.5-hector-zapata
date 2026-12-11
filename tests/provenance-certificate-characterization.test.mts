import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { issueCertificate, getCertificate, persistCertificate, type DecisionCertificate } from "../src/provenance/certificate.ts";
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



const persistenceFixture: DecisionCertificate = {
  certificate_version: "1.0",
  decision_id: "dec_persistence_test",
  question: "Synthetic persistence test",
  outcome: "No production data",
  evidence_hashes: [],
  policy_version: "test-policy-v1",
  ontology_version: "test-ontology-v1",
  model: "test-model",
  input_hash: "input-hash",
  context_hash: "context-hash",
  tenant: "tenant-characterization",
  actor: "characterization-actor",
  issued_at: 1,
  signature: "synthetic-signature",
  sig_alg: "ML-DSA-65",
  replay_key: "replay-key",
};

test("fails closed: missing authoritative D1 prevents certificate persistence", async () => {
  await assert.rejects(
    persistCertificate({} as Env, persistenceFixture),
    /authoritative D1 store unavailable/
  );
});

test("fails closed: D1 schema or insert exceptions prevent certificate persistence", async () => {
  for (const failureStage of ["schema", "insert"] as const) {
    const DB = {
      prepare(sql: string) {
        if (failureStage === "schema" && sql.includes("CREATE TABLE")) {
          return { run: async () => { throw new Error("synthetic D1 schema failure"); } };
        }
        return {
          bind() {
            return {
              run: async () => {
                if (failureStage === "insert") throw new Error("synthetic D1 insert failure");
                return { success: true };
              },
            };
          },
          run: async () => ({ success: true }),
        };
      },
    };

    await assert.rejects(
      persistCertificate({ DB } as unknown as Env, persistenceFixture),
      /persistence failed; issuance denied/
    );
  }
});

test("fails closed: unsuccessful D1 insert result prevents certificate persistence", async () => {
  const DB = {
    prepare(sql: string) {
      if (sql.includes("CREATE TABLE")) return { run: async () => ({ success: true }) };
      return { bind: () => ({ run: async () => ({ success: false }) }) };
    },
  };

  await assert.rejects(
    persistCertificate({ DB } as unknown as Env, persistenceFixture),
    /persistence failed; issuance denied/
  );
});

test("D1 remains authoritative while JOURNAL is a best-effort secondary copy", async () => {
  const calls: string[] = [];
  const DB = {
    prepare(sql: string) {
      calls.push(sql);
      return {
        run: async () => ({ success: true }),
        bind: () => ({ run: async () => ({ success: true }) }),
      };
    },
  };
  const JOURNAL = {
    put: async () => { throw new Error("synthetic optional archive failure"); },
  };

  await assert.doesNotReject(
    persistCertificate({ DB, JOURNAL } as unknown as Env, persistenceFixture)
  );
  assert.equal(calls.length, 2);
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
