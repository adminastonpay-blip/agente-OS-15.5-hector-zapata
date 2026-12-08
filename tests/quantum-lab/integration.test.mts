import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

const root = process.cwd();
let worker: ChildProcess | undefined;
let baseUrl = "";
let logs = "";

async function unusedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => server.listen(0, "127.0.0.1", (error) => error ? reject(error) : resolve()));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const port = address.port;
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

before(async () => {
  const port = await unusedPort();
  baseUrl = `http://127.0.0.1:${port}`;
  const wranglerBin = `${root}/node_modules/wrangler/bin/wrangler.js`;
  worker = spawn(process.execPath, [
    wranglerBin, "dev", "--local", "--config", "wrangler.quantum-lab.toml",
    "--ip", "127.0.0.1", "--port", String(port), "--inspector-port", "0",
  ], {
    cwd: root,
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  worker.stdout?.on("data", (chunk) => { logs += String(chunk); });
  worker.stderr?.on("data", (chunk) => { logs += String(chunk); });

  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (worker.exitCode !== null && worker.exitCode !== undefined) {
      throw new Error(`PQC lab Worker exited (${worker.exitCode}):\n${logs}`);
    }
    try {
      const response = await fetch(baseUrl + "/health");
      if (response.ok) return;
    } catch {
      // Wrangler is still starting.
    }
    await delay(500);
  }
  throw new Error(`PQC lab Worker startup timeout:\n${logs}`);
}, { timeout: 100_000 });

after(async () => {
  if (worker && worker.exitCode === null) worker.kill("SIGTERM");
});

test("isolated workerd supports strict ML-DSA-65 and ML-KEM-768 proof without fallback", async () => {
  const response = await fetch(baseUrl + "/self-test", { method: "POST" });
  const result = await response.json() as {
    ok: boolean;
    profiles: { signature: string; keyEstablishment: string };
    checks: Record<string, boolean>;
    classicalFallbackUsed: boolean;
    scope: string;
  };
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.equal(result.ok, true);
  assert.equal(result.profiles.signature, "aston.sig.ml-dsa-65.v1");
  assert.equal(result.profiles.keyEstablishment, "aston.kem.ml-kem-768.v1");
  assert.equal(result.checks.mlDsaValidSignature, true);
  assert.equal(result.checks.mlDsaTamperedMessageRejected, true);
  assert.equal(result.checks.mlDsaAlteredSignatureRejected, true);
  assert.equal(result.checks.mlKemRoundTrip, true);
  assert.equal(result.checks.mlKemAlteredCiphertextDoesNotRecoverOriginalSecret, true);
  assert.equal(result.checks.classicalFallbackUsed, false);
  assert.equal(result.classicalFallbackUsed, false);
  assert.equal(result.scope, "isolated-local-test-only");
});
