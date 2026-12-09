/**
 * Provider boundary for durable ASTON ML-DSA-65 signing.
 *
 * This is a contract only: it contains no AWS SDK, credentials, network calls,
 * key provisioning, Worker binding, or runtime composition. Existing Ed25519
 * and ephemeral demonstration paths are intentionally untouched.
 */
export const ASTON_ML_DSA_65_PROFILE = "aston.sig.ml-dsa-65.v1" as const;
export const ASTON_ML_DSA_65_ALGORITHM = "ML-DSA-65" as const;
export const AWS_KMS_ML_DSA_65_KEY_SPEC = "ML_DSA_65" as const;
export const AWS_KMS_ML_DSA_65_SIGNING_ALGORITHM = "ML_DSA_SHAKE_256" as const;
export const AWS_KMS_RAW_MESSAGE_MAX_BYTES = 4096;
export const ML_DSA_65_SIGNATURE_BYTES = 3309;

export interface AwsKmsMlDsa65SignerDescriptor {
  profile_id: typeof ASTON_ML_DSA_65_PROFILE;
  algorithm: typeof ASTON_ML_DSA_65_ALGORITHM;
  key_spec: typeof AWS_KMS_ML_DSA_65_KEY_SPEC;
  signing_algorithm: typeof AWS_KMS_ML_DSA_65_SIGNING_ALGORITHM;
  message_type: "RAW";
  issuer_id: string;
  key_id: string;
  provider_key_ref: string;
  public_key_spki_der_b64: string;
  public_key_fingerprint_sha256: string;
}

/** A narrow signing capability; private key bytes are never part of this API. */
export interface DurableMlDsa65Signer {
  readonly descriptor: AwsKmsMlDsa65SignerDescriptor;
  signRaw(canonicalPayload: Uint8Array): Promise<Uint8Array>;
}

const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const DESCRIPTOR_KEYS = [
  "profile_id",
  "algorithm",
  "key_spec",
  "signing_algorithm",
  "message_type",
  "issuer_id",
  "key_id",
  "provider_key_ref",
  "public_key_spki_der_b64",
  "public_key_fingerprint_sha256",
] as const;

/** Rejects provider metadata that does not match the frozen ASTON profile. */
export function assertAwsKmsMlDsa65Descriptor(
  value: unknown,
): asserts value is AwsKmsMlDsa65SignerDescriptor {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("aston_ml_dsa65_signer_descriptor_invalid");
  }
  const item = value as Record<string, unknown>;
  if (
    Object.keys(item).length !== DESCRIPTOR_KEYS.length ||
    Object.keys(item).some((key) => !DESCRIPTOR_KEYS.includes(key as typeof DESCRIPTOR_KEYS[number])) ||
    item.profile_id !== ASTON_ML_DSA_65_PROFILE ||
    item.algorithm !== ASTON_ML_DSA_65_ALGORITHM ||
    item.key_spec !== AWS_KMS_ML_DSA_65_KEY_SPEC ||
    item.signing_algorithm !== AWS_KMS_ML_DSA_65_SIGNING_ALGORITHM ||
    item.message_type !== "RAW" ||
    typeof item.issuer_id !== "string" || !IDENTIFIER.test(item.issuer_id) ||
    typeof item.key_id !== "string" || !IDENTIFIER.test(item.key_id) ||
    typeof item.provider_key_ref !== "string" ||
    !item.provider_key_ref.startsWith("arn:") ||
    item.provider_key_ref.length > 2048 ||
    typeof item.public_key_spki_der_b64 !== "string" ||
    !BASE64.test(item.public_key_spki_der_b64) ||
    item.public_key_spki_der_b64.length === 0 ||
    typeof item.public_key_fingerprint_sha256 !== "string" ||
    !SHA256.test(item.public_key_fingerprint_sha256)
  ) {
    throw new TypeError("aston_ml_dsa65_signer_descriptor_invalid");
  }
}

/** AWS KMS RAW mode signs the exact bytes and is limited to 4096 bytes. */
export function assertAwsKmsRawPayload(payload: Uint8Array): void {
  if (!(payload instanceof Uint8Array) || payload.byteLength === 0 ||
      payload.byteLength > AWS_KMS_RAW_MESSAGE_MAX_BYTES) {
    throw new RangeError("aston_ml_dsa65_raw_payload_size_invalid");
  }
}

/** ML-DSA-65 signatures have a fixed FIPS 204 output length of 3309 bytes. */
export function assertMlDsa65Signature(signature: Uint8Array): void {
  if (!(signature instanceof Uint8Array) ||
      signature.byteLength !== ML_DSA_65_SIGNATURE_BYTES) {
    throw new TypeError("aston_ml_dsa65_signature_length_invalid");
  }
}
