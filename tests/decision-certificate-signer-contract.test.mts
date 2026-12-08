import test from "node:test";
import assert from "node:assert/strict";
import { assertDecisionCertificateSignerDescriptor } from "../src/provenance/decision-certificate-signer-contract";

test("accepts a stable issuer-scoped Ed25519 signer descriptor", () => {
  assert.doesNotThrow(() => assertDecisionCertificateSignerDescriptor({
    issuer_id: "aston-prod-issuer-v1",
    key_id: "decision-cert-ed25519-2026-01",
    algorithm: "Ed25519",
    sign: async () => new Uint8Array(64),
  }));
});

test("rejects missing or malformed issuer identity", () => {
  for (const issuer_id of ["", "../issuer", "issuer with spaces", null]) {
    assert.throws(() => assertDecisionCertificateSignerDescriptor({
      issuer_id, key_id: "key-1", algorithm: "Ed25519",
    }));
  }
});

test("rejects missing key id and unsupported algorithms", () => {
  assert.throws(() => assertDecisionCertificateSignerDescriptor({
    issuer_id: "issuer-1", key_id: "", algorithm: "Ed25519",
  }));
  assert.throws(() => assertDecisionCertificateSignerDescriptor({
    issuer_id: "issuer-1", key_id: "key-1", algorithm: "ML-DSA-65",
  }));
});

test("rejects unexpected descriptor fields to prevent ambiguous metadata", () => {
  assert.throws(() => assertDecisionCertificateSignerDescriptor({
    issuer_id: "issuer-1", key_id: "key-1", algorithm: "Ed25519", private_key: "never",
  }));
});

test("rejects a non-callable sign member", () => {
  assert.throws(() => assertDecisionCertificateSignerDescriptor({
    issuer_id: "issuer-1", key_id: "key-1", algorithm: "Ed25519", sign: "no",
  }));
});
