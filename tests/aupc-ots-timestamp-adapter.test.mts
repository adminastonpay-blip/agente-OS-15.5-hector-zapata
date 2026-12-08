import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { canonicalizeJson } from "../src/core/attestation.ts";
import {
  sha256Hex,
  type OtsBitcoinVerificationInput,
  type OtsBitcoinVerificationResult,
} from "../src/sdk/ots-verifier.ts";
import { verifyAupcTimestampProof } from "../src/sdk/aupc-ots-timestamp-adapter.ts";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const receipt = {
  payload: {
    receipt_type: "ASTON_AUPC",
    receipt_id: "ots-adapter-test-001",
    tenant_id: "tenant-test",
  },
  signature: "synthetic-test-signature",
};
const anchorTime = 1796500000;

async function fixture() {
  const receiptDigestSha256 = await sha256Hex(
    new TextEncoder().encode(canonicalizeJson(receipt)),
  );
  return {
    receiptDigestSha256,
    input: {
      proof: Uint8Array.from([1, 2, 3]),
      receipt,
      receiptDigestSha256,
      verifyAupcReceipt: async () => "VALID",
      bitcoin: {} as OtsBitcoinVerificationInput["bitcoin"],
      trustedCheckpoint: {
        network: "main",
        height: 100,
        blockHash: "a".repeat(64),
        chainwork: "b".repeat(64),
        genesisHash: "c".repeat(64),
      },
      policy: {
        policyId: "test-policy",
        policyVersion: "1",
        network: "main",
        genesisHash: "c".repeat(64),
        requiredConfirmations: 6,
      },
      otsProofEngine: async () => ({ status: "PENDING" as const }),
    } satisfies OtsBitcoinVerificationInput,
  };
}

function validResult(digest: string): OtsBitcoinVerificationResult {
  return {
    verification: "VALID",
    reason: "ots_anchor_confirmed",
    evidence: {
      receipt_digest_sha256: digest,
      ots_proof_sha256: "d".repeat(64),
      bitcoin_network: "main",
      anchor_block_height: 110,
      anchor_block_time_unix: anchorTime,
      timestamp_semantics: "bitcoin_header_time_estimate",
      aupc_signature_verified: true,
      anchor_block_hash: "e".repeat(64),
      active_tip_height: 115,
      active_tip_hash: "f".repeat(64),
      active_tip_chainwork: "1".repeat(64),
      confirmations_observed: 6,
      confirmations_required: 6,
      policy_id: "test-policy",
      policy_version: "1",
      checkpoint_height: 100,
      checkpoint_hash: "a".repeat(64),
      checkpoint_chainwork: "b".repeat(64),
    },
    nextState: {
      network: "main",
      checkpointHeight: 100,
      checkpointHash: "a".repeat(64),
      checkpointChainwork: "b".repeat(64),
      activeTipHeight: 115,
      activeTipHash: "f".repeat(64),
      activeTipChainwork: "1".repeat(64),
    },
  };
}

test("maps a fully verified OTS anchor to the AUPC timestamp contract", async () => {
  const { input, receiptDigestSha256 } = await fixture();
  const result = await verifyAupcTimestampProof(input, async () => validResult(receiptDigestSha256));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.timestamp.verified, true);
  assert.equal(result.timestamp.envelope_digest, receiptDigestSha256);
  assert.equal(result.timestamp.timestamp, new Date(anchorTime * 1000).toISOString());
  assert.equal(result.timestamp.semantics, "bitcoin_header_time_estimate");
  assert.equal(result.timestamp.confirmations_observed, 6);
  assert.equal(result.timestamp.source, "opentimestamps-bitcoin:main");
});

test("does not call the verifier when the declared envelope digest is wrong", async () => {
  const { input } = await fixture();
  let called = false;
  input.receiptDigestSha256 = "9".repeat(64);
  const result = await verifyAupcTimestampProof(input, async () => {
    called = true;
    return { verification: "INDETERMINATE", reason: "proof_pending" };
  });
  assert.deepEqual(result, {
    ok: false,
    verification: "INVALID",
    reason: "receipt_digest_mismatch",
  });
  assert.equal(called, false);
});

test("keeps pending OTS proofs INDETERMINATE", async () => {
  const { input } = await fixture();
  const result = await verifyAupcTimestampProof(input, async () => ({
    verification: "INDETERMINATE",
    reason: "proof_pending",
  }));
  assert.deepEqual(result, {
    ok: false,
    verification: "INDETERMINATE",
    reason: "proof_pending",
  });
});

test("never maps an incomplete VALID verifier result to verified timestamp", async () => {
  const { input, receiptDigestSha256 } = await fixture();
  const result = await verifyAupcTimestampProof(input, async () => ({
    ...validResult(receiptDigestSha256),
    evidence: {
      ...validResult(receiptDigestSha256).evidence,
      aupc_signature_verified: null,
    },
  }));
  assert.deepEqual(result, {
    ok: false,
    verification: "INDETERMINATE",
    reason: "timestamp_verifier_evidence_incomplete",
  });
});

test("rejects VALID evidence with inconsistent Bitcoin confirmation arithmetic", async () => {
  const { input, receiptDigestSha256 } = await fixture();
  const forged = validResult(receiptDigestSha256);
  if (forged.verification !== "VALID") throw new Error("fixture_invalid");
  forged.evidence.confirmations_observed = 99;
  const result = await verifyAupcTimestampProof(input, async () => forged);
  assert.deepEqual(result, {
    ok: false,
    verification: "INDETERMINATE",
    reason: "timestamp_verifier_evidence_incomplete",
  });
});

test("preserves an INVALID cryptographic OTS result", async () => {
  const { input } = await fixture();
  const result = await verifyAupcTimestampProof(input, async () => ({
    verification: "INVALID",
    reason: "proof_digest_mismatch",
  }));
  assert.deepEqual(result, {
    ok: false,
    verification: "INVALID",
    reason: "proof_digest_mismatch",
  });
});
