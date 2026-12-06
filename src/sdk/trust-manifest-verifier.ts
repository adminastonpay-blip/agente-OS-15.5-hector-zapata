import {
  importEd25519PublicKey,
  sha256Hex,
  verifyAttestation,
  type AttestationEnvelope,
} from "../core/attestation";

export interface TrustManifestTrustRoot {
  /** Key identifier pinned by the verifier operator, not read from the package. */
  key_id: string;
  /** Raw 32-byte Ed25519 public key, base64url encoded. */
  public_key_raw_base64url: string;
  /** SHA-256 of the decoded raw 32-byte public key. */
  public_key_sha256: string;
}

export type TrustManifestSignatureVerification =
  | {
      verification: "VALID";
      stage: "signature";
      key_id: string;
      payload_digest_sha256: string;
      public_key_sha256: string;
    }
  | {
      verification: "INVALID" | "INDETERMINATE";
      stage: "trust_root" | "envelope" | "signature";
      reason: string;
    };

const DIGEST = /^[a-f0-9]{64}$/;
const KEY_ID = /^[A-Za-z0-9._:-]{1,128}$/;
const ENVELOPE_KEYS = [
  "algorithm",
  "attestation_id",
  "key_id",
  "payload",
  "payload_digest",
  "schema_version",
  "signature",
  "signed_at",
  "transparency",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function decodeBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) {
    throw new TypeError("trust_manifest_public_key_encoding_invalid");
  }
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=");
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

/**
 * Verify only the signed Trust Manifest envelope and its independently pinned
 * Ed25519 trust root. This does not validate CI artifacts, SBOM, IP digests,
 * OTS/Bitcoin evidence, key lifecycle, or the complete manifest schema.
 */
export async function verifyTrustManifestSignature(
  input: unknown,
  trustRoot: TrustManifestTrustRoot,
): Promise<TrustManifestSignatureVerification> {
  if (!trustRoot || !KEY_ID.test(trustRoot.key_id) ||
      !DIGEST.test(trustRoot.public_key_sha256) ||
      typeof trustRoot.public_key_raw_base64url !== "string") {
    return { verification: "INDETERMINATE", stage: "trust_root", reason: "trust_root_configuration_invalid" };
  }

  let publicKeyBytes: Uint8Array;
  let publicKeyDigest: string;
  try {
    publicKeyBytes = decodeBase64Url(trustRoot.public_key_raw_base64url);
    publicKeyDigest = await sha256Hex(publicKeyBytes);
  } catch {
    return { verification: "INVALID", stage: "trust_root", reason: "trust_root_public_key_invalid" };
  }
  if (publicKeyDigest !== trustRoot.public_key_sha256) {
    return { verification: "INVALID", stage: "trust_root", reason: "trust_root_fingerprint_mismatch" };
  }

  if (!isRecord(input) ||
      Object.keys(input).sort().join("|") !== [...ENVELOPE_KEYS].sort().join("|") ||
      input.schema_version !== "1.0.0" ||
      input.algorithm !== "Ed25519" ||
      typeof input.attestation_id !== "string" || !input.attestation_id ||
      input.key_id !== trustRoot.key_id ||
      typeof input.signed_at !== "string" ||
      !Number.isFinite(Date.parse(input.signed_at)) ||
      !isRecord(input.payload_digest) ||
      input.payload_digest.algorithm !== "sha-256" ||
      typeof input.payload_digest.value !== "string" ||
      !DIGEST.test(input.payload_digest.value) ||
      typeof input.signature !== "string" ||
      !isRecord(input.transparency) ||
      input.transparency.anchor_status !== "not_submitted" ||
      Object.keys(input.transparency).length !== 1 ||
      !isRecord(input.payload)) {
    return { verification: "INVALID", stage: "envelope", reason: "trust_manifest_envelope_malformed_or_untrusted" };
  }

  try {
    const publicKey = await importEd25519PublicKey(publicKeyBytes);
    const valid = await verifyAttestation(input as unknown as AttestationEnvelope, publicKey);
    if (!valid) {
      return { verification: "INVALID", stage: "signature", reason: "trust_manifest_signature_invalid" };
    }
    return {
      verification: "VALID",
      stage: "signature",
      key_id: trustRoot.key_id,
      payload_digest_sha256: input.payload_digest.value,
      public_key_sha256: publicKeyDigest,
    };
  } catch {
    return { verification: "INDETERMINATE", stage: "signature", reason: "trust_manifest_verifier_unavailable" };
  }
}
