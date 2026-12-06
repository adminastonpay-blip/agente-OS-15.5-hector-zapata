import {
  canonicalizeJson,
  importEd25519PublicKey,
  sha256Hex,
  verifyAttestation,
  type AttestationEnvelope,
} from "./attestation";

export type AupcVerificationStatus = "VALID" | "INVALID" | "INDETERMINATE";

export interface AupcReceiptRecord {
  receipt_id: string;
  tenant_id: string;
  envelope: unknown;
}

export interface AupcPublicKeyRecord {
  key_id: string;
  algorithm: "Ed25519";
  public_key_raw_b64url: string;
  status: "active" | "retired" | "revoked";
  valid_from: string;
  valid_until: string | null;
  revoked_at: string | null;
  compromise_effective_at: string | null;
}

export interface AupcTrustedTimestamp {
  /** Timestamp from an independently validated timestamp/transparency proof. */
  verified: true;
  timestamp: string;
  /** SHA-256 of the complete canonical envelope, including the signature. */
  envelope_digest: string;
  source: string;
}

export interface AupcVerifierResolver {
  getReceipt(receiptId: string): Promise<AupcReceiptRecord | null>;
  getPublicKey(keyId: string): Promise<AupcPublicKeyRecord | null>;
  getTrustedTimestamp(receipt: AupcReceiptRecord): Promise<AupcTrustedTimestamp | null>;
}

export interface AupcVerificationResult {
  verification: AupcVerificationStatus;
  receipt_id: string;
  signature_valid: boolean | null;
  key_status: AupcPublicKeyRecord["status"] | "unknown";
  reason:
    | "verified"
    | "receipt_not_found"
    | "receipt_malformed"
    | "receipt_id_mismatch"
    | "unsupported_envelope"
    | "key_unknown"
    | "key_registry_unavailable"
    | "timestamp_unavailable"
    | "timestamp_invalid"
    | "key_not_valid_at_timestamp"
    | "key_revoked_before_timestamp"
    | "key_revocation_time_ambiguous"
    | "signature_invalid"
    | "receipt_tenant_mismatch"
    | "verification_dependency_unavailable";
  limitations: string[];
}

const RECEIPT_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const DIGEST = /^[a-f0-9]{64}$/;

function decodeBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new TypeError("invalid_public_key_encoding");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function result(
  receiptId: string,
  verification: AupcVerificationStatus,
  reason: AupcVerificationResult["reason"],
  keyStatus: AupcVerificationResult["key_status"] = "unknown",
  signatureValid: boolean | null = null,
): AupcVerificationResult {
  return {
    verification,
    receipt_id: receiptId,
    signature_valid: signatureValid,
    key_status: keyStatus,
    reason,
    limitations: [
      "A valid signature proves integrity and signing-key possession, not that an external action occurred.",
      "Outcome truth depends on the provenance and independent validation of referenced evidence.",
    ],
  };
}

function isEnvelope(value: unknown): value is AttestationEnvelope {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const envelope = value as Record<string, unknown>;
  const digest = envelope.payload_digest as Record<string, unknown> | undefined;
  return envelope.schema_version === "1.0.0" &&
    envelope.algorithm === "Ed25519" &&
    typeof envelope.attestation_id === "string" &&
    envelope.attestation_id.length > 0 &&
    typeof envelope.key_id === "string" &&
    envelope.key_id.length > 0 &&
    !!digest && digest.algorithm === "sha-256" &&
    typeof digest.value === "string" && DIGEST.test(digest.value) &&
    typeof envelope.signature === "string" &&
    typeof envelope.signed_at === "string" &&
    !!envelope.transparency && typeof envelope.transparency === "object" &&
    typeof envelope.payload === "object" && envelope.payload !== null;
}

/**
 * Pure verification orchestration over injected read-only resolvers.
 * No storage writes, signing, network access, or execution side effects occur here.
 * A trusted timestamp is mandatory before a receipt can be called VALID.
 */
export async function verifyAupcReceipt(
  receiptId: string,
  resolver: AupcVerifierResolver,
  expectedTenantId?: string,
): Promise<AupcVerificationResult> {
  if (!RECEIPT_ID.test(receiptId)) {
    return result(receiptId, "INVALID", "receipt_malformed");
  }

  let receipt: AupcReceiptRecord | null;
  try {
    receipt = await resolver.getReceipt(receiptId);
  } catch {
    return result(receiptId, "INDETERMINATE", "verification_dependency_unavailable");
  }
  if (!receipt) return result(receiptId, "INDETERMINATE", "receipt_not_found");
  if (receipt.receipt_id !== receiptId) {
    return result(receiptId, "INVALID", "receipt_id_mismatch");
  }
  if (expectedTenantId !== undefined && receipt.tenant_id !== expectedTenantId) {
    return result(receiptId, "INDETERMINATE", "receipt_tenant_mismatch");
  }
  if (!isEnvelope(receipt.envelope)) {
    return result(receiptId, "INVALID", "receipt_malformed");
  }

  const envelope = receipt.envelope;
  const payload = envelope.payload as unknown as Record<string, unknown>;
  if (typeof receipt.tenant_id !== "string" || !receipt.tenant_id ||
      payload.receipt_type !== "ASTON_AUPC" ||
      payload.schema_version !== "1.0.0" ||
      payload.receipt_id !== receiptId ||
      payload.tenant_id !== receipt.tenant_id) {
    return result(receiptId, "INVALID", "receipt_id_mismatch");
  }

  let key: AupcPublicKeyRecord | null;
  try {
    key = await resolver.getPublicKey(envelope.key_id);
  } catch {
    return result(receiptId, "INDETERMINATE", "key_registry_unavailable");
  }
  if (!key) return result(receiptId, "INDETERMINATE", "key_unknown");
  if (key.key_id !== envelope.key_id || key.algorithm !== "Ed25519" ||
      !["active", "retired", "revoked"].includes(key.status) ||
      typeof key.public_key_raw_b64url !== "string" ||
      typeof key.valid_from !== "string" ||
      (key.valid_until !== null && typeof key.valid_until !== "string") ||
      (key.revoked_at !== null && typeof key.revoked_at !== "string") ||
      (key.compromise_effective_at !== null && typeof key.compromise_effective_at !== "string")) {
    return result(receiptId, "INDETERMINATE", "key_unknown", key.status);
  }

  let timestamp: AupcTrustedTimestamp | null;
  try {
    timestamp = await resolver.getTrustedTimestamp(receipt);
  } catch {
    return result(receiptId, "INDETERMINATE", "timestamp_unavailable", key.status);
  }
  if (!timestamp) {
    return result(receiptId, "INDETERMINATE", "timestamp_unavailable", key.status);
  }

  const timestampMs = Date.parse(timestamp.timestamp);
  const signedAtMs = Date.parse(envelope.signed_at);
  const validFromMs = Date.parse(key.valid_from);
  const validUntilMs = key.valid_until === null ? Number.POSITIVE_INFINITY : Date.parse(key.valid_until);
  let envelopeDigest = "";
  try {
    envelopeDigest = await sha256Hex(canonicalizeJson(envelope));
  } catch {
    return result(receiptId, "INVALID", "receipt_malformed", key.status);
  }
  if (timestamp.verified !== true || typeof timestamp.source !== "string" || !timestamp.source ||
      typeof timestamp.timestamp !== "string" ||
      typeof timestamp.envelope_digest !== "string" || !DIGEST.test(timestamp.envelope_digest) ||
      timestamp.envelope_digest !== envelopeDigest ||
      !Number.isFinite(timestampMs) || !Number.isFinite(signedAtMs) ||
      !Number.isFinite(validFromMs) ||
      (key.valid_until !== null && !Number.isFinite(validUntilMs)) ||
      timestampMs < signedAtMs) {
    return result(receiptId, "INDETERMINATE", "timestamp_invalid", key.status);
  }

  if (timestampMs < validFromMs || timestampMs > validUntilMs) {
    return result(receiptId, "INVALID", "key_not_valid_at_timestamp", key.status);
  }

  // Ordinary revocation and cryptographic compromise are independent
  // lifecycle facts. A historical receipt may predate ordinary revocation,
  // but a receipt at/after either effective boundary is not accepted.
  if (key.status === "revoked" && key.revoked_at === null) {
    return result(receiptId, "INDETERMINATE", "key_revocation_time_ambiguous", key.status);
  }
  if (key.revoked_at !== null) {
    const revokedMs = Date.parse(key.revoked_at);
    if (!Number.isFinite(revokedMs)) {
      return result(receiptId, "INDETERMINATE", "key_revocation_time_ambiguous", key.status);
    }
    if (timestampMs >= revokedMs) {
      return result(receiptId, "INVALID", "key_revoked_before_timestamp", key.status);
    }
  }
  if (key.compromise_effective_at !== null) {
    const compromiseMs = Date.parse(key.compromise_effective_at);
    if (!Number.isFinite(compromiseMs)) {
      return result(receiptId, "INDETERMINATE", "key_revocation_time_ambiguous", key.status);
    }
    if (timestampMs >= compromiseMs) {
      return result(receiptId, "INVALID", "key_revoked_before_timestamp", key.status);
    }
  }

  if (key.status === "retired" && key.valid_until === null) {
    return result(receiptId, "INDETERMINATE", "key_not_valid_at_timestamp", key.status);
  }

  try {
    const publicKey = await importEd25519PublicKey(decodeBase64Url(key.public_key_raw_b64url));
    const valid = await verifyAttestation(envelope, publicKey);
    if (!valid) return result(receiptId, "INVALID", "signature_invalid", key.status, false);
    return result(receiptId, "VALID", "verified", key.status, true);
  } catch {
    return result(receiptId, "INDETERMINATE", "verification_dependency_unavailable", key.status);
  }
}
