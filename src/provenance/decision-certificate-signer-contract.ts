/**
 * Compatibility-first contract for durable DecisionCertificate signing.
 *
 * This module is intentionally not wired into issueCertificate or Worker Env.
 * Implementations must be selected and configured in a separately reviewed step.
 */
export type DecisionCertificateSignatureAlgorithm = "Ed25519";

export interface DecisionCertificateSignerDescriptor {
  /** Stable, operator-provisioned issuer identity; never derived from a request. */
  issuer_id: string;
  /** Stable key identifier, unique within issuer_id. */
  key_id: string;
  algorithm: DecisionCertificateSignatureAlgorithm;
}

export interface DecisionCertificateSigner extends DecisionCertificateSignerDescriptor {
  sign(canonicalPayload: Uint8Array): Promise<Uint8Array>;
}

export interface IssuerScopedDecisionCertificateTrustResolver {
  getPublicKey(
    issuerId: string,
    keyId: string,
  ): Promise<{
    issuer_id: string;
    key_id: string;
    algorithm: DecisionCertificateSignatureAlgorithm;
    public_key_raw_b64url: string;
    status: "active" | "retired" | "revoked";
    valid_from: string;
    valid_until: string | null;
    revoked_at: string | null;
    compromise_effective_at: string | null;
  } | null>;
}

export interface DecisionCertificateTimestampEvidence {
  verified: true;
  certificate_digest: string;
  timestamp: string;
  source: string;
}

export interface DecisionCertificateTimestampVerifier {
  /** Verifies an externally anchored digest; does not trust issued_at by itself. */
  verifyCertificateDigest(
    certificateDigest: string,
    claimedIssuedAtMs: number,
  ): Promise<DecisionCertificateTimestampEvidence | null>;
}

const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

/** Runtime guard for metadata returned by a configured signer. */
export function assertDecisionCertificateSignerDescriptor(
  value: unknown,
): asserts value is DecisionCertificateSignerDescriptor {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("decision_certificate_signer_descriptor_invalid");
  }
  const descriptor = value as Record<string, unknown>;
  if (Object.keys(descriptor).some((key) => !["issuer_id", "key_id", "algorithm", "sign"].includes(key)) ||
      typeof descriptor.issuer_id !== "string" || !IDENTIFIER.test(descriptor.issuer_id) ||
      typeof descriptor.key_id !== "string" || !IDENTIFIER.test(descriptor.key_id) ||
      descriptor.algorithm !== "Ed25519") {
    throw new TypeError("decision_certificate_signer_descriptor_invalid");
  }
  if ("sign" in descriptor && typeof descriptor.sign !== "function") {
    throw new TypeError("decision_certificate_signer_method_invalid");
  }
}
