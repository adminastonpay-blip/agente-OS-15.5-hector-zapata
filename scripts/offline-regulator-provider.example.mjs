// Regulator-owned local trust adapter template.
// Pin this public key fingerprint through an authenticated out-of-band ceremony.
// Never place a root private key, ASTON credential, or network client in this file.
const PINNED_ROOT_KEY_ID = "replace-with-regulator-root-key-id";
const PINNED_ROOT_PUBLIC_KEY_B64URL = "REPLACE_WITH_43_CHAR_RAW_ED25519_PUBLIC_KEY";

function decodeBase64Url(value) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) throw new Error("pinned_root_key_encoding_invalid");
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=");
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function decodeSignature(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{86}$/.test(value)) {
    throw new Error("signature_encoding_invalid");
  }
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "==");
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export default {
  expectedRegistryId: "replace-with-regulator-registry-id",
  expectedIssuerId: "ASTON_OS",

  // Optionally provide an ISO timestamp from a regulator-controlled trusted
  // local clock. If omitted, the verifier uses the machine's local clock.
  // now: "2026-12-06T12:00:00.000Z",

  async verifyRootSignature({ keyId, message, signature }) {
    if (keyId !== PINNED_ROOT_KEY_ID) return false;
    const publicKey = await crypto.subtle.importKey(
      "raw",
      decodeBase64Url(PINNED_ROOT_PUBLIC_KEY_B64URL),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    return crypto.subtle.verify("Ed25519", publicKey, decodeSignature(signature), message);
  },

  async verifyTimestampProof({ receipt, proof }) {
    // FAIL-CLOSED TEMPLATE: implement the regulator's actual local timestamp
    // or transparency proof verifier here. It must cryptographically validate
    // the proof and bind it to SHA-256(canonical complete receipt envelope).
    // Never trust proof fields such as verified:true without verification.
    void receipt;
    void proof;
    return null;
  },
};
