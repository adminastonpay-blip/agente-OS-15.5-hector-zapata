import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { canonicalJson, sha256Hex } from "../src/provenance/hash.ts";
import {
  verifyDecisionCertificate,
  type DecisionCertificateTrustKey,
  type DecisionCertificateTrustResolver,
} from "../src/provenance/decision-certificate-verifier.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const b64url = (bytes: Uint8Array) => b64(bytes).replace(/=/g, "").replace(/[+]/g, "-").replace(/[/]/g, "_");

async function fixture() {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const key: DecisionCertificateTrustKey = {
    issuer_id: "aston-decision-issuer-1",
    key_id: "aston-decision-key-1",
    algorithm: "Ed25519",
    public_key_raw_b64url: b64url(publicRaw),
    status: "active",
    valid_from: "2026-12-01T00:00:00.000Z",
    valid_until: null,
    revoked_at: null,
    compromise_effective_at: null,
  };
  const unsigned = {
    certificate_version: "1.0",
    crypto_profile: "DC-1",
    decision_id: "dec_test_001",
    question: "Synthetic test",
    outcome: "allow",
    evidence_hashes: ["a".repeat(64)],
    policy_version: "policy-v1",
    ontology_version: "onto-v1",
    model: "test-model",
    input_hash: "b".repeat(64),
    context_hash: "c".repeat(64),
    tenant: "tenant-a",
    actor: "operator-a",
    issued_at: Date.parse("2026-12-04T12:00:00.000Z"),
    replay_key: "d".repeat(64),
    issuer_id: key.issuer_id,
    key_id: key.key_id,
    sig_alg: "Ed25519",
  };
  const signature = await crypto.subtle.sign(
    { name: "Ed25519" }, pair.privateKey, new Uint8Array([
      ...new TextEncoder().encode("ASTON:DecisionCertificate:DC-1\\0"),
      ...new TextEncoder().encode(canonicalJson(unsigned)),
    ]),
  );
  const certificate = { ...unsigned, signature: b64(new Uint8Array(signature)) };
  const timestamp = {
    verified: true as const,
    timestamp: "2026-12-04T12:01:00.000Z",
    certificate_digest: await sha256Hex(canonicalJson(certificate)),
    source: "independent-test-timestamp",
  };
  const resolver: DecisionCertificateTrustResolver = {
    getPublicKey: async (issuerId, id) => issuerId === key.issuer_id && id === key.key_id ? key : null,
    getTrustedTimestamp: async () => timestamp,
  };
  return { certificate, key, resolver, timestamp };
}

test("returns VALID only for an Ed25519 signature anchored to trusted key and timestamp", async () => {
  const { certificate, resolver } = await fixture();
  const result = await verifyDecisionCertificate(certificate, resolver, "tenant-a");
  assert.equal(result.verification, "VALID");
  assert.equal(result.signature_valid, true);
});

test("rejects a certificate whose signed fields were modified", async () => {
  const { certificate, resolver } = await fixture();
  const changed = { ...certificate, outcome: "deny" };
  const result = await verifyDecisionCertificate(changed, {
    ...resolver,
    getTrustedTimestamp: async () => ({
      verified: true,
      timestamp: "2026-12-04T12:01:00.000Z",
      certificate_digest: await sha256Hex(canonicalJson(changed)),
      source: "independent-test-timestamp",
    }),
  }, "tenant-a");
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "signature_invalid");
});

test("classifies historical unsigned certificates as INDETERMINATE", async () => {
  const { certificate, resolver } = await fixture();
  const { signature: _signature, sig_alg: _algorithm, ...legacy } = certificate;
  const result = await verifyDecisionCertificate(legacy, resolver, "tenant-a");
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "legacy_certificate");
});

test("keeps historical certificates without key identity INDETERMINATE", async () => {
  const { certificate, resolver } = await fixture();
  const { key_id: _keyId, ...legacy } = certificate;
  const result = await verifyDecisionCertificate(legacy, resolver, "tenant-a");
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "key_id_missing");
});

test("keeps current ephemeral ECDSA and ML-DSA profiles INDETERMINATE", async () => {
  const { certificate, resolver } = await fixture();
  const ecdsa = { ...certificate, sig_alg: "ECDSA-P-256" };
  const result = await verifyDecisionCertificate(ecdsa, resolver, "tenant-a");
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "unsupported_signature_algorithm");
});

test("does not verify a certificate across tenant boundaries", async () => {
  const { certificate, resolver } = await fixture();
  const result = await verifyDecisionCertificate(certificate, resolver, "tenant-b");
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "tenant_mismatch");
});

test("requires independently verified timestamp evidence", async () => {
  const { certificate, resolver } = await fixture();
  const result = await verifyDecisionCertificate(certificate, {
    ...resolver,
    getTrustedTimestamp: async () => null,
  }, "tenant-a");
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "timestamp_unavailable");
});

test("rejects a key revoked before the trusted timestamp", async () => {
  const { certificate, resolver, key } = await fixture();
  const revoked = { ...key, status: "revoked" as const, revoked_at: "2026-12-04T12:00:30.000Z" };
  const result = await verifyDecisionCertificate(certificate, {
    ...resolver,
    getPublicKey: async () => revoked,
  }, "tenant-a");
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "key_revoked_before_timestamp");
});

test("returns INDETERMINATE when the key registry is unavailable", async () => {
  const { certificate, resolver } = await fixture();
  const result = await verifyDecisionCertificate(certificate, {
    ...resolver,
    getPublicKey: async () => { throw new Error("offline"); },
  }, "tenant-a");
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "key_registry_unavailable");
});


test("requires issuer identity before resolving a signing key", async () => {
  const { certificate, resolver } = await fixture();
  const { issuer_id: _issuerId, ...unscoped } = certificate;
  const result = await verifyDecisionCertificate(unscoped, resolver, "tenant-a");
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "issuer_id_missing");
});

test("does not resolve a key ID under a different issuer", async () => {
  const { certificate, resolver } = await fixture();
  let requestedIssuer = "";
  const result = await verifyDecisionCertificate(certificate, {
    ...resolver,
    getPublicKey: async (issuerId, keyId) => {
      requestedIssuer = issuerId;
      return resolver.getPublicKey(issuerId, keyId);
    },
  }, "tenant-a");
  assert.equal(requestedIssuer, "aston-decision-issuer-1");
  assert.equal(result.verification, "VALID");
});

test("rejects a trust record returned for another issuer", async () => {
  const { certificate, resolver, key } = await fixture();
  const foreignKey = { ...key, issuer_id: "another-issuer" };
  const result = await verifyDecisionCertificate(certificate, {
    ...resolver,
    getPublicKey: async () => foreignKey,
  }, "tenant-a");
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "key_record_invalid");
});
