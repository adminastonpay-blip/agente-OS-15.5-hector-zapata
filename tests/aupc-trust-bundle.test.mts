import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  digestAupcTrustBundlePayload,
  verifyAupcTrustBundle,
  type AupcTrustBundlePayload,
} from "../src/core/aupc-trust-bundle.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/[+]/g, "-").replace(/[/]/g, "_");

async function fixture() {
  const root = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const publicBytes = new Uint8Array(await crypto.subtle.exportKey("raw", root.publicKey));
  const payload: AupcTrustBundlePayload = {
    schema: "aston.aupc.trust-bundle",
    schema_version: "1.0.0",
    registry_id: "aston-registry-prod",
    issuer_id: "ASTON_OS",
    registry_version: 1,
    issued_at: "2026-12-06T10:00:00.000Z",
    not_before: "2026-12-06T10:00:00.000Z",
    expires_at: "2026-12-13T10:00:00.000Z",
    previous_bundle_digest: null,
    event_log_head: "a".repeat(64),
    event_count: 1,
    keys: [{
      key_id: "aston-key-1",
      algorithm: "Ed25519",
      public_key_raw_b64url: b64url(new Uint8Array(32).fill(7)),
      status: "active",
      valid_from: "2026-12-06T09:00:00.000Z",
      valid_until: null,
      revoked_at: null,
      compromise_effective_at: null,
    }],
  };
  const payloadDigest = await digestAupcTrustBundlePayload(payload);
  const message = new TextEncoder().encode("ASTON_AUPC_TRUST_BUNDLE_V1\n" + payloadDigest);
  const signature = b64url(new Uint8Array(await crypto.subtle.sign("Ed25519", root.privateKey, message)));
  const bundle = {
    payload,
    payload_digest: payloadDigest,
    root_signature: {
      key_id: "regulator-root-2026",
      algorithm: "Ed25519",
      signature_encoding: "base64url",
      signature,
    },
  };
  const verifyRootSignature = async (input: { keyId: string; message: Uint8Array; signature: string }) => {
    if (input.keyId !== "regulator-root-2026") return false;
    const raw = Uint8Array.from(atob(input.signature.replace(/-/g, "+").replace(/_/g, "/") + "=="), c => c.charCodeAt(0));
    const publicKey = await crypto.subtle.importKey("raw", publicBytes, { name: "Ed25519" }, false, ["verify"]);
    return crypto.subtle.verify("Ed25519", publicKey, raw, input.message);
  };
  return { bundle, verifyRootSignature };
}

test("accepts a bundle signed by the independently pinned registry root", async () => {
  const { bundle, verifyRootSignature } = await fixture();
  const result = await verifyAupcTrustBundle(bundle, {
    expectedRegistryId: "aston-registry-prod",
    expectedIssuerId: "ASTON_OS",
    minimumRegistryVersion: 1,
    now: "2026-12-07T00:00:00.000Z",
    verifyRootSignature,
  });
  assert.equal(result.verification, "VALID");
});

test("rejects a modified trust-bundle payload", async () => {
  const { bundle, verifyRootSignature } = await fixture();
  const result = await verifyAupcTrustBundle({
    ...bundle,
    payload: { ...bundle.payload, issuer_id: "ATTACKER" },
  }, {
    expectedRegistryId: "aston-registry-prod",
    expectedIssuerId: "ASTON_OS",
    minimumRegistryVersion: 1,
    now: "2026-12-07T00:00:00.000Z",
    verifyRootSignature,
  });
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "bundle_rollback_detected");
});

test("detects trust-bundle rollback or broken predecessor linkage", async () => {
  const { bundle, verifyRootSignature } = await fixture();
  const result = await verifyAupcTrustBundle(bundle, {
    expectedRegistryId: "aston-registry-prod",
    expectedIssuerId: "ASTON_OS",
    minimumRegistryVersion: 2,
    expectedPreviousBundleDigest: "b".repeat(64),
    now: "2026-12-07T00:00:00.000Z",
    verifyRootSignature,
  });
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "bundle_contract_invalid");
});
