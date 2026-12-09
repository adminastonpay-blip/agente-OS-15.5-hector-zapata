import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  AwsKmsMlDsa65AdapterError,
  createAwsKmsMlDsa65Signer,
  type AwsKmsMlDsa65Api,
} from "../src/crypto/aws-kms-ml-dsa65-signer.ts";

if (!globalThis.crypto) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto });
}

const arn = "arn:aws:kms:sa-east-1:123456789012:key/12345678-1234-1234-1234-123456789012";
const publicKey = new Uint8Array([48, 1, 2, 3, 4]);
const signature = new Uint8Array(3309);

function fakeKms(overrides: Partial<AwsKmsMlDsa65Api> = {}) {
  const calls: Array<{ operation: string; input: unknown }> = [];
  const api: AwsKmsMlDsa65Api = {
    async describeKey(input) {
      calls.push({ operation: "describeKey", input });
      return { KeyMetadata: {
        Arn: arn, KeySpec: "ML_DSA_65", KeyUsage: "SIGN_VERIFY",
        KeyState: "Enabled", SigningAlgorithms: ["ML_DSA_SHAKE_256"],
      } };
    },
    async getPublicKey(input) {
      calls.push({ operation: "getPublicKey", input });
      return {
        KeyId: arn, KeySpec: "ML_DSA_65", KeyUsage: "SIGN_VERIFY",
        SigningAlgorithms: ["ML_DSA_SHAKE_256"], PublicKey: publicKey,
      };
    },
    async sign(input) {
      calls.push({ operation: "sign", input });
      return { KeyId: arn, SigningAlgorithm: "ML_DSA_SHAKE_256", Signature: signature };
    },
    ...overrides,
  };
  return { api, calls };
}

const config = {
  key_arn: arn,
  issuer_id: "aston-global-issuer",
  key_id: "aston-ml-dsa65-generation-001",
};

test("Q0.4: initializes only an enabled ML_DSA_65 SIGN_VERIFY key and pins public metadata", async () => {
  const { api, calls } = fakeKms();
  const signer = await createAwsKmsMlDsa65Signer(api, config);
  assert.equal(signer.descriptor.algorithm, "ML-DSA-65");
  assert.equal(signer.descriptor.key_spec, "ML_DSA_65");
  assert.equal(signer.descriptor.signing_algorithm, "ML_DSA_SHAKE_256");
  assert.equal(signer.descriptor.issuer_id, config.issuer_id);
  assert.equal(signer.descriptor.key_id, config.key_id);
  assert.equal(calls.length, 2);
});

test("Q0.4: rejects non-ARN references before calling KMS", async () => {
  const { api, calls } = fakeKms();
  await assert.rejects(
    createAwsKmsMlDsa65Signer(api, { ...config, key_arn: "alias/aston" }),
    (error: unknown) => error instanceof AwsKmsMlDsa65AdapterError &&
      error.code === "KMS_KEY_REFERENCE_INVALID",
  );
  assert.equal(calls.length, 0);
});

test("Q0.4: rejects disabled, wrong-spec, wrong-usage, or mismatched KMS keys", async () => {
  for (const change of [
    { KeyState: "Disabled" },
    { KeySpec: "ECC_NIST_P256" },
    { KeyUsage: "ENCRYPT_DECRYPT" },
  ]) {
    const { api } = fakeKms({
      async describeKey() {
        return { KeyMetadata: {
          Arn: arn, KeySpec: "ML_DSA_65", KeyUsage: "SIGN_VERIFY",
          KeyState: "Enabled", SigningAlgorithms: ["ML_DSA_SHAKE_256"],
          ...change,
        } };
      },
    });
    await assert.rejects(createAwsKmsMlDsa65Signer(api, config));
  }
});

test("Q0.4: signs exact RAW bytes with the pinned KMS key and algorithm", async () => {
  const { api, calls } = fakeKms();
  const signer = await createAwsKmsMlDsa65Signer(api, config);
  const payload = new Uint8Array([1, 2, 3, 4]);
  const result = await signer.signRaw(payload);
  assert.equal(result.byteLength, 3309);
  const call = calls.find((item) => item.operation === "sign");
  assert.deepEqual(call?.input, {
    KeyId: arn, Message: payload, MessageType: "RAW",
    SigningAlgorithm: "ML_DSA_SHAKE_256",
  });
});

test("Q0.4: rejects empty and oversized RAW payloads without calling KMS", async () => {
  const { api, calls } = fakeKms();
  const signer = await createAwsKmsMlDsa65Signer(api, config);
  await assert.rejects(signer.signRaw(new Uint8Array(0)));
  await assert.rejects(signer.signRaw(new Uint8Array(4097)));
  assert.equal(calls.filter((item) => item.operation === "sign").length, 0);
});

test("Q0.4: rejects wrong-key, wrong-algorithm, and malformed signature responses", async () => {
  const variants = [
    { KeyId: "arn:wrong", SigningAlgorithm: "ML_DSA_SHAKE_256", Signature: signature },
    { KeyId: arn, SigningAlgorithm: "ECDSA_SHA_256", Signature: signature },
    { KeyId: arn, SigningAlgorithm: "ML_DSA_SHAKE_256", Signature: new Uint8Array(3308) },
  ];
  for (const variant of variants) {
    const { api } = fakeKms({
      async sign() { return variant; },
    });
    const signer = await createAwsKmsMlDsa65Signer(api, config);
    await assert.rejects(
      signer.signRaw(new Uint8Array([1])),
      (error: unknown) => error instanceof AwsKmsMlDsa65AdapterError &&
        error.code === "KMS_SIGN_RESPONSE_INVALID",
    );
  }
});

test("Q0.4: never returns or accepts private key material in the signer descriptor", async () => {
  const { api } = fakeKms();
  const signer = await createAwsKmsMlDsa65Signer(api, config);
  assert.equal("private_key" in signer.descriptor, false);
  assert.equal("secret" in signer.descriptor, false);
});
