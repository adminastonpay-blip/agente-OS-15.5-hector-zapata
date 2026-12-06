// Regulator-owned local trust adapter template.
// Pin both public keys/fingerprints through authenticated out-of-band ceremonies.
// Never place private keys, ASTON credentials, or network clients in this file.
const ROOT_KEY_ID = "replace-with-regulator-root-key-id";
const ROOT_PUBLIC_KEY_B64URL = "REPLACE_WITH_43_CHAR_RAW_ED25519_PUBLIC_KEY";
const DISTRIBUTION_KEY_ID = "replace-with-distribution-publisher-key-id";
const DISTRIBUTION_PUBLIC_KEY_B64URL = "REPLACE_WITH_43_CHAR_RAW_ED25519_PUBLIC_KEY";

function decodePublicKey(value) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) throw new Error("pinned_public_key_encoding_invalid");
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

async function verifyEd25519(expectedKeyId, pinnedKey, input) {
  if (input.keyId !== expectedKeyId) return false;
  const publicKey = await crypto.subtle.importKey(
    "raw",
    decodePublicKey(pinnedKey),
    { name: "Ed25519" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify("Ed25519", publicKey, decodeSignature(input.signature), input.message);
}

export default {
  expectedRegistryId: "replace-with-regulator-registry-id",
  expectedIssuerId: "ASTON_OS",

  // Optionally set from a regulator-controlled trusted local clock.
  // If omitted, the verifier uses the workstation's local clock.
  // now: "2026-12-06T12:00:00.000Z",

  async verifyRootSignature(input) {
    return verifyEd25519(ROOT_KEY_ID, ROOT_PUBLIC_KEY_B64URL, input);
  },

  async verifyManifestSignature(input) {
    return verifyEd25519(DISTRIBUTION_KEY_ID, DISTRIBUTION_PUBLIC_KEY_B64URL, input);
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
