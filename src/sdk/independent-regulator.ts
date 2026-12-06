import {
  verifyAupcReceipt,
  type AupcPublicKeyRecord,
  type AupcReceiptRecord,
  type AupcTrustedTimestamp,
  type AupcVerificationResult,
  type AupcVerifierResolver,
} from "../core/aupc-verifier";
import type { AttestationEnvelope } from "../core/attestation";

/**
 * Portable evidence package. timestamp_proof is opaque by design: the
 * regulator supplies an independently implemented timestamp verifier.
 */
export interface AupcEvidencePackage {
  schema_version: "1.0.0";
  receipt: AttestationEnvelope;
  timestamp_proof: unknown;
  trust_bundle_ref?: string;
}

export interface IndependentTrustProvider {
  /** Resolve public key material from the regulator's independently trusted registry. */
  resolvePublicKey(
    keyId: string,
    trustBundleRef?: string,
  ): Promise<AupcPublicKeyRecord | null>;
  /** Cryptographically validate timestamp/transparency proof outside ASTON. */
  verifyTimestampProof(input: {
    receipt: AttestationEnvelope;
    proof: unknown;
  }): Promise<AupcTrustedTimestamp | null>;
}

export interface IndependentVerificationOptions {
  /** Optional local tenant constraint; never sourced from the evidence package. */
  expectedTenantId?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isEvidencePackage(value: unknown): value is AupcEvidencePackage {
  if (!isRecord(value) ||
      value.schema_version !== "1.0.0" ||
      !isRecord(value.receipt) ||
      !("timestamp_proof" in value) ||
      (value.trust_bundle_ref !== undefined &&
        (typeof value.trust_bundle_ref !== "string" || value.trust_bundle_ref.length > 256))) {
    return false;
  }
  const payload = value.receipt.payload;
  return isRecord(payload) &&
    payload.receipt_type === "ASTON_AUPC" &&
    typeof payload.receipt_id === "string" &&
    typeof payload.tenant_id === "string" &&
    payload.tenant_id.length > 0;
}

/**
 * Independent, read-only verifier adapter.
 *
 * This SDK contains no ASTON network client, credentials, storage access,
 * signing operation, or trust-root bootstrap. The caller MUST implement both
 * trust-provider methods using trust sources obtained independently from the
 * receipt issuer. Never implement either method by trusting package fields.
 */
export async function verifyAupcEvidencePackage(
  input: unknown,
  trust: IndependentTrustProvider,
  options: IndependentVerificationOptions = {},
): Promise<AupcVerificationResult> {
  if (!isEvidencePackage(input)) {
    return {
      verification: "INVALID",
      receipt_id: "unknown",
      signature_valid: null,
      key_status: "unknown",
      reason: "receipt_malformed",
      limitations: [
        "Evidence package structure is invalid or unsupported.",
        "A valid signature does not prove that an external action occurred.",
      ],
    };
  }

  const envelope = input.receipt;
  const payload = envelope.payload as Record<string, unknown>;
  const receiptId = payload.receipt_id as string;
  const receipt: AupcReceiptRecord = {
    receipt_id: receiptId,
    tenant_id: payload.tenant_id as string,
    envelope,
  };

  const resolver: AupcVerifierResolver = {
    getReceipt: async (requestedId) => requestedId === receiptId ? receipt : null,
    getPublicKey: (keyId) => trust.resolvePublicKey(keyId, input.trust_bundle_ref),
    getTrustedTimestamp: () => trust.verifyTimestampProof({
      receipt: envelope,
      proof: input.timestamp_proof,
    }),
  };

  return verifyAupcReceipt(receiptId, resolver, options.expectedTenantId);
}
