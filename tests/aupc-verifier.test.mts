import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  canonicalizeJson,
  sha256Hex,
  signAttestation,
} from "../src/core/attestation.ts";
import {
  verifyAupcReceipt,
  type AupcPublicKeyRecord,
  type AupcReceiptRecord,
  type AupcVerifierResolver,
} from "../src/core/aupc-verifier.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const receiptId = "receipt-001";
const tenantId = "tenant-a";
const signedAt = "2026-12-04T12:00:00.000Z";
const timestampAt = "2026-12-04T12:01:00.000Z";
const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/[+]/g, "-").replace(/[/]/g, "_");

async function fixture() {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const privateKey = pair.privateKey;
  const publicBytes = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const publicKey = {
    key_id: "aston-key-1",
    algorithm: "Ed25519" as const,
    public_key_raw_b64url: b64url(publicBytes),
    status: "active" as const,
    valid_from: "2026-12-01T00:00:00.000Z",
    valid_until: null,
    revoked_at: null,
    compromise_effective_at: null,
  } satisfies AupcPublicKeyRecord;
  const envelope = await signAttestation({
    receipt_type: "ASTON_AUPC",
    schema_version: "1.0.0",
    receipt_id: receiptId,
    issuer: "ASTON_OS",
    tenant_id: tenantId,
  }, privateKey, publicKey.key_id, "attestation-001", signedAt);
  const receipt: AupcReceiptRecord = { receipt_id: receiptId, tenant_id: tenantId, envelope };
  const timestamp = {
    verified: true as const,
    timestamp: timestampAt,
    envelope_digest: await sha256Hex(canonicalizeJson(envelope)),
    source: "independent-test-timestamp",
  };
  const resolver: AupcVerifierResolver = {
    getReceipt: async (id) => id === receiptId ? receipt : null,
    getPublicKey: async (id) => id === publicKey.key_id ? publicKey : null,
    getTrustedTimestamp: async () => timestamp,
  };
  return { envelope, receipt, publicKey, resolver, timestamp };
}

test("accepts a valid receipt only with independent timestamp evidence", async () => {
  const { resolver } = await fixture();
  const result = await verifyAupcReceipt(receiptId, resolver, tenantId);
  assert.equal(result.verification, "VALID");
  assert.equal(result.signature_valid, true);
});

test("returns INDETERMINATE when no trusted timestamp is available", async () => {
  const { resolver } = await fixture();
  const result = await verifyAupcReceipt(receiptId, {
    ...resolver,
    getTrustedTimestamp: async () => null,
  }, tenantId);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "timestamp_unavailable");
});

test("returns INDETERMINATE when timestamp proof does not cover the complete envelope", async () => {
  const { resolver, timestamp } = await fixture();
  const result = await verifyAupcReceipt(receiptId, {
    ...resolver,
    getTrustedTimestamp: async () => ({ ...timestamp, envelope_digest: "0".repeat(64) }),
  }, tenantId);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "timestamp_invalid");
});

test("rejects a modified payload or signature", async () => {
  const { resolver, receipt, envelope } = await fixture();
  const changed = {
    ...envelope,
    payload: { ...(envelope.payload as Record<string, unknown>), issuer: "ATTACKER" },
  };
  const result = await verifyAupcReceipt(receiptId, {
    ...resolver,
    getReceipt: async () => ({ ...receipt, envelope: changed }),
    // Keep timestamp evidence internally consistent so verification reaches
    // the Ed25519 check instead of correctly stopping at timestamp mismatch.
    getTrustedTimestamp: async () => ({
      verified: true,
      timestamp: timestampAt,
      envelope_digest: await sha256Hex(canonicalizeJson(changed)),
      source: "independent-test-timestamp",
    }),
  }, tenantId);
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "signature_invalid");
});

test("does not disclose a receipt across tenant boundaries", async () => {
  const { resolver } = await fixture();
  const result = await verifyAupcReceipt(receiptId, resolver, "tenant-b");
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "receipt_tenant_mismatch");
});

test("returns INDETERMINATE for an unknown signing key", async () => {
  const { resolver } = await fixture();
  const result = await verifyAupcReceipt(receiptId, {
    ...resolver,
    getPublicKey: async () => null,
  }, tenantId);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "key_unknown");
});

test("ordinary revocation preserves receipts timestamped before revoked_at", async () => {
  const { resolver, publicKey } = await fixture();
  const revoked = {
    ...publicKey,
    status: "revoked" as const,
    revoked_at: "2026-12-04T12:02:00.000Z",
    compromise_effective_at: null,
  };
  const result = await verifyAupcReceipt(receiptId, {
    ...resolver,
    getPublicKey: async () => revoked,
  }, tenantId);
  assert.equal(result.verification, "VALID");
});

test("ordinary revocation rejects receipts at or after revoked_at", async () => {
  const { resolver, publicKey } = await fixture();
  const revoked = {
    ...publicKey,
    status: "revoked" as const,
    revoked_at: timestampAt,
    compromise_effective_at: null,
  };
  const result = await verifyAupcReceipt(receiptId, {
    ...resolver,
    getPublicKey: async () => revoked,
  }, tenantId);
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "key_revoked_before_timestamp");
});

test("compromise boundary is independent from later ordinary revocation", async () => {
  const { resolver, publicKey } = await fixture();
  const revoked = {
    ...publicKey,
    status: "revoked" as const,
    revoked_at: "2026-12-04T12:05:00.000Z",
    compromise_effective_at: "2026-12-04T12:00:30.000Z",
  };
  const result = await verifyAupcReceipt(receiptId, {
    ...resolver,
    getPublicKey: async () => revoked,
  }, tenantId);
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "key_revoked_before_timestamp");
});

test("does not guess when a revoked key has no effective revocation time", async () => {
  const { resolver, publicKey } = await fixture();
  const revoked = { ...publicKey, status: "revoked" as const, revoked_at: null };
  const result = await verifyAupcReceipt(receiptId, {
    ...resolver,
    getPublicKey: async () => revoked,
  }, tenantId);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "key_revocation_time_ambiguous");
});

test("binds requested receipt ID to the signed payload", async () => {
  const { resolver, receipt, envelope } = await fixture();
  const result = await verifyAupcReceipt(receiptId, {
    ...resolver,
    getReceipt: async () => ({
      ...receipt,
      envelope: {
        ...envelope,
        payload: { ...(envelope.payload as Record<string, unknown>), receipt_id: "receipt-other" },
      },
    }),
  }, tenantId);
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "receipt_id_mismatch");
});

test("repeated verification is read-only and returns the same result", async () => {
  const { resolver } = await fixture();
  let reads = 0;
  const readOnlyResolver = {
    ...resolver,
    getReceipt: async (id: string) => { reads++; return resolver.getReceipt(id); },
  };
  const first = await verifyAupcReceipt(receiptId, readOnlyResolver, tenantId);
  const second = await verifyAupcReceipt(receiptId, readOnlyResolver, tenantId);
  assert.equal(first.verification, "VALID");
  assert.equal(second.verification, "VALID");
  assert.equal(reads, 2);
});

test("returns INDETERMINATE when receipt storage is unavailable", async () => {
  const { resolver } = await fixture();
  const result = await verifyAupcReceipt(receiptId, {
    ...resolver,
    getReceipt: async () => { throw new Error("storage unavailable"); },
  }, tenantId);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "verification_dependency_unavailable");
});
