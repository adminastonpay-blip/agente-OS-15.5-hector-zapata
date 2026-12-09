/**
 * Independent DecisionCertificate verifier.
 *
 * This module is deliberately read-only and receives trust material through
 * an injected resolver. It never trusts a certificate's self-declared key.
 * The first compatibility profile is Ed25519 + independently verified time.
 * Existing ephemeral ECDSA/ML-DSA certificates remain INDETERMINATE.
 */
import { canonicalJson, sha256Hex } from "./hash";

export type DecisionCertificateTrustStatus = "VALID" | "INVALID" | "INDETERMINATE";

export interface DecisionCertificateTrustKey {
  issuer_id: string;
  key_id: string;
  algorithm: "Ed25519";
  public_key_raw_b64url: string;
  status: "active" | "retired" | "revoked";
  valid_from: string;
  valid_until: string | null;
  revoked_at: string | null;
  compromise_effective_at: string | null;
}

export interface DecisionCertificateTrustedTimestamp {
  verified: true;
  timestamp: string;
  certificate_digest: string;
  source: string;
}

export interface DecisionCertificateTrustResolver {
  getPublicKey(issuerId: string, keyId: string): Promise<DecisionCertificateTrustKey | null>;
  getTrustedTimestamp(certificate: Record<string, unknown>): Promise<DecisionCertificateTrustedTimestamp | null>;
}

export interface DecisionCertificateTrustResult {
  verification: DecisionCertificateTrustStatus;
  decision_id: string;
  signature_valid: boolean | null;
  key_status: DecisionCertificateTrustKey["status"] | "unknown";
  reason:
    | "verified"
    | "certificate_malformed"
    | "legacy_certificate"
    | "key_id_missing"
    | "issuer_id_missing"
    | "unsupported_signature_algorithm"
    | "unsupported_crypto_profile"
    | "key_registry_unavailable"
    | "key_unknown"
    | "key_record_invalid"
    | "timestamp_unavailable"
    | "timestamp_invalid"
    | "tenant_mismatch"
    | "key_not_valid_at_timestamp"
    | "key_revoked_before_timestamp"
    | "key_revocation_time_ambiguous"
    | "signature_invalid"
    | "verification_dependency_unavailable";
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const DIGEST = /^[a-f0-9]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function decodeBase64(value: string): Uint8Array {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new TypeError("invalid_signature_encoding");
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function decodeBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) throw new TypeError("invalid_public_key_encoding");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=");
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function makeResult(
  decisionId: string,
  verification: DecisionCertificateTrustStatus,
  reason: DecisionCertificateTrustResult["reason"],
  keyStatus: DecisionCertificateTrustResult["key_status"] = "unknown",
  signatureValid: boolean | null = null,
): DecisionCertificateTrustResult {
  return {
    verification,
    decision_id: decisionId,
    signature_valid: signatureValid,
    key_status: keyStatus,
    reason,
  };
}

function validKeyRecord(key: DecisionCertificateTrustKey, issuerId: string, keyId: string): boolean {
  return key.issuer_id === issuerId && key.key_id === keyId &&
    key.algorithm === "Ed25519" &&
    ["active", "retired", "revoked"].includes(key.status) &&
    typeof key.public_key_raw_b64url === "string" &&
    typeof key.valid_from === "string" && Number.isFinite(Date.parse(key.valid_from)) &&
    (key.valid_until === null || (typeof key.valid_until === "string" && Number.isFinite(Date.parse(key.valid_until)))) &&
    (key.revoked_at === null || (typeof key.revoked_at === "string" && Number.isFinite(Date.parse(key.revoked_at)))) &&
    (key.compromise_effective_at === null ||
      (typeof key.compromise_effective_at === "string" && Number.isFinite(Date.parse(key.compromise_effective_at))));
}

/**
 * Verify a complete DecisionCertificate against independently resolved trust.
 * expectedTenant is optional for offline tooling; callers serving tenant APIs
 * MUST supply it. No VALID verdict is possible without a key and trusted time.
 */
export async function verifyDecisionCertificate(
  certificate: unknown,
  resolver: DecisionCertificateTrustResolver,
  expectedTenant?: string,
): Promise<DecisionCertificateTrustResult> {
  if (!isRecord(certificate) ||
      typeof certificate.decision_id !== "string" || !ID.test(certificate.decision_id) ||
      typeof certificate.tenant !== "string" || !certificate.tenant ||
      typeof certificate.actor !== "string" || !certificate.actor ||
      typeof certificate.issued_at !== "number" || !Number.isFinite(certificate.issued_at)) {
    const id = isRecord(certificate) && typeof certificate.decision_id === "string" ? certificate.decision_id : "";
    return makeResult(id, "INVALID", "certificate_malformed");
  }

  const decisionId = certificate.decision_id;
  if (typeof certificate.signature !== "string" || !certificate.signature ||
      typeof certificate.sig_alg !== "string" || !certificate.sig_alg) {
    return makeResult(decisionId, "INDETERMINATE", "legacy_certificate");
  }
  if (expectedTenant !== undefined && certificate.tenant !== expectedTenant) {
    return makeResult(decisionId, "INDETERMINATE", "tenant_mismatch");
  }
  if (typeof certificate.issuer_id !== "string" || !ID.test(certificate.issuer_id)) {
    return makeResult(decisionId, "INDETERMINATE", "issuer_id_missing");
  }
  if (typeof certificate.key_id !== "string" || !ID.test(certificate.key_id)) {
    return makeResult(decisionId, "INDETERMINATE", "key_id_missing");
  }
  if (certificate.sig_alg !== "Ed25519") {
    return makeResult(decisionId, "INDETERMINATE", "unsupported_signature_algorithm");
  }
  if (certificate.crypto_profile !== undefined && certificate.crypto_profile !== "DC-1") {
    return makeResult(decisionId, "INDETERMINATE", "unsupported_crypto_profile");
  }
  if (certificate.crypto_profile === "DC-1" && certificate.certificate_version !== "1.0") {
    return makeResult(decisionId, "INVALID", "certificate_malformed");
  }

  let key: DecisionCertificateTrustKey | null;
  try {
    key = await resolver.getPublicKey(certificate.issuer_id, certificate.key_id);
  } catch {
    return makeResult(decisionId, "INDETERMINATE", "key_registry_unavailable");
  }
  if (!key) return makeResult(decisionId, "INDETERMINATE", "key_unknown");
  if (!validKeyRecord(key, certificate.issuer_id, certificate.key_id)) {
    return makeResult(decisionId, "INDETERMINATE", "key_record_invalid", key.status);
  }

  let timestamp: DecisionCertificateTrustedTimestamp | null;
  try {
    timestamp = await resolver.getTrustedTimestamp(certificate);
  } catch {
    return makeResult(decisionId, "INDETERMINATE", "timestamp_unavailable", key.status);
  }
  if (!timestamp) {
    return makeResult(decisionId, "INDETERMINATE", "timestamp_unavailable", key.status);
  }

  const timestampMs = Date.parse(timestamp.timestamp);
  const issuedAtMs = certificate.issued_at;
  const validFromMs = Date.parse(key.valid_from);
  const validUntilMs = key.valid_until === null ? Number.POSITIVE_INFINITY : Date.parse(key.valid_until);
  let certificateDigest: string;
  try {
    certificateDigest = await sha256Hex(canonicalJson(certificate));
  } catch {
    return makeResult(decisionId, "INVALID", "certificate_malformed", key.status);
  }
  if (timestamp.verified !== true || typeof timestamp.source !== "string" || !timestamp.source ||
      timestamp.certificate_digest !== certificateDigest ||
      !DIGEST.test(timestamp.certificate_digest) ||
      !Number.isFinite(timestampMs) || timestampMs < issuedAtMs) {
    return makeResult(decisionId, "INVALID", "timestamp_invalid", key.status);
  }

  if (timestampMs < validFromMs || timestampMs > validUntilMs) {
    return makeResult(decisionId, "INVALID", "key_not_valid_at_timestamp", key.status);
  }
  if (key.status === "revoked" && key.revoked_at === null) {
    return makeResult(decisionId, "INDETERMINATE", "key_revocation_time_ambiguous", key.status);
  }
  if (key.revoked_at !== null && timestampMs >= Date.parse(key.revoked_at)) {
    return makeResult(decisionId, "INVALID", "key_revoked_before_timestamp", key.status);
  }
  if (key.compromise_effective_at !== null && timestampMs >= Date.parse(key.compromise_effective_at)) {
    return makeResult(decisionId, "INVALID", "key_revoked_before_timestamp", key.status);
  }
  if (key.status === "retired" && key.valid_until === null) {
    return makeResult(decisionId, "INDETERMINATE", "key_not_valid_at_timestamp", key.status);
  }

  try {
    const publicKey = await crypto.subtle.importKey(
      "raw",
      decodeBase64Url(key.public_key_raw_b64url),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    const { signature: _signature, ...signedFields } = certificate;
    const signatureBytes = decodeBase64(certificate.signature);
    if (signatureBytes.byteLength !== 64) {
      return makeResult(decisionId, "INVALID", "signature_invalid", key.status, false);
    }
    const canonicalBytes = new TextEncoder().encode(canonicalJson(signedFields));
    const signingBytes = certificate.crypto_profile === "DC-1"
      ? new Uint8Array([
          ...new TextEncoder().encode("ASTON:DecisionCertificate:DC-1\\0"),
          ...canonicalBytes,
        ])
      : canonicalBytes;
    const valid = await crypto.subtle.verify(
      { name: "Ed25519" },
      publicKey,
      signatureBytes,
      signingBytes,
    );
    if (!valid) return makeResult(decisionId, "INVALID", "signature_invalid", key.status, false);
    return makeResult(decisionId, "VALID", "verified", key.status, true);
  } catch {
    return makeResult(decisionId, "INDETERMINATE", "verification_dependency_unavailable", key.status);
  }
}
