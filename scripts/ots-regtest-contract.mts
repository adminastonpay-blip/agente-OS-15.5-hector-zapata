import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { canonicalizeJson } from "../src/core/attestation.ts";
import { createLocalBitcoinCoreReader, sha256Hex, verifyOtsBitcoinAnchor, type OtsBitcoinVerificationInput } from "../src/sdk/ots-verifier.ts";

const rpcUser = "aston-regtest";
const rpcPassword = "temporary-regtest-only-password";
const nodeEndpoint = "http://127.0.0.1:18443/";
const walletEndpoint = nodeEndpoint + "wallet/aston-regtest";
const authorization = "Basic " + Buffer.from(rpcUser + ":" + rpcPassword).toString("base64");
const dataDir = await mkdtemp(join(tmpdir(), "aston-ots-regtest-"));
const child = spawn("bitcoind", [
  "-chain=regtest", "-server=1", "-daemon=0", "-listen=0", "-discover=0",
  "-dnsseed=0", "-upnp=0", "-natpmp=0", "-maxconnections=0",
  "-datadir=" + dataDir, "-rpcbind=127.0.0.1", "-rpcallowip=127.0.0.1",
  "-rpcuser=" + rpcUser, "-rpcpassword=" + rpcPassword, "-fallbackfee=0.0002",
], { stdio: ["ignore", "ignore", "pipe"] });
let bitcoinStderr = "";
child.stderr?.on("data", (chunk: Buffer) => {
  bitcoinStderr = (bitcoinStderr + chunk.toString()).slice(-12000);
});

async function rpc<T>(method: string, params: unknown[] = [], endpoint = nodeEndpoint): Promise<T> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { authorization, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "1.0", id: "aston-regtest", method, params }),
  });
  const raw = await response.text();
  let payload: { result?: T; error?: { code?: number; message?: string } | null };
  try {
    payload = JSON.parse(raw) as typeof payload;
  } catch {
    throw new Error(`Bitcoin Core RPC ${method} returned HTTP ${response.status} with non-JSON body: ${raw.slice(0, 1000)}`);
  }
  if (!response.ok || payload.error) {
    const code = payload.error?.code ?? "none";
    const message = payload.error?.message ?? "no JSON-RPC error message";
    let nodeLog = "";
    if (method === "generatetoaddress") {
      try {
        nodeLog = (await readFile(join(dataDir, "regtest", "debug.log"), "utf8")).split("\n").slice(-160).join("\n");
      } catch (logError) {
        nodeLog = "debug.log unavailable: " + String(logError);
      }
    }
    throw new Error(`Bitcoin Core RPC ${method} failed (HTTP ${response.status}, RPC code ${code}): ${message}\nBitcoin Core debug.log tail:\n${nodeLog}\nBitcoin Core stderr:\n${bitcoinStderr}`);
  }
  return payload.result as T;
}
const reader = createLocalBitcoinCoreReader({ endpoint: nodeEndpoint, authorization });
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error("bitcoind exited with " + child.exitCode);
    try {
      const info = await reader.getBlockchainInfo();
      if (info.chain !== "regtest") throw new Error(`Bitcoin Core started on unexpected chain: ${info.chain}`);
      ready = true;
      break;
    } catch (error) {
      if (error instanceof Error && error.message.includes("unexpected chain")) throw error;
      await delay(500);
    }
  }
  assert.equal(ready, true, "Bitcoin Core regtest RPC did not become ready");
  await rpc("createwallet", ["aston-regtest"]);
  const address = await rpc<string>("getnewaddress", [], walletEndpoint);
  const decoded = await rpc<{ isvalid: boolean; iswitness?: boolean }>("validateaddress", [address]);
  assert.equal(decoded.isvalid, true, "Bitcoin Core returned an invalid mining address");
  await rpc("generatetoaddress", [110, address]);

  const genesisHash = await reader.getBlockHash(0);
  const checkpointHeight = 1;
  const checkpointHash = await reader.getBlockHash(checkpointHeight);
  const checkpointHeader = await reader.getBlockHeader(checkpointHash);
  const anchorHeight = 100;
  const anchorHash = await reader.getBlockHash(anchorHeight);
  const anchorHeader = await reader.getBlockHeader(anchorHash);
  const receipt = { receipt_id: "aston-hito6-regtest-contract" };
  const receiptDigestSha256 = await sha256Hex(new TextEncoder().encode(canonicalizeJson(receipt)));
  const originalProof = Uint8Array.from([0x41, 0x53, 0x54, 0x4f, 0x4e]);
  const engine = async ({ proof }: { proof: Uint8Array; expectedDigest: Uint8Array }) => {
    if (Buffer.compare(Buffer.from(proof), Buffer.from(originalProof)) !== 0)
      return { status: "INVALID" as const, reason: "digest_mismatch" as const };
    return { status: "ANCHORED" as const, attestations: [{ blockHeight: anchorHeight, merkleRoot: anchorHeader.merkleroot }] };
  };
  const input: OtsBitcoinVerificationInput = {
    proof: originalProof, receipt, receiptDigestSha256,
    verifyAupcReceipt: async () => "VALID", bitcoin: reader,
    trustedCheckpoint: { network: "regtest", height: checkpointHeight, blockHash: checkpointHash, chainwork: checkpointHeader.chainwork, genesisHash },
    policy: { policyId: "aston-hito6-regtest-contract", policyVersion: "1", network: "regtest", genesisHash, requiredConfirmations: 6 },
    otsProofEngine: engine,
  };
  const valid = await verifyOtsBitcoinAnchor(input);
  assert.equal(valid.verification, "VALID", "active regtest chain contract should pass");
  if (valid.verification === "VALID") {
    assert.equal(valid.evidence.anchor_block_hash, anchorHash);
    assert.equal(valid.evidence.confirmations_observed, 11);
  }
  const altered = await verifyOtsBitcoinAnchor({ ...input, proof: Uint8Array.from([0x41, 0x53, 0x54, 0x4f, 0x44]) });
  assert.equal(altered.verification, "INVALID");
  if (altered.verification === "INVALID") assert.equal(altered.reason, "proof_digest_mismatch");

  await rpc("invalidateblock", [anchorHash]);
  // Use a fresh coinbase destination so regtest does not recreate the exact
  // previously indexed block at the same height after invalidation.
  const replacementAddress = await rpc<string>("getnewaddress", [], walletEndpoint);
  const replacementAddressInfo = await rpc<{ isvalid: boolean }>("validateaddress", [replacementAddress]);
  assert.equal(replacementAddressInfo.isvalid, true, "Bitcoin Core returned an invalid replacement mining address");
  await rpc("generatetoaddress", [12, replacementAddress]);
  const replacementHash = await reader.getBlockHash(anchorHeight);
  const replacementHeader = await reader.getBlockHeader(replacementHash);
  assert.notEqual(replacementHash, anchorHash);
  assert.notEqual(replacementHeader.merkleroot, anchorHeader.merkleroot);
  const staleAnchor = await verifyOtsBitcoinAnchor(input);
  assert.equal(staleAnchor.verification, "INVALID");
  if (staleAnchor.verification === "INVALID") assert.equal(staleAnchor.reason, "ots_merkle_root_mismatch");

  const report = {
    network: "regtest", bitcoin_core_chain: (await reader.getBlockchainInfo()).chain,
    rpc: "127.0.0.1:18443", mining_address_valid: decoded.isvalid, replacement_mining_address_valid: replacementAddressInfo.isvalid, mined_initial_height: 110,
    checkpoint_height: checkpointHeight, anchor_height: anchorHeight,
    initial_anchor_hash: anchorHash, initial_anchor_merkle_root: anchorHeader.merkleroot,
    active_chain_contract: valid.verification, altered_proof_contract: altered.verification,
    reorg_replacement_hash: replacementHash, stale_branch_contract: staleAnchor.verification,
    stale_branch_reason: staleAnchor.verification === "INVALID" ? staleAnchor.reason : null,
    scope: "Bitcoin Core RPC and adapter contract only; deterministic test OTS engine; not mainnet OTS cryptographic verification",
  };
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  await rpc("stop");
} finally {
  if (child.exitCode === null) { try { child.kill("SIGTERM"); } catch {} }
  await rm(dataDir, { recursive: true, force: true });
}
