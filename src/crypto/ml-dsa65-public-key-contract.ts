/**
 * Q0.4.4 ML-DSA-65 public-key registration contract.
 *
 * This is a validation boundary only: it stores no keys and performs no signing.
 * It validates the ML-DSA-65 SubjectPublicKeyInfo DER structure and public-key size;
 * signature verification remains the responsibility of the independent verifier.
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

function readTlv(bytes: Uint8Array, offset: number): { tag: number; contentStart: number; contentEnd: number; next: number } {
  if (offset + 2 > bytes.length) throw new TypeError("aston_ml_dsa65_public_key_der_truncated");
  const tag = bytes[offset];
  const firstLength = bytes[offset + 1];
  let length = 0;
  let contentStart = offset + 2;
  if (firstLength < 0x80) {
    length = firstLength;
  } else {
    const octets = firstLength & 0x7f;
    if (octets === 0 || octets > 4 || contentStart + octets > bytes.length || bytes[contentStart] === 0) {
      throw new TypeError("aston_ml_dsa65_public_key_der_length_invalid");
    }
    for (let index = 0; index < octets; index++) length = length * 256 + bytes[contentStart + index];
    if (length < 0x80) throw new TypeError("aston_ml_dsa65_public_key_der_length_noncanonical");
    contentStart += octets;
  }
  const contentEnd = contentStart + length;
  if (contentEnd > bytes.length) throw new TypeError("aston_ml_dsa65_public_key_der_truncated");
  return { tag, contentStart, contentEnd, next: contentEnd };
}

function assertMlDsa65Spki(bytes: Uint8Array): void {
  const outer = readTlv(bytes, 0);
  if (outer.tag !== 0x30 || outer.next !== bytes.length) throw new TypeError("aston_ml_dsa65_public_key_spki_invalid");
  const algorithm = readTlv(bytes, outer.contentStart);
  if (algorithm.tag !== 0x30) throw new TypeError("aston_ml_dsa65_public_key_algorithm_identifier_invalid");
  const oid = readTlv(bytes, algorithm.contentStart);
  const expectedOid = [0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x03, 0x12];
  if (oid.tag !== 0x06 || oid.contentEnd !== algorithm.contentEnd || oid.contentEnd - oid.contentStart !== 9 ||
      expectedOid.some((byte, index) => bytes[algorithm.contentStart + index] !== byte)) {
    throw new TypeError("aston_ml_dsa65_public_key_algorithm_oid_mismatch");
  }
  const bitString = readTlv(bytes, algorithm.next);
  if (bitString.tag !== 0x03 || bitString.next !== outer.contentEnd ||
      bitString.contentEnd - bitString.contentStart !== 1953 || bytes[bitString.contentStart] !== 0x00) {
    throw new TypeError("aston_ml_dsa65_public_key_bit_string_invalid");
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
  assertMlDsa65Spki(der);
  if (await sha256Hex(der) !== item.fingerprint_sha256) {
    throw new TypeError("aston_ml_dsa65_public_key_fingerprint_mismatch");
  }
  return value as MlDsa65PublicKeyRegistration;
}
