import {
  canonicalizeJson,
  sha256Hex,
  type AttestationEnvelope,
} from "../core/attestation";
import type { AupcTrustBundle } from "../core/aupc-trust-bundle";
import {
  verifyAupcEvidencePackageWithTrustBundle,
  type IndependentTrustBundleOptions,
  type IndependentBundleEvidenceResult,
} from "./independent-regulator";

export interface OfflineEvidenceManifest {
  schema: "aston.aupc.offline-evidence-manifest";
  schema_version: "1.0.0";
  created_at: string;
  trust_bundle_sha256: string;
  receipt_sha256: string;
  timestamp_proof_sha256: string;
}

export interface OfflineManifestSignature {
  key_id: string;
  algorithm: "Ed25519";
  signature_encoding: "base64url";
  signature: string;
}

export interface OfflineEvidencePackage {
  schema: "aston.aupc.offline-evidence-package";
  schema_version: "1.0.0";
  manifest: OfflineEvidenceManifest;
  manifest_signature: OfflineManifestSignature | null;
  trust_bundle: AupcTrustBundle;
  evidence_package: {
    schema_version: "1.0.0";
    receipt: AttestationEnvelope;
    timestamp_proof: unknown;
  };
}

export interface OfflineAntiRollbackState {
  registry_id: string;
  issuer_id: string;
  registry_version: number;
  bundle_digest: string;
  previous_bundle_digest: string | null;
  root_key_id: string;
}

export interface OfflineEvidenceVerificationOptions extends Omit<
  IndependentTrustBundleOptions,
  "minimumRegistryVersion" | "expectedPreviousBundleDigest"
> {
  antiRollbackState?: OfflineAntiRollbackState;
  expectedTenantId?: string;
  /** Verifies the detached distribution manifest with a regulator-pinned publisher key. */
  verifyManifestSignature(input: {
    keyId: string;
    message: Uint8Array;
    signature: string;
  }): Promise<boolean>;
}

export type OfflineEvidenceVerification =
  | {
      verification: "INVALID" | "INDETERMINATE";
      stage: "package" | "anti_rollback" | "trust_bundle" | "receipt";
      reason: string;
      detail?: IndependentBundleEvidenceResult;
    }
  | {
      verification: "VALID";
      stage: "receipt";
      idempotent: boolean;
      detail: Extract<IndependentBundleEvidenceResult, { stage: "receipt" }>;
      nextState: OfflineAntiRollbackState;
    };

const DIGEST = /^[a-f0-9]{64}$/;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

async function digestJson(value: unknown): Promise<string> {
  return sha256Hex(canonicalizeJson(value));
}

export function offlineManifestSigningMessage(manifest: OfflineEvidenceManifest): Uint8Array {
  return new TextEncoder().encode("ASTON_AUPC_OFFLINE_PACKAGE_MANIFEST_V1\n" + canonicalizeJson(manifest));
}

/** Build a deterministic, self-describing folder payload for USB/offline transfer. */
export async function createOfflineEvidencePackage(input: {
  trustBundle: AupcTrustBundle;
  receipt: AttestationEnvelope;
  timestampProof: unknown;
  createdAt?: string;
}): Promise<OfflineEvidencePackage> {
  const createdAt = input.createdAt ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(createdAt))) throw new TypeError("offline_package_created_at_invalid");
  const evidencePackage = {
    schema_version: "1.0.0" as const,
    receipt: input.receipt,
    timestamp_proof: input.timestampProof,
  };
  return {
    schema: "aston.aupc.offline-evidence-package",
    schema_version: "1.0.0",
    manifest: {
      schema: "aston.aupc.offline-evidence-manifest",
      schema_version: "1.0.0",
      created_at: new Date(createdAt).toISOString(),
      trust_bundle_sha256: await digestJson(input.trustBundle),
      receipt_sha256: await digestJson(input.receipt),
      timestamp_proof_sha256: await digestJson(input.timestampProof),
    },
    manifest_signature: null,
    trust_bundle: input.trustBundle,
    evidence_package: evidencePackage,
  };
}

/**
 * Verify a complete offline package. Trust roots and timestamp validation are
 * injected by the regulator; no network, filesystem, credentials, or ASTON
 * service is accessed here. The caller must persist nextState atomically.
 */
export async function verifyOfflineEvidencePackage(
  input: unknown,
  options: OfflineEvidenceVerificationOptions,
): Promise<OfflineEvidenceVerification> {
  if (!isRecord(input) || input.schema !== "aston.aupc.offline-evidence-package" ||
      input.schema_version !== "1.0.0" || !isRecord(input.manifest) ||
      !(input.manifest_signature === null || isRecord(input.manifest_signature)) ||
      !isRecord(input.trust_bundle) || !isRecord(input.evidence_package)) {
    return { verification: "INVALID", stage: "package", reason: "offline_package_malformed" };
  }

  const manifest = input.manifest;
  if (manifest.schema !== "aston.aupc.offline-evidence-manifest" ||
      manifest.schema_version !== "1.0.0" ||
      typeof manifest.created_at !== "string" || !Number.isFinite(Date.parse(manifest.created_at)) ||
      typeof manifest.trust_bundle_sha256 !== "string" || !DIGEST.test(manifest.trust_bundle_sha256) ||
      typeof manifest.receipt_sha256 !== "string" || !DIGEST.test(manifest.receipt_sha256) ||
      typeof manifest.timestamp_proof_sha256 !== "string" || !DIGEST.test(manifest.timestamp_proof_sha256)) {
    return { verification: "INVALID", stage: "package", reason: "offline_manifest_malformed" };
  }

  const evidence = input.evidence_package;
  if (evidence.schema_version !== "1.0.0" || !isRecord(evidence.receipt) ||
      !("timestamp_proof" in evidence)) {
    return { verification: "INVALID", stage: "package", reason: "offline_evidence_malformed" };
  }

  let bundleDigest: string;
  try {
    const [bundleHash, receiptHash, timestampHash] = await Promise.all([
      digestJson(input.trust_bundle),
      digestJson(evidence.receipt),
      digestJson(evidence.timestamp_proof),
    ]);
    bundleDigest = bundleHash;
    if (bundleHash !== manifest.trust_bundle_sha256 ||
        receiptHash !== manifest.receipt_sha256 ||
        timestampHash !== manifest.timestamp_proof_sha256) {
      return { verification: "INVALID", stage: "package", reason: "offline_manifest_digest_mismatch" };
    }
  } catch {
    return { verification: "INVALID", stage: "package", reason: "offline_package_non_canonical_data" };
  }

  const bundle = input.trust_bundle as unknown as AupcTrustBundle;
  const manifestSignature = input.manifest_signature;
  if (!isRecord(manifestSignature) ||
      typeof manifestSignature.key_id !== "string" ||
      manifestSignature.algorithm !== "Ed25519" ||
      manifestSignature.signature_encoding !== "base64url" ||
      typeof manifestSignature.signature !== "string" ||
      !/^[A-Za-z0-9_-]{80,100}$/.test(manifestSignature.signature) ||
      !isRecord(bundle.root_signature)) {
    return { verification: "INVALID", stage: "package", reason: "offline_manifest_signature_missing_or_invalid" };
  }
  try {
    const validManifestSignature = await options.verifyManifestSignature({
      keyId: manifestSignature.key_id,
      message: offlineManifestSigningMessage(manifest as unknown as OfflineEvidenceManifest),
      signature: manifestSignature.signature,
    });
    if (!validManifestSignature) {
      return { verification: "INVALID", stage: "package", reason: "offline_manifest_signature_invalid" };
    }
  } catch {
    return { verification: "INDETERMINATE", stage: "package", reason: "offline_manifest_signature_verifier_unavailable" };
  }

  const payload = bundle.payload;
  const state = options.antiRollbackState;
  if (!isRecord(payload) || !Number.isSafeInteger(payload.registry_version) ||
      typeof payload.registry_id !== "string" || typeof payload.issuer_id !== "string" ||
      !isRecord(bundle.root_signature) || typeof bundle.root_signature.key_id !== "string") {
    return { verification: "INVALID", stage: "package", reason: "offline_bundle_header_invalid" };
  }

  let minimumRegistryVersion = 1;
  let expectedPreviousBundleDigest: string | null = null;
  let idempotent = false;

  if (state) {
    if (state.registry_id !== options.expectedRegistryId || state.issuer_id !== options.expectedIssuerId ||
        !Number.isSafeInteger(state.registry_version) || state.registry_version < 1 ||
        !DIGEST.test(state.bundle_digest) ||
        !(state.previous_bundle_digest === null || DIGEST.test(state.previous_bundle_digest)) ||
        !state.root_key_id) {
      return { verification: "INDETERMINATE", stage: "anti_rollback", reason: "anti_rollback_state_invalid" };
    }
    if (payload.registry_id !== state.registry_id || payload.issuer_id !== state.issuer_id) {
      return { verification: "INVALID", stage: "anti_rollback", reason: "anti_rollback_scope_mismatch" };
    }
    if (payload.registry_version < state.registry_version) {
      return { verification: "INDETERMINATE", stage: "anti_rollback", reason: "bundle_rollback_detected" };
    }
    if (payload.registry_version === state.registry_version) {
      if (bundleDigest !== state.bundle_digest || bundle.root_signature.key_id !== state.root_key_id) {
        return { verification: "INDETERMINATE", stage: "anti_rollback", reason: "same_version_equivocation" };
      }
      idempotent = true;
      minimumRegistryVersion = state.registry_version;
      expectedPreviousBundleDigest = state.previous_bundle_digest;
    } else {
      minimumRegistryVersion = state.registry_version + 1;
      expectedPreviousBundleDigest = state.bundle_digest;
    }
  }

  const detail = await verifyAupcEvidencePackageWithTrustBundle(
    evidence,
    bundle,
    {
      expectedRegistryId: options.expectedRegistryId,
      expectedIssuerId: options.expectedIssuerId,
      minimumRegistryVersion,
      expectedPreviousBundleDigest,
      ...(options.now !== undefined ? { now: options.now } : {}),
      verifyRootSignature: options.verifyRootSignature,
      verifyTimestampProof: options.verifyTimestampProof,
    },
    options.expectedTenantId ? { expectedTenantId: options.expectedTenantId } : {},
  );

  // Narrow the discriminated union by stage first. Trust-bundle failures
  // can only be INVALID/INDETERMINATE; receipt results are narrowed separately
  // so the outer OfflineEvidenceVerification never receives VALID without
  // the required nextState payload.
  if (detail.stage === "trust_bundle") {
    return {
      verification: detail.verification,
      stage: "trust_bundle",
      reason: detail.reason,
      detail,
    };
  }

  if (detail.verification !== "VALID") {
    return {
      verification: detail.verification,
      stage: "receipt",
      reason: detail.receipt.reason,
      detail,
    };
  }

  return {
    verification: "VALID",
    stage: "receipt",
    idempotent,
    detail,
    nextState: idempotent && state ? state : {
      registry_id: options.expectedRegistryId,
      issuer_id: options.expectedIssuerId,
      registry_version: payload.registry_version as number,
      bundle_digest: bundleDigest,
      previous_bundle_digest: payload.previous_bundle_digest as string | null,
      root_key_id: bundle.root_signature.key_id,
    },
  };
}
