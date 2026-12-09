import test from "node:test";
import assert from "node:assert/strict";
import {
  assertExtractionCertificateSigningReady,
  buildAndSignCertificate,
  ExtractionCertificateSigningError,
} from "../src/extraction/certificate.ts";

test("Q0.3: extraction certificate signing fails closed without a durable signer", () => {
  assert.throws(
    () => assertExtractionCertificateSigningReady({}),
    (error: unknown) =>
      error instanceof ExtractionCertificateSigningError &&
      error.code === "EXTRACTION_CERTIFICATE_SIGNER_NOT_CONFIGURED",
  );
});

test("Q0.3: certificate issuance cannot use ephemeral ML-DSA or HMAC fallback", async () => {
  await assert.rejects(
    buildAndSignCertificate({} as never, {
      fields: [],
      inputHash: "a".repeat(64),
      actor: "test-actor",
      tenant: "tenant-test",
    }),
    (error: unknown) =>
      error instanceof ExtractionCertificateSigningError &&
      error.code === "EXTRACTION_CERTIFICATE_SIGNER_NOT_CONFIGURED",
  );
});
