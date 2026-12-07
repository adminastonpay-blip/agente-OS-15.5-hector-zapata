import test from "node:test";
import assert from "node:assert/strict";
import { paymentRequiredResponse, paymentSatisfied } from "../src/economy/x402.ts";

const env = {
  API_KEY: "admin-secret-for-test",
  SENSOR_API_KEY: "sensor-secret-for-test",
  PAYMENT_API_KEY: "payment-secret-for-test",
} as any;

function request(headers: Record<string, string> = {}) {
  return new Request("https://aston.example/v1/factory/run", { headers });
}

test("privileged API_KEY Bearer no longer satisfies x402 payment", () => {
  assert.deepEqual(
    paymentSatisfied(request({ Authorization: `Bearer ${env.API_KEY}` }), env),
    { paid: false, method: "none" }
  );
});

test("dedicated X-Payment-Key satisfies payment without becoming an identity", () => {
  assert.deepEqual(
    paymentSatisfied(request({ "X-Payment-Key": env.PAYMENT_API_KEY }), env),
    { paid: true, method: "payment-api-key" }
  );
});

test("Authorization Bearer PAYMENT_API_KEY is not accepted as payment", () => {
  assert.deepEqual(
    paymentSatisfied(request({ Authorization: `Bearer ${env.PAYMENT_API_KEY}` }), env),
    { paid: false, method: "none" }
  );
});

test("payment credential equal to API_KEY fails closed", () => {
  const misconfigured = { ...env, PAYMENT_API_KEY: env.API_KEY };
  assert.deepEqual(
    paymentSatisfied(request({ "X-Payment-Key": env.API_KEY }), misconfigured),
    { paid: false, method: "none" }
  );
});

test("payment credential equal to SENSOR_API_KEY fails closed", () => {
  const misconfigured = { ...env, PAYMENT_API_KEY: env.SENSOR_API_KEY };
  assert.deepEqual(
    paymentSatisfied(request({ "X-Payment-Key": env.SENSOR_API_KEY }), misconfigured),
    { paid: false, method: "none" }
  );
});

test("x402 proof and explicit free discovery tier retain their behavior", () => {
  assert.deepEqual(
    paymentSatisfied(request({ "X-Payment": "demo-proof-token" }), env),
    { paid: true, method: "x402-proof" }
  );
  assert.deepEqual(
    paymentSatisfied(request({ "X-Aston-Free": "1" }), env),
    { paid: true, method: "free-tier" }
  );
});

test("402 response advertises only the dedicated payment header, never API_KEY", async () => {
  const response = paymentRequiredResponse({
    amount_usdc: "0.001",
    asset: "USDC",
    network: "edge-ledger",
    pay_to: "wallet-test",
    tool_id: "tool-test",
    nonce: "nonce-test",
    expires_at: 123,
  }, {});
  const body = await response.json() as any;
  assert.equal(response.status, 402);
  assert.equal(body.how.or_payment_key, "X-Payment-Key: <PAYMENT_API_KEY>");
  assert.equal("or_api_key" in body.how, false);
});
