/**
 * AWS KMS ML-DSA-65 adapter core.
 *
 * The narrow API port is implemented by the AWS SDK in the trusted signer
 * workload (for example, an AWS Lambda execution role). This module contains
 * no credentials, AWS SDK dependency, key provisioning, or Worker exposure.
 */
import {
  ASTON_ML_DSA_65_ALGORITHM,
  ASTON_ML_DSA_65_PROFILE,
  AWS_KMS_ML_DSA_65_KEY_SPEC,
  AWS_KMS_ML_DSA_65_SIGNING_ALGORITHM,
  assertAwsKmsMlDsa65Descriptor,
  assertAwsKmsRawPayload,
  assertMlDsa65Signature,
  type AwsKmsMlDsa65SignerDescriptor,
  type DurableMlDsa65Signer,
} from "./ml-dsa65-signer-contract";

export interface AwsKmsMlDsa65Api {
  describeKey(input: { KeyId: string }): Promise<{
    KeyMetadata?: {
      Arn?: string;
      KeySpec?: string;
      KeyUsage?: string;
      KeyState?: string;
      SigningAlgorithms?: string[];
    };
  }>;
  getPublicKey(input: { KeyId: string }): Promise<{
    KeyId?: string;
    KeySpec?: string;
    KeyUsage?: string;
    SigningAlgorithms?: string[];
    PublicKey?: Uint8Array;
  }>;
  sign(input: {
    KeyId: string;
    Message: Uint8Array;
    MessageType: "RAW";
    SigningAlgorithm: typeof AWS_KMS_ML_DSA_65_SIGNING_ALGORITHM;
  }): Promise<{
    KeyId?: string;
    SigningAlgorithm?: string;
    Signature?: Uint8Array;
  }>;
}

export interface AwsKmsMlDsa65SignerConfig {
  /** Full KMS key ARN; aliases and bare key IDs are intentionally rejected. */
  key_arn: string;
  /** Stable ASTON issuer identity, provisioned out of band. */
  issuer_id: string;
  /** Immutable ASTON key-generation ID, distinct from the AWS KMS key ID. */
  key_id: string;
}

export class AwsKmsMlDsa65AdapterError extends Error {
  constructor(readonly code:
    | "KMS_KEY_REFERENCE_INVALID"
    | "KMS_KEY_NOT_READY"
    | "KMS_KEY_PROFILE_MISMATCH"
    | "KMS_PUBLIC_KEY_UNAVAILABLE"
    | "KMS_SIGN_FAILED"
    | "KMS_SIGN_RESPONSE_INVALID"
  ) {
    super(code);
    this.name = "AwsKmsMlDsa65AdapterError";
  }
}

const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const KEY_ARN = /^arn:(aws|aws-us-gov|aws-cn):kms:[a-z0-9-]+:\d{12}:key\/[0-9a-f-]{36}$/i;

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return toHex(new Uint8Array(digest));
}

/**
 * Resolves and pins the exact enabled ML_DSA_65 key before exposing a signer.
 * This performs metadata reads only; it never creates or changes a KMS key.
 */
export async function createAwsKmsMlDsa65Signer(
  kms: AwsKmsMlDsa65Api,
  config: AwsKmsMlDsa65SignerConfig,
): Promise<DurableMlDsa65Signer> {
  if (!KEY_ARN.test(config.key_arn) ||
      !IDENTIFIER.test(config.issuer_id) ||
      !IDENTIFIER.test(config.key_id)) {
    throw new AwsKmsMlDsa65AdapterError("KMS_KEY_REFERENCE_INVALID");
  }

  let described: Awaited<ReturnType<AwsKmsMlDsa65Api["describeKey"]>>;
  let publicKey: Awaited<ReturnType<AwsKmsMlDsa65Api["getPublicKey"]>>;
  try {
    described = await kms.describeKey({ KeyId: config.key_arn });
    publicKey = await kms.getPublicKey({ KeyId: config.key_arn });
  } catch {
    throw new AwsKmsMlDsa65AdapterError("KMS_PUBLIC_KEY_UNAVAILABLE");
  }

  const metadata = described.KeyMetadata;
  if (!metadata || metadata.Arn !== config.key_arn ||
      metadata.KeySpec !== AWS_KMS_ML_DSA_65_KEY_SPEC ||
      metadata.KeyUsage !== "SIGN_VERIFY" ||
      metadata.KeyState !== "Enabled" ||
      !metadata.SigningAlgorithms?.includes(AWS_KMS_ML_DSA_65_SIGNING_ALGORITHM)) {
    throw new AwsKmsMlDsa65AdapterError("KMS_KEY_NOT_READY");
  }

  if (publicKey.KeyId !== config.key_arn ||
      publicKey.KeySpec !== AWS_KMS_ML_DSA_65_KEY_SPEC ||
      publicKey.KeyUsage !== "SIGN_VERIFY" ||
      !publicKey.SigningAlgorithms?.includes(AWS_KMS_ML_DSA_65_SIGNING_ALGORITHM) ||
      !(publicKey.PublicKey instanceof Uint8Array) ||
      publicKey.PublicKey.byteLength === 0) {
    throw new AwsKmsMlDsa65AdapterError("KMS_KEY_PROFILE_MISMATCH");
  }

  const publicKeyBytes = new Uint8Array(publicKey.PublicKey);
  const descriptor: AwsKmsMlDsa65SignerDescriptor = {
    profile_id: ASTON_ML_DSA_65_PROFILE,
    algorithm: ASTON_ML_DSA_65_ALGORITHM,
    key_spec: AWS_KMS_ML_DSA_65_KEY_SPEC,
    signing_algorithm: AWS_KMS_ML_DSA_65_SIGNING_ALGORITHM,
    message_type: "RAW",
    issuer_id: config.issuer_id,
    key_id: config.key_id,
    provider_key_ref: config.key_arn,
    public_key_spki_der_b64: toBase64(publicKeyBytes),
    public_key_fingerprint_sha256: await sha256Hex(publicKeyBytes),
  };
  assertAwsKmsMlDsa65Descriptor(descriptor);

  return Object.freeze({
    descriptor: Object.freeze(descriptor),
    async signRaw(canonicalPayload: Uint8Array): Promise<Uint8Array> {
      assertAwsKmsRawPayload(canonicalPayload);
      let result: Awaited<ReturnType<AwsKmsMlDsa65Api["sign"]>>;
      try {
        result = await kms.sign({
          KeyId: config.key_arn,
          Message: new Uint8Array(canonicalPayload),
          MessageType: "RAW",
          SigningAlgorithm: AWS_KMS_ML_DSA_65_SIGNING_ALGORITHM,
        });
      } catch {
        throw new AwsKmsMlDsa65AdapterError("KMS_SIGN_FAILED");
      }
      if (result.KeyId !== config.key_arn ||
          result.SigningAlgorithm !== AWS_KMS_ML_DSA_65_SIGNING_ALGORITHM ||
          !(result.Signature instanceof Uint8Array)) {
        throw new AwsKmsMlDsa65AdapterError("KMS_SIGN_RESPONSE_INVALID");
      }
      try {
        assertMlDsa65Signature(result.Signature);
      } catch {
        throw new AwsKmsMlDsa65AdapterError("KMS_SIGN_RESPONSE_INVALID");
      }
      return new Uint8Array(result.Signature);
    },
  });
}
