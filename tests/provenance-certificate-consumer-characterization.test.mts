import test from "node:test";
import assert from "node:assert/strict";
import { handleProvenance } from "../src/routes/provenance.ts";
import { decisionCertificateVerificationStatus } from "../src/provenance/certificate.ts";
import type { Env, Identity } from "../src/types.ts";

const identity: Identity = {
  actor: "consumer-characterization-actor",
  method: "apikey",
  tenant: "tenant-consumer-a",
  roles: ["operator"],
  clearance: "internal",
};

const legacyCertificate = {
  certificate_version: "1.0",
  decision_id: "dec_legacy_unsigned",
  tenant: "tenant-consumer-a",
  actor: "legacy-actor",
  question: "Synthetic historical decision",
  outcome: "Synthetic outcome",
  issued_at: 1,
  // Deliberately no signature, algorithm, key ID, or verification status.
};

function dbReturning(payload: unknown, expectedTenant = "tenant-consumer-a") {
  let sql = "";
  let values: unknown[] = [];
  const DB = {
    prepare(statement: string) {
      sql = statement;
      return {
        bind(...bound: unknown[]) {
          values = bound;
          return {
            first: async () =>
              bound[1] === expectedTenant ? { payload: JSON.stringify(payload) } : null,
          };
        },
      };
    },
  };
  return {
    DB,
    inspect: () => ({ sql, values }),
  };
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

test("characterizes package retrieval: stored legacy certificate is returned without a verification verdict", async () => {
  const pkg = {
    package_id: "pkg_legacy_unsigned",
    tenant: "tenant-consumer-a",
    package_hash: "synthetic-package-hash",
    certificate: legacyCertificate,
  };
  const mock = dbReturning(pkg);
  const response = await handleProvenance(
    "/v1/provenance/package",
    new Request("https://aston.test/v1/provenance/package?id=pkg_legacy_unsigned"),
    { DB: mock.DB } as unknown as Env,
    identity,
    json
  );

  assert.ok(response);
  assert.equal(response.status, 200);
  const body = await response.json() as { ok: boolean; package: typeof pkg };
  assert.equal(body.ok, true);
  assert.deepEqual(body.package.certificate, { ...legacyCertificate, verification_status: "LEGACY_UNVERIFIED" });
  assert.match(mock.inspect().sql, /WHERE id = \? AND tenant = \?/);
  assert.deepEqual(mock.inspect().values, ["pkg_legacy_unsigned", "tenant-consumer-a"]);
});

test("characterizes certificate retrieval: unsigned historical record remains retrievable but has no verification verdict", async () => {
  const mock = dbReturning(legacyCertificate);
  const response = await handleProvenance(
    "/v1/provenance/certificate",
    new Request("https://aston.test/v1/provenance/certificate?id=dec_legacy_unsigned"),
    { DB: mock.DB } as unknown as Env,
    identity,
    json
  );

  assert.ok(response);
  assert.equal(response.status, 200);
  const body = await response.json() as { ok: boolean; certificate: typeof legacyCertificate };
  assert.equal(body.ok, true);
  assert.deepEqual(body.certificate, { ...legacyCertificate, verification_status: "LEGACY_UNVERIFIED" });
  assert.match(mock.inspect().sql, /WHERE id = \? AND tenant = \?/);
  assert.deepEqual(mock.inspect().values, ["dec_legacy_unsigned", "tenant-consumer-a"]);
});

test("characterizes tenant isolation: certificate from another tenant is not returned", async () => {
  const mock = dbReturning(legacyCertificate, "tenant-consumer-b");
  const response = await handleProvenance(
    "/v1/provenance/certificate",
    new Request("https://aston.test/v1/provenance/certificate?id=dec_legacy_unsigned"),
    { DB: mock.DB } as unknown as Env,
    identity,
    json
  );

  assert.ok(response);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { ok: false, error: "not found" });
  assert.deepEqual(mock.inspect().values, ["dec_legacy_unsigned", "tenant-consumer-a"]);
});


test("signed certificates remain indeterminate until an independent trust registry verifies them", () => {
  assert.equal(
    decisionCertificateVerificationStatus({
      decision_id: "dec_signed_but_unanchored",
      signature: "synthetic-signature",
      sig_alg: "Ed25519",
    }),
    "INDETERMINATE"
  );
});
