import type { AupcPublicKeyRecord } from "./aupc-verifier";

export interface AupcTrustBundlePayload {
  schema: "aston.aupc.trust-bundle";
  schema_version: "1.0.0";
  registry_id: string;
  issuer_id: string;
  registry_version: number;
  issued_at: string;
  not_before: string;
  expires_at: string;
  previous_bundle_digest: string | null;
  event_log_head: string;
  event_count: number;
  keys: AupcPublicKeyRecord[];
}

export interface AupcTrustBundle {
  payload: AupcTrustBundlePayload;
  payload_digest: string;
  root_signature: {
    key_id: string;
    algorithm: "Ed25519";
    signature_encoding: "base64url";
    signature: string;
  };
}

export interface TrustBundleVerificationOptions {
  expectedRegistryId: string;
  expectedIssuerId: string;
  minimumRegistryVersion: number;
  expectedPreviousBundleDigest?: string | null;
  now?: string;
  /** Must verify using a registry root pinned out-of-band by the regulator. */
  verifyRootSignature(input: {
    keyId: string;
    message: Uint8Array;
    signature: string;
  }): Promise<boolean>;
}

export type TrustBundleVerification =
  | { verification: "VALID"; payload: AupcTrustBundlePayload }
  | { verification: "INVALID" | "INDETERMINATE"; reason: string };

const DIGEST = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const B64URL_SIGNATURE = /^[A-Za-z0-9_-]{80,100}$/;
const DOMAIN = "ASTON_AUPC_TRUST_BUNDLE_V1\n";

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** RFC 8785-style restricted canonical JSON for the bundle's JSON-only profile. */
export function canonicalizeAupcTrustBundle(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalizeAupcTrustBundle).join(",") + "]";
  }
  const record = value as Record<string, unknown>;
  return "{" + Object.keys(record).sort().map((key) =>
    JSON.stringify(key) + ":" + canonicalizeAupcTrustBundle(record[key])
  ).join(",") + "}";
}

export async function digestAupcTrustBundlePayload(payload: AupcTrustBundlePayload): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalizeAupcTrustBundle(payload));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Verifies a portable trust snapshot. Root-key discovery/pinning is deliberately
 * outside this function: the callback must use a regulator-managed root, never
 * a key supplied by this bundle or by the receipt issuer.
 */
export async function verifyAupcTrustBundle(
  input: unknown,
  options: TrustBundleVerificationOptions,
): Promise<TrustBundleVerification> {
  if (!isRecord(input) || !isRecord(input.payload) ||
      typeof input.payload_digest !== "string" || !DIGEST.test(input.payload_digest) ||
      !isRecord(input.root_signature)) {
    return { verification: "INVALID", reason: "bundle_malformed" };
  }
  const payload = input.payload as unknown as AupcTrustBundlePayload;
  const signature = input.root_signature;
  if (payload.schema !== "aston.aupc.trust-bundle" || payload.schema_version !== "1.0.0" ||
      payload.registry_id !== options.expectedRegistryId ||
      payload.issuer_id !== options.expectedIssuerId ||
      !Number.isSafeInteger(payload.registry_version) || payload.registry_version < 1 ||
      !Number.isSafeInteger(payload.event_count) || payload.event_count < payload.registry_version ||
      typeof payload.issued_at !== "string" || !Number.isFinite(Date.parse(payload.issued_at)) ||
      typeof payload.not_before !== "string" || !Number.isFinite(Date.parse(payload.not_before)) ||
      typeof payload.expires_at !== "string" || !Number.isFinite(Date.parse(payload.expires_at)) ||
      Date.parse(payload.not_before) > Date.parse(payload.expires_at) ||
      typeof payload.event_log_head !== "string" || !DIGEST.test(payload.event_log_head) ||
      !(payload.previous_bundle_digest === null ||
        (typeof payload.previous_bundle_digest === "string" && DIGEST.test(payload.previous_bundle_digest))) ||
      !Array.isArray(payload.keys) ||
      typeof signature.key_id !== "string" || !ID.test(signature.key_id) ||
      signature.algorithm !== "Ed25519" || signature.signature_encoding !== "base64url" ||
      typeof signature.signature !== "string" || !B64URL_SIGNATURE.test(signature.signature)) {
    return { verification: "INVALID", reason: "bundle_contract_invalid" };
  }
  const seen = new Set<string>();
  for (const key of payload.keys) {
    if (!isRecord(key) || typeof key.key_id !== "string" || !ID.test(key.key_id) ||
        seen.has(key.key_id) || key.algorithm !== "Ed25519" ||
        typeof key.public_key_raw_b64url !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(key.public_key_raw_b64url) ||
        !["active", "retired", "revoked"].includes(String(key.status)) ||
        typeof key.valid_from !== "string" || !Number.isFinite(Date.parse(key.valid_from)) ||
        !(key.valid_until === null || (typeof key.valid_until === "string" && Number.isFinite(Date.parse(key.valid_until)))) ||
        !(key.revoked_at === null || (typeof key.revoked_at === "string" && Number.isFinite(Date.parse(key.revoked_at)))) ||
        !(key.compromise_effective_at === null ||
          (typeof key.compromise_effective_at === "string" && Number.isFinite(Date.parse(key.compromise_effective_at))))) {
      return { verification: "INVALID", reason: "bundle_key_record_invalid" };
    }
    seen.add(key.key_id);
  }

  const now = Date.parse(options.now ?? new Date().toISOString());
  if (!Number.isFinite(now)) return { verification: "INVALID", reason: "verification_time_invalid" };
  if (payload.registry_version < options.minimumRegistryVersion) {
    return { verification: "INDETERMINATE", reason: "bundle_rollback_detected" };
  }
  if (Date.parse(payload.issued_at) > now || Date.parse(payload.issued_at) > Date.parse(payload.expires_at)) {
    return { verification: "INVALID", reason: "bundle_issue_time_invalid" };
  }
  if (now < Date.parse(payload.not_before) || now > Date.parse(payload.expires_at)) {
    return { verification: "INDETERMINATE", reason: "bundle_outside_validity_window" };
  }
  if (options.expectedPreviousBundleDigest !== undefined &&
      payload.previous_bundle_digest !== options.expectedPreviousBundleDigest) {
    return { verification: "INDETERMINATE", reason: "bundle_chain_mismatch" };
  }

  const digest = await digestAupcTrustBundlePayload(payload);
  if (digest !== input.payload_digest) {
    return { verification: "INVALID", reason: "bundle_digest_mismatch" };
  }
  const message = new TextEncoder().encode(DOMAIN + digest);
  try {
    if (!await options.verifyRootSignature({
      keyId: signature.key_id,
      message,
      signature: signature.signature,
    })) return { verification: "INVALID", reason: "bundle_root_signature_invalid" };
  } catch {
    return { verification: "INDETERMINATE", reason: "bundle_root_verifier_unavailable" };
  }
  return { verification: "VALID", payload };
}
