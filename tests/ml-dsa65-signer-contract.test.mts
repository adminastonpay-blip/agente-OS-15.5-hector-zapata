import test from "node:test";
import assert from "node:assert/strict";
import {
  ASTON_ML_DSA_65_PROFILE,
  assertAwsKmsMlDsa65Descriptor,
  assertAwsKmsRawPayload,
  assertMlDsa65Signature,
  ML_DSA_65_SIGNATURE_BYTES,
} from "../src/crypto/ml-dsa65-signer-contract.ts";

const descriptor = {
  profile_id: ASTON_ML_DSA_65_PROFILE,
  algorithm: "ML-DSA-65",
  key_spec: "ML_DSA_65",
  signing_algorithm: "ML_DSA_SHAKE_256",
  message_type: "RAW",
  issuer_id: "aston-global-issuer",
  key_id: "aston-key-2026-01",
  provider_key_ref: "arn:aws:kms:sa-east-1:123456789012:key/12345678-1234-1234-1234-123456789012",
  public_key_spki_der_b64: "AQID",
  public_key_fingerprint_sha256: "a".repeat(64),
};

test("Q0.4: accepts only the exact durable ML-DSA-65 AWS KMS descriptor", () => {
  assert.doesNotThrow(() => assertAwsKmsMlDsa65Descriptor(descriptor));
});

test("Q0.4: rejects algorithm downgrade and profile substitution", () => {
  assert.throws(() => assertAwsKmsMlDsa65Descriptor({ ...descriptor, algorithm: "Ed25519" }));
  assert.throws(() => assertAwsKmsMlDsa65Descriptor({ ...descriptor, profile_id: "other-profile" }));
  assert.throws(() => assertAwsKmsMlDsa65Descriptor({ ...descriptor, signing_algorithm: "ECDSA_SHA_256" }));
});

test("Q0.4: rejects private material and unknown provider metadata fields", () => {
  assert.throws(() => assertAwsKmsMlDsa65Descriptor({ ...descriptor, private_key: "must-never-appear" }));
  assert.throws(() => assertAwsKmsMlDsa65Descriptor({ ...descriptor, secret: "must-never-appear" }));
});

test("Q0.4: rejects malformed issuer, key reference, public key, and fingerprint", () => {
  assert.throws(() => assertAwsKmsMlDsa65Descriptor({ ...descriptor, issuer_id: "../tenant" }));
  assert.throws(() => assertAwsKmsMlDsa65Descriptor({ ...descriptor, provider_key_ref: "key-id-only" }));
  assert.throws(() => assertAwsKmsMlDsa65Descriptor({ ...descriptor, public_key_spki_der_b64: "not base64!" }));
  assert.throws(() => assertAwsKmsMlDsa65Descriptor({ ...descriptor, public_key_fingerprint_sha256: "xyz" }));
});

test("Q0.4: RAW signing accepts 1 through 4096 exact bytes", () => {
  assert.doesNotThrow(() => assertAwsKmsRawPayload(new Uint8Array([1])));
  assert.doesNotThrow(() => assertAwsKmsRawPayload(new Uint8Array(4096)));
});

test("Q0.4: RAW signing rejects empty or over-limit payloads; no implicit EXTERNAL_MU", () => {
  assert.throws(() => assertAwsKmsRawPayload(new Uint8Array(0)));
  assert.throws(() => assertAwsKmsRawPayload(new Uint8Array(4097)));
});

test("Q0.4: accepts only the standardized 3309-byte ML-DSA-65 signature", () => {
  assert.equal(ML_DSA_65_SIGNATURE_BYTES, 3309);
  assert.doesNotThrow(() => assertMlDsa65Signature(new Uint8Array(3309)));
  assert.throws(() => assertMlDsa65Signature(new Uint8Array(3308)));
  assert.throws(() => assertMlDsa65Signature(new Uint8Array(3310)));
});
