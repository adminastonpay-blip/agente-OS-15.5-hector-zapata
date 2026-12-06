import {
  verifyAupcTrustBundle as verifyTrustBundle,
  type AupcTrustBundle,
  type TrustBundleVerification,
  type TrustBundleVerificationOptions,
} from "../core/aupc-trust-bundle";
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


/**
 * Regulator-owned, offline trust-bundle verification configuration.
 * The root verifier MUST use a root pinned out-of-band (for example, an
 * offline regulator key store). minimumRegistryVersion and the optional
 * predecessor digest MUST come from regulator-controlled local state.
 */
export interface IndependentTrustBundleOptions extends Omit<
  TrustBundleVerificationOptions,
  "verifyRootSignature"
> {
  verifyRootSignature: TrustBundleVerificationOptions["verifyRootSignature"];
  verifyTimestampProof(input: {
    receipt: AttestationEnvelope;
    proof: unknown;
  }): Promise<AupcTrustedTimestamp | null>;
}

/** Public SDK entry point; no network, ASTON endpoint, or implicit key bootstrap. */
export async function verifyAupcTrustBundle(
  input: unknown,
  options: TrustBundleVerificationOptions,
): Promise<TrustBundleVerification> {
  return verifyTrustBundle(input, options);
}

export type IndependentBundleEvidenceResult =
  | {
      verification: "INVALID" | "INDETERMINATE";
      stage: "trust_bundle";
      reason: string;
      trust_bundle: TrustBundleVerification;
    }
  | {
      verification: AupcVerificationResult["verification"];
      stage: "receipt";
      trust_bundle: { verification: "VALID"; payload: import("../core/aupc-trust-bundle").AupcTrustBundlePayload };
      receipt: AupcVerificationResult;
    };

/**
 * Verify a receipt using only a caller-supplied Trust Bundle and local
 * cryptographic/time providers. The bundle is the complete key-status
 * snapshot; no registry resolver or ASTON network connection is used.
 *
 * Callers should persist the accepted registry_version and payload_digest
 * outside this function and pass them back as minimumRegistryVersion and
 * expectedPreviousBundleDigest on subsequent verifications to prevent rollback.
 */
export async function verifyAupcEvidencePackageWithTrustBundle(
  input: unknown,
  bundle: AupcTrustBundle | unknown,
  options: IndependentTrustBundleOptions,
  verificationOptions: IndependentVerificationOptions = {},
): Promise<IndependentBundleEvidenceResult> {
  const trustBundle = await verifyAupcTrustBundle(bundle, {
    expectedRegistryId: options.expectedRegistryId,
    expectedIssuerId: options.expectedIssuerId,
    minimumRegistryVersion: options.minimumRegistryVersion,
    ...(options.expectedPreviousBundleDigest !== undefined
      ? { expectedPreviousBundleDigest: options.expectedPreviousBundleDigest }
      : {}),
    ...(options.now !== undefined ? { now: options.now } : {}),
    verifyRootSignature: options.verifyRootSignature,
  });

  if (trustBundle.verification !== "VALID") {
    return {
      verification: trustBundle.verification,
      stage: "trust_bundle",
      reason: trustBundle.reason,
      trust_bundle: trustBundle,
    };
  }

  const localTrust: IndependentTrustProvider = {
    resolvePublicKey: async (keyId) =>
      trustBundle.payload.keys.find((key) => key.key_id === keyId) ?? null,
    verifyTimestampProof: options.verifyTimestampProof,
  };
  const receipt = await verifyAupcEvidencePackage(input, localTrust, verificationOptions);
  return {
    verification: receipt.verification,
    stage: "receipt",
    trust_bundle: trustBundle,
    receipt,
  };
}
