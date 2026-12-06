#!/usr/bin/env node
import { readFile, writeFile, mkdir, rename, access, stat } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import {
  createOfflineEvidencePackage,
  offlineManifestSigningMessage,
  verifyOfflineEvidencePackage,
} from "../src/sdk/offline-evidence-package.ts";

const MAX_INPUT_BYTES = 12 * 1024 * 1024;
const MAX_PACKAGE_BYTES = 32 * 1024 * 1024;

function argsOf(argv) {
  const [command, ...rest] = argv;
  const args = {};
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i];
    if (!token.startsWith("--") || !rest[i + 1] || rest[i + 1].startsWith("--")) {
      throw new Error("invalid_cli_arguments");
    }
    args[token.slice(2)] = rest[++i];
  }
  return { command, args };
}

function required(args, key) {
  if (typeof args[key] !== "string" || !args[key].trim()) throw new Error("missing_--" + key);
  return args[key];
}

async function readJson(path, maxBytes = MAX_INPUT_BYTES) {
  const target = resolve(path);
  const metadata = await stat(target);
  if (metadata.size > maxBytes) throw new Error("input_size_limit_exceeded");
  const bytes = await readFile(target);
  return JSON.parse(bytes.toString("utf8"));
}

async function writeNewImmutable(path, content) {
  const target = resolve(path);
  await mkdir(dirname(target), { recursive: true });
  try {
    await access(target);
    throw new Error("output_already_exists_use_new_release_path");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  await writeFile(target, content, { flag: "wx", mode: 0o600 });
}

async function writeStateAtomically(path, state) {
  const target = resolve(path);
  await mkdir(dirname(target), { recursive: true });
  const temporary = target + ".tmp-" + process.pid;
  await writeFile(temporary, JSON.stringify(state, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  await rename(temporary, target);
}

async function exportPackage(args) {
  const bundle = await readJson(required(args, "bundle"));
  const receipt = await readJson(required(args, "receipt"));
  const timestampProof = await readJson(required(args, "timestamp-proof"));
  const pack = await createOfflineEvidencePackage({
    trustBundle: bundle,
    receipt,
    timestampProof,
  });
  const output = JSON.stringify(pack, null, 2) + "\n";
  if (Buffer.byteLength(output, "utf8") > MAX_PACKAGE_BYTES) throw new Error("package_size_limit_exceeded");
  await writeNewImmutable(required(args, "out"), output);
  const signingMessage = offlineManifestSigningMessage(pack.manifest);
  process.stdout.write(JSON.stringify({
    result: "EXPORTED_UNSIGNED_STAGING_PACKAGE",
    output: resolve(args.out),
    schema: pack.schema,
    manifest: pack.manifest,
    manifest_signing_message_b64url: Buffer.from(signingMessage).toString("base64url"),
    next_step: "Sign the decoded manifest_signing_message_b64url with the separately pinned offline distribution-publisher key, save detached signature JSON, then run finalize.",
  }, null, 2) + "\n");
}

async function finalizePackage(args) {
  const pack = await readJson(required(args, "package"), MAX_PACKAGE_BYTES);
  const signature = await readJson(required(args, "signature"), 64 * 1024);
  if (!pack || pack.schema !== "aston.aupc.offline-evidence-package" ||
      !pack.manifest || !pack.trust_bundle?.root_signature ||
      !signature || typeof signature.key_id !== "string" ||
      signature.algorithm !== "Ed25519" || signature.signature_encoding !== "base64url" ||
      typeof signature.signature !== "string") {
    throw new Error("offline_manifest_signature_input_invalid");
  }
  const finalized = { ...pack, manifest_signature: signature };
  const output = JSON.stringify(finalized, null, 2) + "\n";
  if (Buffer.byteLength(output, "utf8") > MAX_PACKAGE_BYTES) throw new Error("package_size_limit_exceeded");
  await writeNewImmutable(required(args, "out"), output);
  process.stdout.write(JSON.stringify({ result: "FINALIZED", output: resolve(args.out) }, null, 2) + "\n");
}

async function verifyPackage(args) {
  // This process does not perform network requests. For a strict air-gap
  // guarantee, run it inside an OS/container policy with network egress denied.
  globalThis.fetch = async () => { throw new Error("network_disabled_by_offline_verifier"); };
  const packagePath = required(args, "package");
  const providerPath = required(args, "provider");
  const statePath = required(args, "state");
  const input = await readJson(packagePath, MAX_PACKAGE_BYTES);
  const providerModule = await import(pathToFileURL(resolve(providerPath)).href);
  const provider = providerModule.default ?? providerModule.provider;
  if (!provider || typeof provider.expectedRegistryId !== "string" ||
      typeof provider.expectedIssuerId !== "string" ||
      typeof provider.verifyRootSignature !== "function" ||
      typeof provider.verifyManifestSignature !== "function" ||
      typeof provider.verifyTimestampProof !== "function") {
    throw new Error("offline_provider_contract_invalid");
  }

  let antiRollbackState;
  try {
    antiRollbackState = await readJson(statePath, 64 * 1024);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  const result = await verifyOfflineEvidencePackage(input, {
    expectedRegistryId: provider.expectedRegistryId,
    expectedIssuerId: provider.expectedIssuerId,
    ...(antiRollbackState ? { antiRollbackState } : {}),
    ...(typeof args["expected-tenant"] === "string" ? { expectedTenantId: args["expected-tenant"] } : {}),
    ...(typeof provider.now === "string" ? { now: provider.now } : {}),
    verifyRootSignature: provider.verifyRootSignature,
    verifyManifestSignature: provider.verifyManifestSignature,
    verifyTimestampProof: provider.verifyTimestampProof,
  });

  if (result.verification === "VALID") {
    if (!result.idempotent) await writeStateAtomically(statePath, result.nextState);
    process.stdout.write(JSON.stringify({
      verification: "VALID",
      stage: "receipt",
      receipt_id: result.detail.receipt.receipt_id,
      signature_valid: result.detail.receipt.signature_valid,
      registry_version: result.nextState.registry_version,
      root_key_id: result.nextState.root_key_id,
      anti_rollback_state_updated: !result.idempotent,
      network: "not_used",
    }, null, 2) + "\n");
    return;
  }

  process.stdout.write(JSON.stringify({
    verification: result.verification,
    stage: result.stage,
    reason: result.reason,
    anti_rollback_state_updated: false,
    network: "not_used",
  }, null, 2) + "\n");
  process.exitCode = result.verification === "INVALID" ? 2 : 3;
}

async function main() {
  const { command, args } = argsOf(process.argv.slice(2));
  if (command === "export") return exportPackage(args);
  if (command === "finalize") return finalizePackage(args);
  if (command === "verify") return verifyPackage(args);
  throw new Error("usage: aston-offline-package.mjs export --bundle FILE --receipt FILE --timestamp-proof FILE --out STAGING.json | finalize --package STAGING.json --signature SIGNATURE.json --out FINAL.json | verify --package FINAL.json --provider REGULATOR_PROVIDER.mjs --state STATE.json [--expected-tenant ID]");
}

main().catch((error) => {
  process.stderr.write("aston-offline-package: " + (error instanceof Error ? error.message : "operation_failed") + "\n");
  process.exitCode = 1;
});
