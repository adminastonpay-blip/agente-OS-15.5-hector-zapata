import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { webcrypto } from "node:crypto";
import {
  canonicalizeJson,
  importEd25519PublicKey,
  sha256Hex,
  verifyAttestation,
} from "../../src/core/attestation.ts";

const root = process.cwd();
const encoder = new TextEncoder();
const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

let tempRoot = "";
let worker: ChildProcess | undefined;
let baseUrl = "";
let permitKeys: CryptoKeyPair;
let aupcKeys: CryptoKeyPair;
let aupcPublicKey: CryptoKey;
let wranglerLogs = "";

async function createKeys() {
  permitKeys = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  aupcKeys = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  aupcPublicKey = await importEd25519PublicKey(
    new Uint8Array(await webcrypto.subtle.exportKey("raw", aupcKeys.publicKey)),
  );
}

async function signPermit(options: { expired?: boolean; marker?: string; permitId?: string } = {}) {
  const now = Date.now();
  const actionEnvelope = {
    schema_version: "1.0.0",
    action_type: "INSERT_TEST_MARKER",
    adapter_id: "aston-p0-d1-local",
    target_id: "aston-p0-local",
    table: "p0_action_markers",
    marker_value: options.marker ?? `aston-p0-test-${crypto.randomUUID()}`,
  };
  const payload = {
    schema_version: "1.0.0",
    permit_id: options.permitId ?? crypto.randomUUID(),
    issuer: "ASTON_P0_TEST_ISSUER",
    key_id: "aston-p0-permit-test-key",
    issued_at: new Date(now - 1_000).toISOString(),
    expires_at: new Date(options.expired ? now - 1_000 : now + 60_000).toISOString(),
    tenant_id: "tenant-p0-test",
    actor_id: "operator-p0-test",
    delegation_ref: "delegation:p0-test",
    purpose: "p0_local_d1_marker",
    policy_digest: await sha256Hex("ASTON-P0-TEST-POLICY-V1"),
    approval_ref: "approval:p0-test",
    approval_digest: await sha256Hex("ASTON-P0-TEST-APPROVAL-V1"),
    action_type: "INSERT_TEST_MARKER",
    adapter_id: "aston-p0-d1-local",
    target_id: "aston-p0-local",
    payload_digest: await sha256Hex(canonicalizeJson(actionEnvelope)),
  };
  const signature = await webcrypto.subtle.sign(
    { name: "Ed25519" },
    permitKeys.privateKey,
    encoder.encode(canonicalizeJson(payload)),
  );
  return {
    permit: { payload, signature: b64url(new Uint8Array(signature)) },
    actionEnvelope,
  };
}

async function call(pathname: string, body?: unknown) {
  return fetch(baseUrl + pathname, body === undefined ? undefined : {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function waitForWorker() {
  const deadline = Date.now() + 60_000;
  let lastError = "not_started";
  while (Date.now() < deadline) {
    if (worker?.exitCode !== null && worker?.exitCode !== undefined) {
      throw new Error(`wrangler_exited_${worker.exitCode}: ${wranglerLogs}`);
    }
    try {
      const response = await fetch(baseUrl + "/health");
      if (response.ok) return;
    } catch (error) {
      lastError = String(error);
    }
    await delay(500);
  }
  throw new Error(`wrangler_start_timeout: ${lastError}\n${wranglerLogs}`);
}

before(async () => {
  await createKeys();
  tempRoot = await mkdtemp(path.join(tmpdir(), "aston-p0-local-"));
  const statePath = path.join(tempRoot, "d1-state");
  const configPath = path.join(tempRoot, "wrangler.p0.generated.toml");
  const varsPath = path.join(tempRoot, ".dev.vars");
  const portServer = (await import("node:net")).createServer();
  await new Promise<void>((resolve) => portServer.listen(0, "127.0.0.1", resolve));
  const address = portServer.address();
  assert.ok(address && typeof address === "object");
  const port = address.port;
  await new Promise<void>((resolve, reject) => portServer.close((error) => error ? reject(error) : resolve()));
  baseUrl = `http://127.0.0.1:${port}`;

  const permitPublic = new Uint8Array(await webcrypto.subtle.exportKey("raw", permitKeys.publicKey));
  const aupcPrivate = new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", aupcKeys.privateKey));
  await writeFile(varsPath, [
    `P0_LOCAL_ONLY=true`,
    `P0_PERMIT_PUBLIC_KEY_B64URL=${b64url(permitPublic)}`,
    `P0_AUPC_SIGNING_KEY_PKCS8_B64URL=${b64url(aupcPrivate)}`,
    `P0_AUPC_KEY_ID=aston-p0-local-test-key`,
    "",
  ].join("\n"), { mode: 0o600 });

  const workerPath = path.join(root, "tests/p0/worker.ts").replace(/\\/g, "/");
  const config = [
    'name = "aston-p0-d1-local-test"',
    `main = "${workerPath}"`,
    'compatibility_date = "2026-11-03"',
    'compatibility_flags = ["nodejs_compat"]',
    'workers_dev = false',
    '[vars]',
    'P0_LOCAL_ONLY = "true"',
    '[[d1_databases]]',
    'binding = "P0_DB"',
    'database_name = "aston-p0-local"',
    'database_id = "00000000-0000-0000-0000-000000000001"',
    "",
  ].join("\n");
  await writeFile(configPath, config);

  const wranglerBin = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
  const run = (args: string[]) => new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, [wranglerBin, ...args], {
      cwd: root,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => { output += String(chunk); });
    child.stderr.on("data", (chunk) => { output += String(chunk); });
    child.on("error", reject);
    child.on("close", (code) => {
      wranglerLogs += output;
      if (code === 0) resolve();
      else reject(new Error(`wrangler_command_failed_${code}: ${output}`));
    });
  });

  await run([
    "d1", "execute", "aston-p0-local", "--local",
    "--file", path.join(root, "tests/p0/schema.sql"),
    "--persist-to", statePath,
    "--config", configPath,
  ]);

  worker = spawn(process.execPath, [
    wranglerBin, "dev", "--local", "--config", configPath,
    "--persist-to", statePath, "--ip", "127.0.0.1", "--port", String(port),
  ], {
    cwd: root,
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  worker.stdout?.on("data", (chunk) => { wranglerLogs += String(chunk); });
  worker.stderr?.on("data", (chunk) => { wranglerLogs += String(chunk); });
  await waitForWorker();
});

after(async () => {
  if (worker && worker.exitCode === null) {
    worker.kill("SIGTERM");
    await Promise.race([
      new Promise<void>((resolve) => worker?.once("exit", () => resolve())),
      delay(10_000),
    ]);
    if (worker.exitCode === null) worker.kill("SIGKILL");
  }
  if (tempRoot) await rm(tempRoot, { recursive: true, force: true });
});

test("P0: local D1 write, SHA-256 evidence, AUPC signature and replay denial", async () => {
  const { permit, actionEnvelope } = await signPermit();
  const response = await call("/execute", { permit, action_envelope: actionEnvelope });
  const result = await response.json() as any;
  assert.equal(response.status, 201, JSON.stringify(result));
  assert.equal(result.ok, true);
  assert.equal(result.status, "EXECUTED");
  assert.equal(result.result_digest, await sha256Hex(canonicalizeJson(result.result_statement)));
  assert.equal(result.result_statement.outcome, "committed");
  assert.equal(result.result_statement.table, "p0_action_markers");
  assert.equal(result.receipt.payload.receipt_type, "ASTON_AUPC");
  assert.equal(result.receipt.payload.issuer, "ASTON_OS_P0_LOCAL_TEST");
  assert.equal(result.receipt.payload.governance.authorization_source, "ephemeral_p0_test_issuer");
  assert.equal(result.receipt.payload.governance.control_gate, "not_exercised_in_p0_adapter_test");
  assert.equal(result.receipt.payload.governance.safety_interlock, "not_exercised_in_p0_adapter_test");
  assert.equal(result.receipt.payload.execution.result_digest, result.result_digest);
  assert.equal(result.receipt.payload.operation.trace_id, result.trace_id);
  assert.equal(await verifyAttestation(result.receipt, aupcPublicKey), true);

  const replay = await call("/execute", { permit, action_envelope: actionEnvelope });
  const replayBody = await replay.json() as any;
  assert.equal(replay.status, 409, JSON.stringify(replayBody));
  assert.equal(replayBody.reason_code, "permit_replay");

  const stateResponse = await fetch(baseUrl + "/__p0/state");
  const state = await stateResponse.json() as any;
  assert.deepEqual(state.counts, { permit_consumptions: 1, action_markers: 1, adapter_evidence: 1 });
  console.log("P0_RESULT", JSON.stringify({
    operation_id: result.operation_id,
    permit_id: result.permit_id,
    trace_id: result.trace_id,
    result_digest: result.result_digest,
    aupc_payload_digest: result.receipt.payload_digest.value,
    receipt_signature_verified: true,
    replay_status: replay.status,
    database_counts: state.counts,
  }));
});

test("P0: rejects an expired permit without a database side effect", async () => {
  const { permit, actionEnvelope } = await signPermit({ expired: true });
  const response = await call("/execute", { permit, action_envelope: actionEnvelope });
  const result = await response.json() as any;
  assert.equal(response.status, 403);
  assert.equal(result.reason_code, "permit_expired_or_time_invalid");
  const state = await (await fetch(baseUrl + "/__p0/state")).json() as any;
  assert.deepEqual(state.counts, { permit_consumptions: 1, action_markers: 1, adapter_evidence: 1 });
});

test("P0: rejects altered action payload and invalid signature", async () => {
  const first = await signPermit();
  const altered = { ...first.actionEnvelope, marker_value: "aston-p0-test-altered-marker-000000" };
  const alteredResponse = await call("/execute", { permit: first.permit, action_envelope: altered });
  assert.equal(alteredResponse.status, 403);

  const second = await signPermit();
  const badPermit = { ...second.permit, signature: b64url(new Uint8Array(64)) };
  const badResponse = await call("/execute", { permit: badPermit, action_envelope: second.actionEnvelope });
  assert.equal(badResponse.status, 403);

  const state = await (await fetch(baseUrl + "/__p0/state")).json() as any;
  assert.deepEqual(state.counts, { permit_consumptions: 1, action_markers: 1, adapter_evidence: 1 });
});

test("P0: concurrent replay produces at most one committed marker", async () => {
  const { permit, actionEnvelope } = await signPermit();
  const [one, two] = await Promise.all([
    call("/execute", { permit, action_envelope: actionEnvelope }),
    call("/execute", { permit, action_envelope: actionEnvelope }),
  ]);
  const statuses = [one.status, two.status].sort();
  assert.deepEqual(statuses, [201, 409]);
  const state = await (await fetch(baseUrl + "/__p0/state")).json() as any;
  assert.deepEqual(state.counts, { permit_consumptions: 2, action_markers: 2, adapter_evidence: 2 });
});
