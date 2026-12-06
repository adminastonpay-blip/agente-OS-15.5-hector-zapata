import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { canonicalizeJson, sha256Hex, signAttestation } from "../src/core/attestation.ts";
import { digestAupcTrustBundlePayload, type AupcTrustBundlePayload } from "../src/core/aupc-trust-bundle.ts";
import type { AupcPublicKeyRecord, AupcTrustedTimestamp } from "../src/core/aupc-verifier.ts";
import {
  createOfflineEvidencePackage,
  offlineManifestSigningMessage,
  verifyOfflineEvidencePackage,
  type OfflineAntiRollbackState,
} from "../src/sdk/offline-evidence-package.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

async function fixture() {
  const signingPair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const signingRaw = new Uint8Array(await crypto.subtle.exportKey("raw", signingPair.publicKey));
  const key: AupcPublicKeyRecord = {
    key_id: "offline-package-key",
    algorithm: "Ed25519",
    public_key_raw_b64url: b64url(signingRaw),
    status: "active",
    valid_from: "2026-12-01T00:00:00.000Z",
    valid_until: null,
    revoked_at: null,
    compromise_effective_at: null,
  };
  const receipt = await signAttestation({
    receipt_type: "ASTON_AUPC",
    schema_version: "1.0.0",
    receipt_id: "offline-package-receipt-1",
    issuer: "ASTON_OS",
    tenant_id: "tenant-offline-test",
    operation: { operation_id: "offline-op-1" },
    execution: { state: "simulated", outcome: "simulated" },
  }, signingPair.privateKey, key.key_id, "offline-package-attestation-1", "2026-12-05T10:00:00.000Z");

  const timestampProof = { format: "regulator-test-proof", token: "opaque-local-proof" };
  const trustedTimestamp: AupcTrustedTimestamp = {
    verified: true,
    timestamp: "2026-12-05T10:01:00.000Z",
    envelope_digest: await sha256Hex(canonicalizeJson(receipt)),
    source: "local-regulator-test-verifier",
  };

  const root = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const rootPublicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", root.publicKey));
  const distribution = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const distributionPublicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", distribution.publicKey));
  const payload: AupcTrustBundlePayload = {
    schema: "aston.aupc.trust-bundle",
    schema_version: "1.0.0",
    registry_id: "offline-test-registry",
    issuer_id: "ASTON_OS",
    registry_version: 7,
    issued_at: "2026-12-06T10:00:00.000Z",
    not_before: "2026-12-06T10:00:00.000Z",
    expires_at: "2026-12-13T10:00:00.000Z",
    previous_bundle_digest: null,
    event_log_head: "d".repeat(64),
    event_count: 7,
    keys: [key],
  };
  const payloadDigest = await digestAupcTrustBundlePayload(payload);
  const statement = new TextEncoder().encode("ASTON_AUPC_TRUST_BUNDLE_V1\n" + payloadDigest);
  const rootSignature = b64url(new Uint8Array(await crypto.subtle.sign("Ed25519", root.privateKey, statement)));
  const trustBundle = {
    payload,
    payload_digest: payloadDigest,
    root_signature: {
      key_id: "offline-distribution-1",
      algorithm: "Ed25519" as const,
      signature_encoding: "base64url" as const,
      signature: rootSignature,
    },
  };

  const verifyRootSignature = async (input: { keyId: string; message: Uint8Array; signature: string }) => {
    if (input.keyId !== "offline-root-1") return false;
    const padded = input.signature.replace(/-/g, "+").replace(/_/g, "/");
    const raw = Uint8Array.from(atob(padded + "=".repeat((4 - padded.length % 4) % 4)), (c) => c.charCodeAt(0));
    const publicKey = await crypto.subtle.importKey("raw", rootPublicRaw, { name: "Ed25519" }, false, ["verify"]);
    return crypto.subtle.verify("Ed25519", publicKey, raw, input.message);
  };

  const unsignedPackage = await createOfflineEvidencePackage({
    trustBundle,
    receipt,
    timestampProof,
    createdAt: "2026-12-06T11:00:00.000Z",
  });
  const manifestSignature = b64url(new Uint8Array(await crypto.subtle.sign(
    "Ed25519",
    distribution.privateKey,
    offlineManifestSigningMessage(unsignedPackage.manifest),
  )));
  const packageData = {
    ...unsignedPackage,
    manifest_signature: {
      key_id: "offline-root-1",
      algorithm: "Ed25519" as const,
      signature_encoding: "base64url" as const,
      signature: manifestSignature,
    },
  };
  const options = {
    expectedRegistryId: "offline-test-registry",
    expectedIssuerId: "ASTON_OS",
    expectedTenantId: "tenant-offline-test",
    now: "2026-12-07T00:00:00.000Z",
    verifyRootSignature,
    verifyManifestSignature: async (input: { keyId: string; message: Uint8Array; signature: string }) => {
      if (input.keyId !== "offline-distribution-1") return false;
      const padded = input.signature.replace(/-/g, "+").replace(/_/g, "/");
      const raw = Uint8Array.from(atob(padded + "=="), (c) => c.charCodeAt(0));
      const publicKey = await crypto.subtle.importKey("raw", distributionPublicRaw, { name: "Ed25519" }, false, ["verify"]);
      return crypto.subtle.verify("Ed25519", publicKey, raw, input.message);
    },
    verifyTimestampProof: async ({ receipt: candidate, proof }: { receipt: unknown; proof: unknown }) =>
      candidate && canonicalizeJson(candidate) === canonicalizeJson(receipt) &&
      canonicalizeJson(proof) === canonicalizeJson(timestampProof) ? trustedTimestamp : null,
  };
  return { packageData, options, trustBundle };
}

test("exports and verifies complete package with local root and timestamp providers", async () => {
  const { packageData, options } = await fixture();
  const result = await verifyOfflineEvidencePackage(packageData, options);
  assert.equal(result.verification, "VALID");
  if (result.verification !== "VALID") return;
  assert.equal(result.detail.receipt.signature_valid, true);
  assert.equal(result.nextState.registry_version, 7);
  assert.equal(result.nextState.root_key_id, "offline-root-1");
});

test("rejects tampered receipt, bundle, or timestamp proof via manifest digests", async () => {
  const { packageData, options } = await fixture();
  const receiptChanged = {
    ...packageData,
    evidence_package: {
      ...packageData.evidence_package,
      receipt: { ...packageData.evidence_package.receipt, signature: "attacker" },
    },
  };
  const receiptResult = await verifyOfflineEvidencePackage(receiptChanged, options);
  assert.equal(receiptResult.verification, "INVALID");
  assert.equal(receiptResult.reason, "offline_manifest_digest_mismatch");

  const bundleChanged = {
    ...packageData,
    trust_bundle: { ...packageData.trust_bundle, payload_digest: "0".repeat(64) },
  };
  const bundleResult = await verifyOfflineEvidencePackage(bundleChanged, options);
  assert.equal(bundleResult.verification, "INVALID");
  assert.equal(bundleResult.reason, "offline_manifest_digest_mismatch");

  const proofChanged = {
    ...packageData,
    evidence_package: {
      ...packageData.evidence_package,
      timestamp_proof: { forged: true },
    },
  };
  const proofResult = await verifyOfflineEvidencePackage(proofChanged, options);
  assert.equal(proofResult.verification, "INVALID");
});


test("rejects a forged detached manifest signature", async () => {
  const { packageData, options } = await fixture();
  const forged = {
    ...packageData,
    manifest_signature: {
      ...(packageData.manifest_signature ?? {}),
      signature: "A".repeat(86),
    },
  };
  const result = await verifyOfflineEvidencePackage(forged, options);
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "offline_manifest_signature_invalid");
});


test("accepts the exact already-accepted bundle idempotently", async () => {
  const { packageData, options } = await fixture();
  const first = await verifyOfflineEvidencePackage(packageData, options);
  assert.equal(first.verification, "VALID");
  if (first.verification !== "VALID") return;
  const second = await verifyOfflineEvidencePackage(packageData, {
    ...options,
    antiRollbackState: first.nextState,
  });
  assert.equal(second.verification, "VALID");
  if (second.verification !== "VALID") return;
  assert.equal(second.idempotent, true);
  assert.deepEqual(second.nextState, first.nextState);
});

test("rejects registry rollback and same-version equivocation", async () => {
  const { packageData, options } = await fixture();
  const olderState: OfflineAntiRollbackState = {
    registry_id: "offline-test-registry",
    issuer_id: "ASTON_OS",
    registry_version: 8,
    bundle_digest: "c".repeat(64),
    previous_bundle_digest: "b".repeat(64),
    root_key_id: "offline-root-1",
  };
  const rollback = await verifyOfflineEvidencePackage(packageData, {
    ...options,
    antiRollbackState: olderState,
  });
  assert.equal(rollback.verification, "INDETERMINATE");
  assert.equal(rollback.reason, "bundle_rollback_detected");

  const equivocation = await verifyOfflineEvidencePackage(packageData, {
    ...options,
    antiRollbackState: {
      ...olderState,
      registry_version: 7,
      bundle_digest: "e".repeat(64),
    },
  });
  assert.equal(equivocation.verification, "INDETERMINATE");
  assert.equal(equivocation.reason, "same_version_equivocation");
});

test("rejects a substituted or unpinned root", async () => {
  const { packageData, options } = await fixture();
  const result = await verifyOfflineEvidencePackage(packageData, {
    ...options,
    verifyRootSignature: async () => false,
  });
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "bundle_root_signature_invalid");
});

test("returns INDETERMINATE when local timestamp proof verifier cannot validate", async () => {
  const { packageData, options } = await fixture();
  const result = await verifyOfflineEvidencePackage(packageData, {
    ...options,
    verifyTimestampProof: async () => null,
  });
  assert.equal(result.verification, "INDETERMINATE");
});

test("verifies without fetch or any network callback", async () => {
  const { packageData, options } = await fixture();
  const originalFetch = globalThis.fetch;
  let networkCalls = 0;
  globalThis.fetch = async () => {
    networkCalls++;
    throw new Error("network must remain unavailable");
  };
  try {
    const result = await verifyOfflineEvidencePackage(packageData, options);
    assert.equal(result.verification, "VALID");
    assert.equal(networkCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects malformed package schema before invoking trust providers", async () => {
  const { options } = await fixture();
  const result = await verifyOfflineEvidencePackage({ schema: "other" }, options);
  assert.equal(result.verification, "INVALID");
  assert.equal(result.stage, "package");
});
