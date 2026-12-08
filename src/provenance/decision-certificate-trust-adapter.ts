/**
 * Compatibility adapter between the operator-scoped trust contracts and the
 * independent DecisionCertificate verifier.
 *
 * This module performs no network access, key provisioning, signing, storage,
 * or deployment. Concrete registry/timestamp implementations are injected by
 * a separately reviewed runtime composition. Missing or inconsistent timestamp
 * evidence is returned as unavailable so the verifier fails closed.
 */
import {
  canonicalJson,
  sha256Hex,
} from "./hash";
import type {
  DecisionCertificateTrustResolver,
  DecisionCertificateTrustKey,
  DecisionCertificateTrustedTimestamp,
} from "./decision-certificate-verifier";
import type {
  IssuerScopedDecisionCertificateTrustResolver,
  DecisionCertificateTimestampVerifier,
} from "./decision-certificate-signer-contract";

export interface DecisionCertificateTrustDependencies {
  keyResolver: IssuerScopedDecisionCertificateTrustResolver;
  timestampVerifier: DecisionCertificateTimestampVerifier;
}

/**
 * Adapt the issuer-scoped registry and independent timestamp verifier to the
 * read-only verifier contract. The issuer ID is always forwarded together with
 * key ID; certificate self-claims are never used as trusted key material.
 */
export function createDecisionCertificateTrustResolver(
  dependencies: DecisionCertificateTrustDependencies,
): DecisionCertificateTrustResolver {
  return {
    async getPublicKey(issuerId: string, keyId: string): Promise<DecisionCertificateTrustKey | null> {
      return dependencies.keyResolver.getPublicKey(issuerId, keyId);
    },

    async getTrustedTimestamp(
      certificate: Record<string, unknown>,
    ): Promise<DecisionCertificateTrustedTimestamp | null> {
      if (typeof certificate.issued_at !== "number" || !Number.isFinite(certificate.issued_at)) {
        return null;
      }

      let digest: string;
      try {
        digest = await sha256Hex(canonicalJson(certificate));
      } catch {
        return null;
      }

      let evidence;
      try {
        evidence = await dependencies.timestampVerifier.verifyCertificateDigest(
          digest,
          certificate.issued_at,
        );
      } catch {
        return null;
      }
      if (
        !evidence ||
        evidence.verified !== true ||
        evidence.certificate_digest !== digest ||
        typeof evidence.timestamp !== "string" ||
        !Number.isFinite(Date.parse(evidence.timestamp)) ||
        typeof evidence.source !== "string" ||
        evidence.source.length === 0
      ) {
        return null;
      }

      return {
        verified: true,
        certificate_digest: digest,
        timestamp: evidence.timestamp,
        source: evidence.source,
      };
    },
  };
}
