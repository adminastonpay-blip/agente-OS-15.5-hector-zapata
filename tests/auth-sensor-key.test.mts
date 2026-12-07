import test from "node:test";
import assert from "node:assert/strict";
import { authenticate } from "../src/auth.ts";

const env = {
  API_KEY: "admin-credential-for-tests",
  SENSOR_API_KEY: "dedicated-sensor-credential-for-tests",
} as any;

test("accepts the dedicated sensor credential with sensor-only privileges", async () => {
  const req = new Request("https://aston.example/v1/sensors/heartbeat", {
    headers: { "X-Sensor-Key": env.SENSOR_API_KEY },
  });
  const identity = await authenticate(req, env);
  assert.equal(identity?.method, "sensor");
  assert.deepEqual(identity?.roles, ["sensor"]);
  assert.equal(identity?.tenant, "ops");
});

test("rejects the administrative credential on the sensor header once a dedicated key is configured", async () => {
  const req = new Request("https://aston.example/v1/sensors/heartbeat", {
    headers: { "X-Sensor-Key": env.API_KEY },
  });
  assert.equal(await authenticate(req, env), null);
});

test("keeps legacy sensor authentication during rollout when no dedicated key is configured", async () => {
  const legacyEnv = { API_KEY: "legacy-credential-for-tests" } as any;
  const req = new Request("https://aston.example/v1/sensors/heartbeat", {
    headers: { "X-Sensor-Key": legacyEnv.API_KEY },
  });
  const identity = await authenticate(req, legacyEnv);
  assert.equal(identity?.method, "sensor");
  assert.deepEqual(identity?.roles, ["sensor"]);
});

test("does not let the dedicated sensor credential authenticate as an administrator", async () => {
  const req = new Request("https://aston.example/private", {
    headers: { Authorization: `Bearer ${env.SENSOR_API_KEY}` },
  });
  assert.equal(await authenticate(req, env), null);
});

test("keeps the administrative Bearer credential separate from sensor identity", async () => {
  const req = new Request("https://aston.example/private", {
    headers: { Authorization: `Bearer ${env.API_KEY}` },
  });
  const identity = await authenticate(req, env);
  assert.equal(identity?.method, "apikey");
  assert.deepEqual(identity?.roles, ["admin", "executor"]);
});

test("fails closed if the configured sensor secret equals the privileged API key", async () => {
  const sharedEnv = { API_KEY: "same-test-credential", SENSOR_API_KEY: "same-test-credential" } as any;
  const req = new Request("https://aston.example/v1/sensors/heartbeat", {
    headers: { "X-Sensor-Key": sharedEnv.API_KEY },
  });
  assert.equal(await authenticate(req, sharedEnv), null);
});
