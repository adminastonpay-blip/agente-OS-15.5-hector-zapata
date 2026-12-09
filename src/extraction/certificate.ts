/**
 * Extraction certificate — fail-closed signing boundary.
 *
 * The previous implementation generated an ephemeral ML-DSA key and discarded
 * it, then downgraded to HMAC-SHA256. Neither result is a durable,
 * independently verifiable certificate. Issuance remains blocked until a
 * durable ML-DSA signer, pinned public-key verification, issuer/key identity,
 * and canonical domain-separated payload contract are implemented.
 */
import type { Env } from "../types";
import type { ExtractionCertificate, ExtractedField } from "./types";

export class ExtractionCertificateSigningError extends Error {
  readonly code = "EXTRACTION_CERTIFICATE_SIGNER_NOT_CONFIGURED";

  constructor() {
    super("EXTRACTION_CERTIFICATE_SIGNER_NOT_CONFIGURED");
    this.name = "ExtractionCertificateSigningError";
  }
}

/**
 * Preflight gate. Must run before creating or marking an extraction object
 * as certified so a missing signer cannot leave a false certified artifact.
 *
 * Keep the return type void (rather than never) so TypeScript does not mark
 * the remainder of the workflow entrypoint as unreachable.
 */
export function assertExtractionCertificateSigningReady(_env?: Env): void {
  throw new ExtractionCertificateSigningError();
}

export async function buildAndSignCertificate(
  env: Env,
  opts: {
    fields: ExtractedField[];
    inputHash: string;
    actor: string;
    tenant: string;
    documentId?: string;
    schemaVersion?: string;
    objectId?: string;
  }
): Promise<ExtractionCertificate> {
  // No ephemeral key generation, shared-secret MAC, or algorithm downgrade.
  assertExtractionCertificateSigningReady(env);
  throw new ExtractionCertificateSigningError();
}
