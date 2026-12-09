/**
 * Q0.4.4 ML-DSA-65 public-key registration contract.
 *
 * This is a validation boundary only: it stores no keys, performs no signing,
 * and does not claim to validate the ML-DSA algorithm identifier inside SPKI.
 * Full algorithm/profile verification belongs to the independent verifier.
 */
export const ASTON_ML_DSA_65_PUBLIC_KEY_PROFILE = "aston.sig.ml-dsa-65.v1" as const;
export const ASTON_ML_DSA_65_PUBLIC_KEY_ALGORITHM = "ML-DSA-65" as const;

export interface MlDsa65PublicKeyRegistration {
  schema_version: "1.0.0";
  profile_id: typeof ASTON_ML_DSA_65_PUBLIC_KEY_PROFILE;
  algorithm: typeof ASTON_ML_DSA_65_PUBLIC_KEY_ALGORITHM;
  encoding: "DER-SPKI";
  tenant_id: string;
  issuer_id: string;
  key_id: string;
  public_key_spki_der_b64: string;
  fingerprint_sha256: string;
}

const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const ALLOWED_KEYS = [
  "schema_version", "profile_id", "algorithm", "encoding", "tenant_id",
  "issuer_id", "key_id", "public_key_spki_der_b64", "fingerprint_sha256",
] as const;

function decodeCanonicalBase64(value: string): Uint8Array {
  if (!BASE64.test(value) || value.length === 0) {
    throw new TypeError("aston_ml_dsa65_public_key_base64_invalid");
  }
  let binary: string;
  try { binary = atob(value); } catch {
    throw new TypeError("aston_ml_dsa65_public_key_base64_invalid");
  }
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  let canonical = "";
  for (const byte of bytes) canonical += String.fromCharCode(byte);
  if (btoa(canonical) !== value) {
    throw new TypeError("aston_ml_dsa65_public_key_base64_noncanonical");
  }
  return bytes;
}

function assertSingleDerSequence(bytes: Uint8Array): void {
  if (bytes.length < 2 || bytes[0] !== 0x30) {
    throw new TypeError("aston_ml_dsa65_public_key_der_invalid");
  }
  const firstLength = bytes[1];
  let contentLength: number;
  let contentOffset: number;
  if (firstLength < 0x80) {
    contentLength = firstLength;
    contentOffset = 2;
  } else {
    const octets = firstLength & 0x7f;
    if (octets === 0 || octets > 4 || bytes.length < 2 + octets || bytes[2] === 0) {
      throw new TypeError("aston_ml_dsa65_public_key_der_length_invalid");
    }
    contentLength = 0;
    for (let index = 0; index < octets; index++) {
      contentLength = contentLength * 256 + bytes[2 + index];
    }
    if (contentLength < 0x80) {
      throw new TypeError("aston_ml_dsa65_public_key_der_length_noncanonical");
    }
    contentOffset = 2 + octets;
  }
  if (contentLength <= 0 || contentOffset + contentLength !== bytes.length) {
    throw new TypeError("aston_ml_dsa65_public_key_der_length_mismatch");
  }
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Validates the registration envelope, canonical DER container, and fingerprint. */
export async function assertMlDsa65PublicKeyRegistration(
  value: unknown,
): Promise<MlDsa65PublicKeyRegistration> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("aston_ml_dsa65_public_key_registration_invalid");
  }
  const item = value as Record<string, unknown>;
  if (Object.keys(item).length !== ALLOWED_KEYS.length ||
      Object.keys(item).some((key) => !ALLOWED_KEYS.includes(key as typeof ALLOWED_KEYS[number])) ||
      item.schema_version !== "1.0.0" ||
      item.profile_id !== ASTON_ML_DSA_65_PUBLIC_KEY_PROFILE ||
      item.algorithm !== ASTON_ML_DSA_65_PUBLIC_KEY_ALGORITHM ||
      item.encoding !== "DER-SPKI" ||
      typeof item.tenant_id !== "string" || !IDENTIFIER.test(item.tenant_id) ||
      typeof item.issuer_id !== "string" || !IDENTIFIER.test(item.issuer_id) ||
      typeof item.key_id !== "string" || !IDENTIFIER.test(item.key_id) ||
      typeof item.public_key_spki_der_b64 !== "string" ||
      typeof item.fingerprint_sha256 !== "string" || !SHA256.test(item.fingerprint_sha256)) {
    throw new TypeError("aston_ml_dsa65_public_key_registration_invalid");
  }
  const der = decodeCanonicalBase64(item.public_key_spki_der_b64);
  assertSingleDerSequence(der);
  if (await sha256Hex(der) !== item.fingerprint_sha256) {
    throw new TypeError("aston_ml_dsa65_public_key_fingerprint_mismatch");
  }
  return value as MlDsa65PublicKeyRegistration;
}
