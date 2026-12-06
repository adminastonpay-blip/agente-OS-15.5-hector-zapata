import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  createLocalBitcoinCoreReader,
  sha256Hex,
  verifyOtsBitcoinAnchor,
  type BitcoinCoreReader,
  type OtsBitcoinVerificationInput,
  type OtsProofInspection,
} from "../src/sdk/ots-verifier.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const receipt = { receipt_id: "ots-test-receipt" };
const digestBytes = new TextEncoder().encode('{"receipt_id":"ots-test-receipt"}');
const proofBytes = Uint8Array.from([1, 2, 3, 4]);
const hex = (char: string) => char.repeat(64);
const checkpoint = {
  network: "main" as const,
  height: 100,
  blockHash: hex("a"),
  chainwork: hex("b"),
  genesisHash: hex("0"),
};
const anchorHash = hex("c");
const anchorMerkleRoot = hex("d");

function bitcoin(overrides: {
  chain?: string;
  blocks?: number;
  headers?: number;
  initialblockdownload?: boolean;
  verificationprogress?: number;
  anchorHash?: string;
  anchorMerkleRoot?: string;
  checkpointHash?: string;
  priorCheckpointHash?: string;
} = {}): BitcoinCoreReader {
  return {
    getBlockchainInfo: async () => ({
      chain: overrides.chain ?? "main",
      blocks: overrides.blocks ?? 115,
      headers: overrides.headers ?? 115,
      bestblockhash: hex("e"),
      chainwork: hex("f"),
      verificationprogress: overrides.verificationprogress ?? 1,
      initialblockdownload: overrides.initialblockdownload ?? false,
      warnings: "",
    }),
    getBlockHash: async (height) => {
      if (height === 0) return hex("0");
      if (height === checkpoint.height) return overrides.checkpointHash ?? checkpoint.blockHash;
      if (height === 90) return overrides.priorCheckpointHash ?? hex("9");
      if (height === 110) return overrides.anchorHash ?? anchorHash;
      if (height === (overrides.blocks ?? 115)) return hex("e");
      throw new Error("unknown test height");
    },
    getBlockHeader: async (hash) => {
      if (hash === hex("e")) return {
        hash, height: overrides.blocks ?? 115, merkleroot: hex("6"), chainwork: hex("f"), time: 1796500000,
      };
      if (hash === checkpoint.blockHash) return {
        hash, height: checkpoint.height, merkleroot: hex("8"), chainwork: checkpoint.chainwork, time: 1796400000,
      };
      if (hash === (overrides.anchorHash ?? anchorHash)) return {
        hash, height: 110, merkleroot: overrides.anchorMerkleRoot ?? anchorMerkleRoot,
        chainwork: hex("c"), time: 1796500000,
      };
      if (hash === hex("9")) return {
        hash, height: 90, merkleroot: hex("7"), chainwork: hex("9"), time: 1796300000,
      };
      throw new Error("unknown test block");
    },
  };
}

async function fixture(
  inspection: OtsProofInspection = {
    status: "ANCHORED",
    attestations: [{ blockHeight: 110, merkleRoot: anchorMerkleRoot }],
  },
  node: BitcoinCoreReader = bitcoin(),
  extra: Partial<OtsBitcoinVerificationInput> = {},
) {
  const receiptDigestSha256 = await sha256Hex(digestBytes);
  return {
    input: {
      proof: proofBytes,
      receipt,
      receiptDigestSha256,
      verifyAupcReceipt: async () => "VALID",
      bitcoin: node,
      trustedCheckpoint: checkpoint,
      policy: {
        policyId: "regulator-bitcoin-mainnet",
        policyVersion: "1",
        network: "main" as const,
        genesisHash: checkpoint.genesisHash,
        requiredConfirmations: 6,
      },
      otsProofEngine: async ({ expectedDigest }: { expectedDigest: Uint8Array }) => {
        assert.deepEqual(
          expectedDigest,
          Uint8Array.from(receiptDigestSha256.match(/../g)!.map((byte) => Number.parseInt(byte, 16))),
        );
        return inspection;
      },
      ...extra,
    } satisfies OtsBitcoinVerificationInput,
  };
}

test("returns VALID only for a digest-bound OTS anchor in the active chain at policy depth", async () => {
  const { input } = await fixture();
  let aupcVerificationInput: {
    receipt: unknown;
    receiptDigestSha256: string;
    bitcoinBlockTime: string;
    anchorBlockHeight: number;
    anchorBlockHash: string;
  } | null = null;
  input.verifyAupcReceipt = async (value) => {
    aupcVerificationInput = value;
    return "VALID";
  };
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "VALID");
  if (result.verification !== "VALID") return;
  assert.equal(result.reason, "ots_anchor_confirmed");
  assert.equal(result.evidence.confirmations_observed, 6);
  assert.equal(result.evidence.anchor_block_hash, anchorHash);
  assert.equal(result.evidence.timestamp_semantics, "bitcoin_header_time_estimate");
  assert.equal(result.evidence.anchor_block_time_unix, 1796500000);
  assert.equal(result.evidence.aupc_signature_verified, true);
  assert.equal(aupcVerificationInput?.receiptDigestSha256, input.receiptDigestSha256);
  assert.equal(aupcVerificationInput?.bitcoinBlockTime, new Date(1796500000 * 1000).toISOString());
  assert.equal(result.nextState.checkpointHeight, checkpoint.height);
});

test("rejects a receipt digest that differs from the locally canonicalized signed envelope", async () => {
  const { input } = await fixture();
  input.receiptDigestSha256 = hex("9");
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "receipt_digest_mismatch");
});

test("returns INVALID when the OTS engine detects a proof commitment mismatch", async () => {
  const { input } = await fixture();
  input.otsProofEngine = async () => ({ status: "INVALID", reason: "digest_mismatch" });
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "proof_digest_mismatch");
});

test("returns INDETERMINATE for a structurally valid but pending OTS proof", async () => {
  const { input } = await fixture({ status: "PENDING" });
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "proof_pending");
});

test("returns INVALID when the OTS Merkle root does not match the Bitcoin block header", async () => {
  const { input } = await fixture(
    { status: "ANCHORED", attestations: [{ blockHeight: 110, merkleRoot: hex("1") }] },
  );
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "ots_merkle_root_mismatch");
});

test("never returns VALID when the independent AUPC signature verifier rejects the receipt", async () => {
  const { input } = await fixture();
  input.verifyAupcReceipt = async () => "INVALID";
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INVALID");
  assert.equal(result.reason, "aupc_signature_invalid");
});

test("returns INDETERMINATE when the independent AUPC verifier cannot establish signature trust", async () => {
  const { input } = await fixture();
  input.verifyAupcReceipt = async () => "INDETERMINATE";
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "aupc_signature_indeterminate");
});

test("returns INDETERMINATE when the AUPC verifier is unavailable", async () => {
  const { input } = await fixture();
  input.verifyAupcReceipt = async () => { throw new Error("trust bundle unavailable"); };
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "aupc_signature_unavailable");
});

test("returns INDETERMINATE when the Bitcoin anchor has fewer confirmations than policy", async () => {
  const { input } = await fixture(undefined, bitcoin({ blocks: 113, headers: 113 }));
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "bitcoin_confirmations_insufficient");
});

test("returns INDETERMINATE when the local node is on the wrong network", async () => {
  const { input } = await fixture(
    undefined,
    bitcoin({ chain: "test" }),
  );
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "bitcoin_network_mismatch");
});

test("accepts an exact previously accepted checkpoint without treating it as rollback", async () => {
  const { input } = await fixture(undefined, bitcoin(), {
    antiRollbackState: {
      network: "main",
      checkpointHeight: 100,
      checkpointHash: checkpoint.blockHash,
      checkpointChainwork: checkpoint.chainwork,
      activeTipHeight: 115,
      activeTipHash: hex("e"),
      activeTipChainwork: hex("f"),
    },
  });
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "VALID");
});

test("returns INDETERMINATE when a previously accepted checkpoint is no longer active", async () => {
  const { input } = await fixture(
    undefined,
    bitcoin({ priorCheckpointHash: hex("6") }),
    {
      antiRollbackState: {
        network: "main",
        checkpointHeight: 90,
        checkpointHash: hex("9"),
        checkpointChainwork: hex("9"),
        activeTipHeight: 115,
        activeTipHash: hex("e"),
        activeTipChainwork: hex("f"),
      },
    },
  );
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "checkpoint_rollback_detected");
});

test("detects a Bitcoin Core local-state rollback behind the last accepted tip", async () => {
  const { input } = await fixture(undefined, bitcoin(), {
    antiRollbackState: {
      network: "main",
      checkpointHeight: 100,
      checkpointHash: checkpoint.blockHash,
      checkpointChainwork: checkpoint.chainwork,
      activeTipHeight: 120,
      activeTipHash: hex("7"),
      activeTipChainwork: hex("7"),
    },
  });
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "bitcoin_tip_rollback_detected");
});

test("rejects a policy that weakens the minimum Bitcoin synchronization threshold", async () => {
  const { input } = await fixture();
  input.policy.minimumVerificationProgress = 0.9;
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "policy_invalid");
});

test("returns INDETERMINATE while Bitcoin Core is still synchronizing", async () => {
  const { input } = await fixture(undefined, bitcoin({
    blocks: 115, headers: 116, initialblockdownload: true,
  }));
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "bitcoin_node_unsynchronized");
});

test("returns INDETERMINATE when Bitcoin Core returns an inconsistent active-chain header", async () => {
  const inconsistentNode: BitcoinCoreReader = {
    ...bitcoin(),
    getBlockHash: async (height) => height === 110 ? hex("5") : bitcoin().getBlockHash(height),
    getBlockHeader: async (hash) => hash === hex("5")
      ? { hash: hex("4"), height: 110, merkleroot: anchorMerkleRoot, chainwork: hex("c"), time: 1796500000 }
      : bitcoin().getBlockHeader(hash),
  };
  const { input } = await fixture(undefined, inconsistentNode);
  const result = await verifyOtsBitcoinAnchor(input);
  assert.equal(result.verification, "INDETERMINATE");
  assert.equal(result.reason, "bitcoin_anchor_not_active");
});

test("rejects non-loopback Bitcoin Core RPC endpoints before making a request", () => {
  assert.throws(
    () => createLocalBitcoinCoreReader({ endpoint: "http://192.0.2.10:8332" }),
    /bitcoin_rpc_endpoint_must_be_loopback_http/,
  );
  assert.throws(
    () => createLocalBitcoinCoreReader({ endpoint: "https://127.0.0.1:8332" }),
    /bitcoin_rpc_endpoint_must_be_loopback_http/,
  );
});

test("local RPC adapter sends only read-only Bitcoin Core methods", async () => {
  const methods: string[] = [];
  const reader = createLocalBitcoinCoreReader({
    endpoint: "http://127.0.0.1:8332/",
    authorization: "Basic test-only",
    fetchImpl: async (_url, init) => {
      const request = JSON.parse(init.body) as { method: string };
      methods.push(request.method);
      const result = request.method === "getblockchaininfo"
        ? { chain: "main" }
        : request.method === "getblockhash" ? hex("a")
        : { hash: hex("a"), height: 1, merkleroot: hex("b"), chainwork: hex("c") };
      return { ok: true, status: 200, json: async () => ({ result, error: null }) };
    },
  });
  await reader.getBlockchainInfo();
  await reader.getBlockHash(1);
  await reader.getBlockHeader(hex("a"));
  assert.deepEqual(methods, ["getblockchaininfo", "getblockhash", "getblockheader"]);
});
