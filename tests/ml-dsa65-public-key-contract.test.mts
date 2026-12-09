import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { assertMlDsa65PublicKeyRegistration } from "../src/crypto/ml-dsa65-public-key-contract.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const der = new Uint8Array([0x30, 0x03, 0x02, 0x01, 0x00]);
function base64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function registration() {
  return {
    schema_version: "1.0.0",
    profile_id: "aston.sig.ml-dsa-65.v1",
    algorithm: "ML-DSA-65",
    encoding: "DER-SPKI",
    tenant_id: "tenant-alpha",
    issuer_id: "issuer-alpha",
    key_id: "key-generation-001",
    public_key_spki_der_b64: base64(der),
    fingerprint_sha256: await sha256(der),
  };
}

test("Q0.4.4: accepts a canonical issuer- and tenant-scoped registration envelope", async () => {
  const value = await registration();
  const validated = await assertMlDsa65PublicKeyRegistration(value);
  assert.equal(validated.tenant_id, "tenant-alpha");
  assert.equal(validated.issuer_id, "issuer-alpha");
  assert.equal(validated.key_id, "key-generation-001");
});

test("Q0.4.4: rejects profile, algorithm, encoding, or identity mismatches", async () => {
  for (const change of [
    { profile_id: "aston.sig.ed25519.v1" },
    { algorithm: "Ed25519" },
    { encoding: "RAW" },
    { tenant_id: "../tenant" },
    { issuer_id: "" },
    { key_id: "key with spaces" },
  ]) {
    await assert.rejects(assertMlDsa65PublicKeyRegistration({ ...await registration(), ...change }));
  }
});

test("Q0.4.4: rejects unknown and private-material-shaped fields", async () => {
  const value = await registration();
  await assert.rejects(assertMlDsa65PublicKeyRegistration({ ...value, private_key_pkcs8: "forbidden" }));
  await assert.rejects(assertMlDsa65PublicKeyRegistration({ ...value, secret: "forbidden" }));
});

test("Q0.4.4: rejects malformed, non-canonical, or trailing DER data", async () => {
  const value = await registration();
  await assert.rejects(assertMlDsa65PublicKeyRegistration({ ...value, public_key_spki_der_b64: base64(new Uint8Array([0x31, 0x00])) }));
  await assert.rejects(assertMlDsa65PublicKeyRegistration({ ...value, public_key_spki_der_b64: base64(new Uint8Array([0x30, 0x81, 0x01, 0x00])) }));
  await assert.rejects(assertMlDsa65PublicKeyRegistration({ ...value, public_key_spki_der_b64: base64(new Uint8Array([0x30, 0x01, 0x00, 0x00])) }));
});

test("Q0.4.4: rejects a public-key fingerprint that does not match the DER bytes", async () => {
  const value = await registration();
  await assert.rejects(assertMlDsa65PublicKeyRegistration({ ...value, fingerprint_sha256: "f".repeat(64) }), /fingerprint_mismatch/);
});

test("Q0.4.4: rejects non-canonical base64 encodings", async () => {
  const value = await registration();
  await assert.rejects(assertMlDsa65PublicKeyRegistration({ ...value, public_key_spki_der_b64: value.public_key_spki_der_b64.replace(/=$/, "") }));
});
