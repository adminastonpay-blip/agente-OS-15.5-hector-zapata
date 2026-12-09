import test from "node:test";
import assert from "node:assert/strict";
import { requirePiiHmacSecret } from "../src/pii.ts";

test("Q0.2: PII HMAC secret is mandatory", () => {
  assert.throws(() => requirePiiHmacSecret(undefined), /pii_hmac_secret_not_configured/);
  assert.throws(() => requirePiiHmacSecret(""), /pii_hmac_secret_not_configured/);
});

test("Q0.2: PII HMAC secret must contain at least 32 UTF-8 bytes", () => {
  assert.throws(() => requirePiiHmacSecret("short-secret"), /pii_hmac_secret_invalid/);
  assert.throws(() => requirePiiHmacSecret("é".repeat(15)), /pii_hmac_secret_invalid/);
});

test("Q0.2: valid operator-provisioned secret is returned unchanged", () => {
  const secret = "aston-test-secret-0123456789-abcdef";
  assert.equal(new TextEncoder().encode(secret).byteLength >= 32, true);
  assert.equal(requirePiiHmacSecret(secret), secret);
});
