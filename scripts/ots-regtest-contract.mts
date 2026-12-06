import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { canonicalizeJson } from "../src/core/attestation.ts";
import { createLocalBitcoinCoreReader, sha256Hex, verifyOtsBitcoinAnchor, type OtsBitcoinVerificationInput } from "../src/sdk/ots-verifier.ts";

const rpcUser = "aston-regtest";
const rpcPassword = "temporary-regtest-only-password";
const endpoint = "http://127.0.0.1:18443/";
const authorization = "Basic " + Buffer.from(rpcUser + ":" + rpcPassword).toString("base64");
const dataDir = await mkdtemp(join(tmpdir(), "aston-ots-regtest-"));
const child = spawn("bitcoind", [
  "-regtest=1", "-server=1", "-daemon=0", "-listen=0", "-discover=0",
  "-dnsseed=0", "-upnp=0", "-natpmp=0", "-maxconnections=0",
  "-datadir=" + dataDir, "-rpcbind=127.0.0.1", "-rpcallowip=127.0.0.1",
  "-rpcuser=" + rpcUser, "-rpcpassword=" + rpcPassword, "-fallbackfee=0.0002",
], { stdio: "ignore" });

async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { authorization, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "1.0", id: "aston-regtest", method, params }),
  });
  const payload = await response.json() as { result: T; error: unknown };
  if (!response.ok || payload.error) throw new Error("regtest RPC failed: " + method);
  return payload.result;
}
const reader = createLocalBitcoinCoreReader({ endpoint, authorization });
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error("bitcoind exited with " + child.exitCode);
    try { await reader.getBlockchainInfo(); ready = true; break; }
    catch { await delay(500); }
  }
  assert.equal(ready, true, "Bitcoin Core regtest RPC did not become ready");
  await rpc("createwallet", ["aston-regtest"]);
  const address = await rpc<string>("getnewaddress", ["aston-regtest"]);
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
  await rpc("generatetoaddress", [12, address]);
  const replacementHash = await reader.getBlockHash(anchorHeight);
  const replacementHeader = await reader.getBlockHeader(replacementHash);
  assert.notEqual(replacementHash, anchorHash);
  assert.notEqual(replacementHeader.merkleroot, anchorHeader.merkleroot);
  const staleAnchor = await verifyOtsBitcoinAnchor(input);
  assert.equal(staleAnchor.verification, "INVALID");
  if (staleAnchor.verification === "INVALID") assert.equal(staleAnchor.reason, "ots_merkle_root_mismatch");

  const report = {
    network: "regtest", rpc: "127.0.0.1:18443", mined_initial_height: 110,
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
