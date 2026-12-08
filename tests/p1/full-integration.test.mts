import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { webcrypto } from "node:crypto";
import {
  canonicalizeJson,
  sha256Hex,
  signAttestation,
} from "../../src/core/attestation.ts";
import { verifyAupcEvidencePackage } from "../../src/sdk/independent-regulator.ts";

const root = process.cwd();
const encoder = new TextEncoder();
const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const KEY_ID = "aston-p1-local-control-gate";
const AUPC_KEY_ID = "aston-p1-local-aupc";
const ISSUER = "aston-p1-local-staging-issuer";
const TIMESTAMP_SOURCE = "ASTON_P1_LOCAL_INDEPENDENT_TEST_TIMESTAMP";

let tempRoot = "";
let worker: ChildProcess | undefined;
let baseUrl = "";
let logs = "";
let gateKeys: CryptoKeyPair;
let approverKeys: CryptoKeyPair;
let aupcKeys: CryptoKeyPair;
let timestampKeys: CryptoKeyPair;
let aupcPublicRaw = "";

async function generateKeys() {
  gateKeys = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  approverKeys = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  aupcKeys = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  timestampKeys = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  aupcPublicRaw = b64url(new Uint8Array(await webcrypto.subtle.exportKey("raw", aupcKeys.publicKey)));
}

async function waitForWorker() {
  const deadline = Date.now() + 90_000;
  let lastError = "not_started";
  while (Date.now() < deadline) {
    if (worker?.exitCode !== null && worker?.exitCode !== undefined) {
      throw new Error("wrangler_exited_" + worker.exitCode + ": " + logs);
    }
    try {
      const response = await fetch(baseUrl + "/health");
      if (response.ok) return;
    } catch (error) {
      lastError = String(error);
    }
    await delay(500);
  }
  throw new Error("wrangler_start_timeout: " + lastError + "\n" + logs);
}

async function post(pathname: string, body: unknown) {
  return fetch(baseUrl + pathname, {
    method: "POST",
    headers: { "content-type": "application/json", "Authorization": "Bearer aston-p1-test-api-key" },
    body: JSON.stringify(body),
  });
}

before(async () => {
  await generateKeys();
  tempRoot = await mkdtemp(path.join(tmpdir(), "aston-p1-full-local-"));
  const statePath = path.join(tempRoot, "miniflare-state");
  const configPath = path.join(tempRoot, "wrangler.p1.generated.toml");
  const varsPath = path.join(tempRoot, ".dev.vars");
  const portServer = (await import("node:net")).createServer();
  await new Promise<void>((resolve) => portServer.listen(0, "127.0.0.1", resolve));
  const address = portServer.address();
  assert.ok(address && typeof address === "object");
  const port = address.port;
  await new Promise<void>((resolve, reject) => portServer.close((error) => error ? reject(error) : resolve()));
  baseUrl = "http://127.0.0.1:" + port;

  const secretLines = [
    "P1_LOCAL_ONLY=true",
    "API_KEY=aston-p1-test-api-key",
    "CONTROL_GATE_D1_SIGNING_KEY_PKCS8_B64URL=" + b64url(new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", gateKeys.privateKey))),
    "CONTROL_GATE_D1_PUBLIC_KEY_B64URL=" + b64url(new Uint8Array(await webcrypto.subtle.exportKey("raw", gateKeys.publicKey))),
    "CONTROL_GATE_D1_KEY_ID=" + KEY_ID,
    "SAFETY_APPROVER_TOKEN_SIGNING_KEY_PKCS8_B64URL=" + b64url(new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", approverKeys.privateKey))),
    "SAFETY_APPROVER_TOKEN_PUBLIC_KEY_B64URL=" + b64url(new Uint8Array(await webcrypto.subtle.exportKey("raw", approverKeys.publicKey))),
    "SAFETY_APPROVER_TOKEN_ISSUER=" + ISSUER,
    "AUPC_SIGNING_KEY_PKCS8_B64URL=" + b64url(new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", aupcKeys.privateKey))),
    "AUPC_KEY_ID=" + AUPC_KEY_ID,
    "",
  ];
  await writeFile(varsPath, secretLines.join("\n"), { mode: 0o600 });

  const workerPath = path.join(root, "tests/p1/worker.ts").replace(/\\/g, "/");
  const config = [
    'name = "aston-p1-full-local-test"',
    'main = "' + workerPath + '"',
    'compatibility_date = "2026-11-03"',
    'compatibility_flags = ["nodejs_compat"]',
    "workers_dev = false",
    "[vars]",
    'P1_LOCAL_ONLY = "true"',
    "[[d1_databases]]",
    'binding = "P1_DB"',
    'database_name = "aston-p1-local"',
    'database_id = "00000000-0000-0000-0000-000000000001"',
    "[[durable_objects.bindings]]",
    'name = "SAFETY"',
    'class_name = "SafetyInterlock"',
    "[[durable_objects.bindings]]",
    'name = "AUPC_RECEIPTS"',
    'class_name = "AupcReceiptStore"',
    "[[durable_objects.bindings]]",
    'name = "P1_PROOF_SOURCE"',
    'class_name = "P1ProofSource"',
    "[exports.P1ProofSource]",
    'type = "durable-object"',
    'storage = "sqlite"',
    "[exports.SafetyInterlock]",
    'type = "durable-object"',
    'storage = "sqlite"',
    "[exports.AupcReceiptStore]",
    'type = "durable-object"',
    'storage = "sqlite"',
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
      logs += output;
      if (code === 0) resolve();
      else reject(new Error("wrangler_command_failed_" + code + ": " + output));
    });
  });

  await run([
    "d1", "execute", "aston-p1-local", "--local",
    "--file", path.join(root, "tests/p1/schema.sql"),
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
  worker.stdout?.on("data", (chunk) => { logs += String(chunk); });
  worker.stderr?.on("data", (chunk) => { logs += String(chunk); });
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

test("P1 full path: identity -> ControlGate -> Ed25519 human approval -> D1 -> AUPC -> independent verifier", async () => {
  const response = await post("/p1/execute", {});
  const result = await response.json() as any;
  assert.equal(response.status, 201, JSON.stringify(result));
  assert.equal(result.ok, true);
  assert.equal(result.status, "EXECUTED");
  assert.equal(result.governance.identity, "authenticated_api_key_identity");
  assert.equal(result.governance.control_gate, "allowed");
  assert.equal(result.governance.safety_interlock, "allowed");
  assert.equal(result.governance.human_approval, "verified_ed25519_jwt");
  assert.equal(result.governance.d1_adapter, "executed");
  assert.equal(result.governance.aupc, "issued_and_stored");
  assert.equal(result.receipt.payload.governance.control_gate, "allowed");
  assert.equal(result.receipt.payload.governance.safety_interlock, "allowed");
  assert.equal(result.receipt.payload.governance.human_approval, "verified");
  assert.equal(result.receipt.payload.execution.state, "executed");
  assert.equal(result.receipt.payload.execution.outcome, "succeeded");
  assert.equal(result.receipt.payload.operation.operation_id, result.operation_id);
  assert.equal(result.receipt.payload.evidence.digest, result.result_digest);

  const envelope = result.receipt;
  const timestamp = new Date(Date.parse(envelope.signed_at) + 1_000).toISOString();
  const envelopeDigest = await sha256Hex(canonicalizeJson(envelope));
  const timestampStatement = { timestamp, envelope_digest: envelopeDigest, source: TIMESTAMP_SOURCE };
  const timestampSignature = await webcrypto.subtle.sign(
    { name: "Ed25519" }, timestampKeys.privateKey,
    encoder.encode(canonicalizeJson(timestampStatement)),
  );
  const evidencePackage = {
    schema_version: "1.0.0",
    receipt: envelope,
    timestamp_proof: {
      ...timestampStatement,
      signature: b64url(new Uint8Array(timestampSignature)),
    },
  };
  const independentTrust = {
    async resolvePublicKey(keyId: string) {
      if (keyId !== AUPC_KEY_ID) return null;
      return {
        key_id: AUPC_KEY_ID,
        algorithm: "Ed25519" as const,
        public_key_raw_b64url: aupcPublicRaw,
        status: "active" as const,
        valid_from: "2020-01-01T00:00:00.000Z",
        valid_until: null,
        revoked_at: null,
        compromise_effective_at: null,
      };
    },
    async verifyTimestampProof(input: { receipt: any; proof: any }) {
      const proof = input.proof;
      if (!proof || proof.source !== TIMESTAMP_SOURCE ||
          typeof proof.timestamp !== "string" ||
          proof.envelope_digest !== await sha256Hex(canonicalizeJson(input.receipt))) return null;
      const signature = Buffer.from(String(proof.signature), "base64url");
      const valid = await webcrypto.subtle.verify(
        { name: "Ed25519" }, timestampKeys.publicKey, signature,
        encoder.encode(canonicalizeJson({
          timestamp: proof.timestamp,
          envelope_digest: proof.envelope_digest,
          source: proof.source,
        })),
      );
      return valid ? {
        verified: true as const,
        timestamp: proof.timestamp,
        envelope_digest: proof.envelope_digest,
        source: proof.source,
      } : null;
    },
  };
  const verified = await verifyAupcEvidencePackage(
    evidencePackage,
    independentTrust,
    { expectedTenantId: "default" },
  );
  assert.equal(verified.verification, "VALID", JSON.stringify(verified));
  assert.equal(verified.signature_valid, true);
  console.log("P1_FULL_RESULT", JSON.stringify({
    operation_id: result.operation_id,
    permit_id: result.permit_id,
    approval_id: result.approval_id,
    trace_id: result.trace_id,
    result_digest: result.result_digest,
    aupc_payload_digest: envelope.payload_digest.value,
    independent_verification: verified.verification,
    independent_timestamp_source: TIMESTAMP_SOURCE,
  }));

  const replay = await post("/p1/adapter", { permit: result.permit, action: result.action });
  const replayBody = await replay.json() as any;
  assert.equal(replay.status, 409, JSON.stringify(replayBody));
  assert.equal(replayBody.reason_code, "permit_replay");

  const preparedResponse = await post("/p1/prepare", {});
  const prepared = await preparedResponse.json() as any;
  assert.equal(preparedResponse.status, 200, JSON.stringify(prepared));
  const validPermit = prepared.permit;
  const action = prepared.action;

  const alteredAction = {
    ...action,
    payload: { marker_value: "aston-p1-test-altered-marker-00000000" },
  };
  const altered = await post("/p1/adapter", { permit: validPermit, action: alteredAction });
  assert.equal(altered.status, 403);

  const invalidSignature = {
    ...validPermit,
    envelope: { ...validPermit.envelope, signature: "A".repeat(86) },
  };
  const invalid = await post("/p1/adapter", { permit: invalidSignature, action });
  assert.equal(invalid.status, 403);

  const expiredPayload = {
    ...validPermit.payload,
    expires_at: new Date(Date.now() - 1_000).toISOString(),
  };
  const expiredPermit = {
    payload: expiredPayload,
    envelope: await signAttestation(expiredPayload, gateKeys.privateKey, KEY_ID, expiredPayload.permit_id),
  };
  const expired = await post("/p1/adapter", { permit: expiredPermit, action });
  assert.equal(expired.status, 403);

  const wrongTenantPayload = { ...validPermit.payload, tenant_id: "other-tenant" };
  const wrongTenantPermit = {
    payload: wrongTenantPayload,
    envelope: await signAttestation(wrongTenantPayload, gateKeys.privateKey, KEY_ID, wrongTenantPayload.permit_id),
  };
  const wrongTenant = await post("/p1/adapter", { permit: wrongTenantPermit, action });
  assert.equal(wrongTenant.status, 403);

  const [raceOne, raceTwo] = await Promise.all([
    post("/p1/adapter", { permit: validPermit, action }),
    post("/p1/adapter", { permit: validPermit, action }),
  ]);
  assert.deepEqual([raceOne.status, raceTwo.status].sort((a, b) => a - b), [201, 409]);

  const state = await (await fetch(baseUrl + "/p1/state")).json() as any;
  assert.deepEqual(state.counts, {
    permit_consumptions: 2,
    action_markers: 2,
    adapter_evidence: 2,
    proof_records: 2,
  });
  console.log("P1_DATABASE_COUNTS", JSON.stringify(state.counts));
});
