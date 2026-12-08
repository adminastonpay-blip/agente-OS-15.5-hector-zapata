import test from "node:test";
import assert from "node:assert/strict";
import {
  createDecisionCertificateTrustResolver,
} from "../src/provenance/decision-certificate-trust-adapter.ts";
import { canonicalJson, sha256Hex } from "../src/provenance/hash.ts";

const certificate = {
  decision_id: "dec_adapter_001",
  tenant: "tenant-a",
  actor: "operator-a",
  issued_at: Date.parse("2026-12-08T10:00:00.000Z"),
};

const key = {
  issuer_id: "issuer-a",
  key_id: "key-a",
  algorithm: "Ed25519" as const,
  public_key_raw_b64url: "A".repeat(43),
  status: "active" as const,
  valid_from: "2026-12-01T00:00:00.000Z",
  valid_until: null,
  revoked_at: null,
  compromise_effective_at: null,
};

test("forwards issuer and key identifiers together to the trust registry", async () => {
  let requested: string[] = [];
  const resolver = createDecisionCertificateTrustResolver({
    keyResolver: {
      getPublicKey: async (issuerId, keyId) => {
        requested = [issuerId, keyId];
        return key;
      },
    },
    timestampVerifier: {
      verifyCertificateDigest: async () => null,
    },
  });

  assert.equal(await resolver.getPublicKey("issuer-a", "key-a"), key);
  assert.deepEqual(requested, ["issuer-a", "key-a"]);
});

test("adapts independently verified timestamp evidence for the exact certificate digest", async () => {
  let requestedDigest = "";
  let requestedIssuedAt = 0;
  const digest = await sha256Hex(canonicalJson(certificate));
  const resolver = createDecisionCertificateTrustResolver({
    keyResolver: { getPublicKey: async () => key },
    timestampVerifier: {
      verifyCertificateDigest: async (value, issuedAt) => {
        requestedDigest = value;
        requestedIssuedAt = issuedAt;
        return {
          verified: true,
          certificate_digest: digest,
          timestamp: "2026-12-08T10:01:00.000Z",
          source: "independent-test-authority",
        };
      },
    },
  });

  const result = await resolver.getTrustedTimestamp(certificate);
  assert.equal(requestedDigest, digest);
  assert.equal(requestedIssuedAt, certificate.issued_at);
  assert.deepEqual(result, {
    verified: true,
    certificate_digest: digest,
    timestamp: "2026-12-08T10:01:00.000Z",
    source: "independent-test-authority",
  });
});

test("fails closed when timestamp evidence refers to another digest", async () => {
  const resolver = createDecisionCertificateTrustResolver({
    keyResolver: { getPublicKey: async () => key },
    timestampVerifier: {
      verifyCertificateDigest: async () => ({
        verified: true,
        certificate_digest: "f".repeat(64),
        timestamp: "2026-12-08T10:01:00.000Z",
        source: "independent-test-authority",
      }),
    },
  });

  assert.equal(await resolver.getTrustedTimestamp(certificate), null);
});

test("fails closed for malformed timestamp evidence", async () => {
  const resolver = createDecisionCertificateTrustResolver({
    keyResolver: { getPublicKey: async () => key },
    timestampVerifier: {
      verifyCertificateDigest: async () => ({
        verified: true,
        certificate_digest: await sha256Hex(canonicalJson(certificate)),
        timestamp: "not-a-timestamp",
        source: "independent-test-authority",
      }),
    },
  });

  assert.equal(await resolver.getTrustedTimestamp(certificate), null);
});

test("fails closed when certificate issuance time is missing", async () => {
  let called = false;
  const resolver = createDecisionCertificateTrustResolver({
    keyResolver: { getPublicKey: async () => key },
    timestampVerifier: {
      verifyCertificateDigest: async () => {
        called = true;
        return null;
      },
    },
  });

  assert.equal(await resolver.getTrustedTimestamp({ decision_id: "legacy" }), null);
  assert.equal(called, false);
});

test("fails closed when timestamp verification throws", async () => {
  const resolver = createDecisionCertificateTrustResolver({
    keyResolver: { getPublicKey: async () => key },
    timestampVerifier: {
      verifyCertificateDigest: async () => { throw new Error("timestamp service unavailable"); },
    },
  });

  await assert.rejects(() => resolver.getTrustedTimestamp(certificate));
});
