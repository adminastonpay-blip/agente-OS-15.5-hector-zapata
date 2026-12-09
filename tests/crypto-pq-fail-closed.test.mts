import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { CryptoError, generateAgentIdentity, signAction } from "../src/crypto/pq.ts";

if (!globalThis.crypto) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto });
}

test("Q0.1: ML-DSA key-generation failure rejects without attempting ECDSA", async () => {
  const originalGenerateKey = crypto.subtle.generateKey.bind(crypto.subtle);
  const attemptedAlgorithms: unknown[] = [];

  try {
    crypto.subtle.generateKey = (async (algorithm: unknown) => {
      attemptedAlgorithms.push(algorithm);
      throw new Error("simulated ML-DSA provider failure");
    }) as typeof crypto.subtle.generateKey;

    await assert.rejects(
      generateAgentIdentity(),
      (error: unknown) => {
        assert.ok(error instanceof CryptoError);
        assert.equal(error.code, "ML_DSA_KEY_GENERATION_FAILED");
        assert.match(error.message, /classical fallback is prohibited/);
        return true;
      }
    );

    assert.deepEqual(attemptedAlgorithms, ["ML-DSA-65"]);
    assert.equal(
      attemptedAlgorithms.some((algorithm: any) => algorithm?.name === "ECDSA"),
      false
    );
  } finally {
    crypto.subtle.generateKey = originalGenerateKey;
  }
});

test("Q0.1: ML-DSA signing failure rejects without attempting ECDSA", async () => {
  const originalSign = crypto.subtle.sign.bind(crypto.subtle);
  const attemptedAlgorithms: unknown[] = [];

  try {
    crypto.subtle.sign = (async (algorithm: unknown) => {
      attemptedAlgorithms.push(algorithm);
      throw new Error("simulated ML-DSA signing failure");
    }) as typeof crypto.subtle.sign;

    await assert.rejects(
      signAction({} as CryptoKey, "test-payload"),
      (error: unknown) => {
        assert.ok(error instanceof CryptoError);
        assert.equal(error.code, "ML_DSA_SIGNING_FAILED");
        assert.match(error.message, /classical fallback is prohibited/);
        return true;
      }
    );

    assert.deepEqual(attemptedAlgorithms, ["ML-DSA-65"]);
    assert.equal(
      attemptedAlgorithms.some((algorithm: any) => algorithm?.name === "ECDSA"),
      false
    );
  } finally {
    crypto.subtle.sign = originalSign;
  }
});
