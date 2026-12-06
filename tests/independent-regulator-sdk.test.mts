import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  canonicalizeJson,
  sha256Hex,
  signAttestation,
} from "../src/core/attestation.ts";
import type { AupcPublicKeyRecord, AupcTrustedTimestamp } from "../src/core/aupc-verifier.ts";
import {
  verifyAupcEvidencePackage,
  type AupcEvidencePackage,
  type IndependentTrustProvider,
} from "../src/sdk/independent-regulator.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const signedAt = "2026-12-05T10:00:00.000Z";
const timestampAt = "2026-12-05T10:01:00.000Z";
const receiptId = "receipt-sdk-001";
const tenantId = "tenant-regulator-test";
const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

async function fixture() {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const publicKey: AupcPublicKeyRecord = {
    key_id: "aston-test-key",
    algorithm: "Ed25519",
    public_key_raw_b64url: b64url(raw),
    status: "active",
    valid_from: "2026-12-01T00:00:00.000Z",
    valid_until: null,
    revoked_at: null,
    compromise_effective_at: null,
  };
  const receipt = await signAttestation({
    receipt_type: "ASTON_AUPC",
    schema_version: "1.0.0",
    receipt_id: receiptId,
    issuer: "ASTON_OS",
    tenant_id: tenantId,
    operation: { operation_id: "operation-sdk-001" },
    execution: { state: "simulated", outcome: "simulated" },
  }, pair.privateKey, publicKey.key_id, "attestation-sdk-001", signedAt);
  const evidencePackage: AupcEvidencePackage = {
    schema_version: "1.0.0",
    receipt,
    timestamp_proof: { proof_type: "synthetic-test-only", opaque: "not a production timestamp" },
    trust_bundle_ref: "regulator-test-root:v1",
  };
  const timestamp: AupcTrustedTimestamp = {
    verified: true,
    timestamp: timestampAt,
    envelope_digest: await sha256Hex(canonicalizeJson(receipt)),
    source: "synthetic-test-timestamp-verifier",
  };
  const trust: IndependentTrustProvider = {
    resolvePublicKey: async (keyId) => keyId === publicKey.key_id ? publicKey : null,
    verifyTimestampProof: async ({ receipt: candidate, proof }) =>
      proof === evidencePackage.timestamp_proof && candidate === receipt ? timestamp : null,
  };
  return { receipt, evidencePackage, publicKey, trust, timestamp };
}

test("independent SDK verifies a signed receipt using caller-owned trust adapters", async () => {
  const { evidencePackage, trust } = await fixture();
  const result = await verifyAupcEvidencePackage(evidencePackage, trust);
  assert.equal(result.verification, "VALID");
  assert.equal(result.signature_valid, true);
  assert.equal(result.receipt_id, receiptId);
});

test("independent SDK rejects a payload altered after signing", async () => {
  const { evidencePackage, trust } = await fixture();
  const changed = {
    ...evidencePackage,
    receipt: {
      ...evidencePackage.receipt,
      payload: { ...(evidencePackage.receipt.payload as Record<string, unknown>), issuer: "ATTACKER" },
    },
  };
  const permissiveTimestampForTest: IndependentTrustProvider = {
    ...trust,
    verifyTimestampProof: async ({ receipt }) => ({
      verified: true,
      timestamp: timestampAt,
      envelope_digest: await sha256Hex(canonicalizeJson(receipt)),
      source: "synthetic-test-timestamp-verifier",
    }),
  };
  const result = await verifyAupcEvidencePackage(changed, permissiveTimestampForTest);
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "signature_invalid");
});

test("unknown trust key produces INDETERMINATE rather than trusting package data", async () => {
  const { evidencePackage, trust } = await fixture();
  const result = await verifyAupcEvidencePackage(evidencePackage, {
    ...trust,
    resolvePublicKey: async () => null,
  });
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "key_unknown");
});

test("missing independently verified timestamp produces INDETERMINATE", async () => {
  const { evidencePackage, trust } = await fixture();
  const result = await verifyAupcEvidencePackage(evidencePackage, {
    ...trust,
    verifyTimestampProof: async () => null,
  });
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "timestamp_unavailable");
});

test("optional regulator tenant constraint rejects a receipt from another tenant", async () => {
  const { evidencePackage, trust } = await fixture();
  const result = await verifyAupcEvidencePackage(evidencePackage, trust, {
    expectedTenantId: "different-tenant",
  });
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "receipt_tenant_mismatch");
});

test("malformed package is rejected before trust resolution", async () => {
  let resolverCalled = false;
  const result = await verifyAupcEvidencePackage({ schema_version: "9.0.0" }, {
    resolvePublicKey: async () => { resolverCalled = true; return null; },
    verifyTimestampProof: async () => { resolverCalled = true; return null; },
  });
  assert.equal(result.verification, "INVALID");
  assert.equal(resolverCalled, false);
});
