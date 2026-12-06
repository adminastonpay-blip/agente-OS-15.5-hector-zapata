import test from "node:test";
import assert from "node:assert/strict";
import {
  importEd25519PrivateKey,
  sha256Hex,
  signAttestation,
} from "../src/core/attestation.ts";
import { verifyTrustManifestSignature } from "../src/sdk/trust-manifest-verifier.ts";

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\\+/g, "-").replace(/\\//g, "_");
}

async function fixture() {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const privateBytes = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const publicBytes = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const privateKey = await importEd25519PrivateKey(privateBytes);
  const root = {
    key_id: "aston-test-trust-root-v1",
    public_key_raw_base64url: base64Url(publicBytes),
    public_key_sha256: await sha256Hex(publicBytes),
  };
  const envelope = await signAttestation(
    { schema: "aston.trust-manifest.test", source: { commit: "a".repeat(40) } },
    privateKey,
    root.key_id,
    "trust-manifest-test-1",
    "2026-12-06T00:00:00.000Z",
  );
  return { envelope, root };
}

test("Trust Manifest signature verifies against an independently pinned test root", async () => {
  const { envelope, root } = await fixture();
  const result = await verifyTrustManifestSignature(envelope, root);
  assert.equal(result.verification, "VALID");
  if (result.verification === "VALID") assert.equal(result.key_id, root.key_id);
});

test("rejects payload tampering", async () => {
  const { envelope, root } = await fixture();
  const tampered = { ...envelope, payload: { schema: "changed" } };
  const result = await verifyTrustManifestSignature(tampered, root);
  assert.equal(result.verification, "INVALID");
});

test("rejects a substituted key identifier", async () => {
  const { envelope, root } = await fixture();
  const result = await verifyTrustManifestSignature(
    { ...envelope, key_id: "attacker-key" },
    root,
  );
  assert.equal(result.verification, "INVALID");
});

test("rejects a public-key fingerprint mismatch", async () => {
  const { envelope, root } = await fixture();
  const result = await verifyTrustManifestSignature(
    envelope,
    { ...root, public_key_sha256: "0".repeat(64) },
  );
  assert.equal(result.verification, "INVALID");
});

test("rejects additional envelope fields instead of silently ignoring them", async () => {
  const { envelope, root } = await fixture();
  const result = await verifyTrustManifestSignature(
    { ...envelope, unrecognized_critical_claim: true },
    root,
  );
  assert.equal(result.verification, "INVALID");
});
