import { canonicalizeJson } from "../core/attestation";

/**
 * Offline OpenTimestamps + Bitcoin Core verification adapter.
 *
 * This module does not parse OTS binary proofs itself. It requires a
 * regulator-selected, audited OTS engine that verifies the complete OTS
 * operation graph against the supplied SHA-256 digest without network access.
 * It then independently checks every returned Bitcoin attestation against a
 * loopback Bitcoin Core node, a separately provisioned checkpoint and a
 * caller-governed confirmation policy.
 *
 * No ASTON service, calendar, explorer, DNS lookup or remote RPC is used here.
 */

export type OtsVerificationStatus = "VALID" | "INVALID" | "INDETERMINATE";

export interface OtsBitcoinAttestation {
  /** Bitcoin block height asserted by the verified OTS proof. */
  blockHeight: number;
  /** 32-byte Merkle root in Bitcoin Core display hex byte order. */
  merkleRoot: string;
}

export type OtsProofInspection =
  | { status: "PENDING" }
  | { status: "INVALID"; reason: "digest_mismatch" | "malformed_proof" | "cryptographic_proof_invalid" }
  | { status: "ANCHORED"; attestations: OtsBitcoinAttestation[] };

/**
 * Implement with a pinned/audited OpenTimestamps verifier (for example, the
 * official opentimestamps-client). The implementation MUST:
 * - parse the .ots bytes, not trust metadata supplied beside them;
 * - recompute the OTS file-hash commitment and compare it to expectedDigest;
 * - execute and validate the complete operation graph;
 * - return PENDING only for a structurally valid proof with no Bitcoin
 *   attestation yet;
 * - return ANCHORED only for cryptographically valid Bitcoin attestations;
 * - never contact calendars, explorers, DNS or any remote service.
 */
export type OtsProofEngine = (input: {
  proof: Uint8Array;
  expectedDigest: Uint8Array;
}) => Promise<OtsProofInspection>;

export interface BitcoinCoreBlockchainInfo {
  chain: string;
  blocks: number;
  headers: number;
  bestblockhash: string;
  chainwork: string;
  verificationprogress: number;
  initialblockdownload: boolean;
  warnings?: string | string[];
}

export interface BitcoinCoreBlockHeader {
  hash: string;
  height: number;
  merkleroot: string;
  chainwork: string;
  /** Consensus header time; approximate and not an exact wall-clock creation time. */
  time: number;
}

export interface BitcoinCoreReader {
  getBlockchainInfo(): Promise<BitcoinCoreBlockchainInfo>;
  getBlockHash(height: number): Promise<string>;
  getBlockHeader(hash: string): Promise<BitcoinCoreBlockHeader>;
}

export interface TrustedBitcoinCheckpoint {
  network: "main" | "test" | "signet" | "regtest";
  height: number;
  blockHash: string;
  chainwork: string;
  genesisHash: string;
}

export interface OtsBitcoinPolicy {
  policyId: string;
  policyVersion: string;
  network: TrustedBitcoinCheckpoint["network"];
  genesisHash: string;
  requiredConfirmations: number;
  minimumVerificationProgress?: number;
}

export interface OtsBitcoinAntiRollbackState {
  network: TrustedBitcoinCheckpoint["network"];
  checkpointHeight: number;
  checkpointHash: string;
  checkpointChainwork: string;
  activeTipHeight: number;
  activeTipHash: string;
  activeTipChainwork: string;
}

export type AupcReceiptVerificationStatus = "VALID" | "INVALID" | "INDETERMINATE";

export type AupcReceiptVerifier = (input: {
  receipt: unknown;
  receiptDigestSha256: string;
  /** Bitcoin header time is approximate; it is not an exact wall-clock creation time. */
  bitcoinBlockTime: string;
  anchorBlockHeight: number;
  anchorBlockHash: string;
}) => Promise<AupcReceiptVerificationStatus>;

export interface OtsBitcoinVerificationInput {
  proof: Uint8Array;
  /** Complete signed AUPC envelope; its digest is recomputed locally. */
  receipt: unknown;
  /** SHA-256 of UTF-8(canonicalizeJson(complete signed AUPC envelope)). */
  receiptDigestSha256: string;
  /** Must verify the same receipt's signature, Trust Bundle and key lifecycle. */
  verifyAupcReceipt: AupcReceiptVerifier;
  bitcoin: BitcoinCoreReader;
  /** Must be provisioned and authenticated independently of this package. */
  trustedCheckpoint: TrustedBitcoinCheckpoint;
  /** Must be locally approved/versioned; this adapter does not authenticate policy signatures. */
  policy: OtsBitcoinPolicy;
  otsProofEngine: OtsProofEngine;
  antiRollbackState?: OtsBitcoinAntiRollbackState;
}

export interface OtsBitcoinVerificationEvidence {
  receipt_digest_sha256: string;
  ots_proof_sha256: string;
  bitcoin_network: string | null;
  anchor_block_height: number | null;
  anchor_block_time_unix: number | null;
  timestamp_semantics: "bitcoin_header_time_estimate" | null;
  aupc_signature_verified: boolean | null;
  anchor_block_hash: string | null;
  active_tip_height: number | null;
  active_tip_hash: string | null;
  active_tip_chainwork: string | null;
  confirmations_observed: number | null;
  confirmations_required: number;
  policy_id: string;
  policy_version: string;
  checkpoint_height: number;
  checkpoint_hash: string;
  checkpoint_chainwork: string;
}

export type OtsBitcoinVerificationResult =
  | {
      verification: "VALID";
      reason: "ots_anchor_confirmed";
      evidence: OtsBitcoinVerificationEvidence;
      nextState: OtsBitcoinAntiRollbackState;
    }
  | {
      verification: "INVALID";
      reason: "receipt_digest_invalid" | "receipt_malformed" | "receipt_digest_mismatch" |
        "aupc_signature_invalid" | "proof_malformed" | "proof_digest_mismatch" |
        "ots_cryptographic_proof_invalid" | "ots_anchor_malformed" | "ots_merkle_root_mismatch";
      evidence?: Partial<OtsBitcoinVerificationEvidence>;
    }
  | {
      verification: "INDETERMINATE";
      reason: "proof_pending" | "ots_verifier_unavailable" | "bitcoin_node_unavailable" |
        "bitcoin_node_unsynchronized" | "bitcoin_network_mismatch" | "policy_invalid" | "aupc_signature_unavailable" |
        "aupc_signature_indeterminate" | "checkpoint_unavailable" |
        "checkpoint_mismatch" | "anti_rollback_state_invalid" | "checkpoint_rollback_detected" |
        "bitcoin_tip_rollback_detected" |
        "bitcoin_anchor_not_active" | "bitcoin_confirmations_insufficient";
      evidence?: Partial<OtsBitcoinVerificationEvidence>;
    };

const HEX_32 = /^[a-f0-9]{64}$/;
const MAX_PROOF_BYTES = 8 * 1024 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function validCheckpoint(value: TrustedBitcoinCheckpoint): boolean {
  return !!value &&
    ["main", "test", "signet", "regtest"].includes(value.network) &&
    Number.isSafeInteger(value.height) && value.height >= 0 &&
    HEX_32.test(value.blockHash) &&
    HEX_32.test(value.chainwork) &&
    HEX_32.test(value.genesisHash);
}

function validPolicy(value: OtsBitcoinPolicy): boolean {
  return !!value && typeof value.policyId === "string" && value.policyId.length > 0 &&
    typeof value.policyVersion === "string" && value.policyVersion.length > 0 &&
    ["main", "test", "signet", "regtest"].includes(value.network) &&
    HEX_32.test(value.genesisHash) &&
    Number.isSafeInteger(value.requiredConfirmations) && value.requiredConfirmations >= 1 &&
    (value.minimumVerificationProgress === undefined ||
      (Number.isFinite(value.minimumVerificationProgress) &&
        value.minimumVerificationProgress >= 0.9999 && value.minimumVerificationProgress <= 1));
}

function normalizedWarnings(value: string | string[] | undefined): string[] {
  if (typeof value === "string") return value.trim() ? [value.trim()] : [];
  return Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.trim().length > 0) : [];
}

function evidenceBase(input: OtsBitcoinVerificationInput, proofDigest: string): OtsBitcoinVerificationEvidence {
  return {
    receipt_digest_sha256: input.receiptDigestSha256,
    ots_proof_sha256: proofDigest,
    bitcoin_network: null,
    anchor_block_height: null,
    anchor_block_time_unix: null,
    timestamp_semantics: null,
    aupc_signature_verified: null,
    anchor_block_hash: null,
    active_tip_height: null,
    active_tip_hash: null,
    active_tip_chainwork: null,
    confirmations_observed: null,
    confirmations_required: input.policy.requiredConfirmations,
    policy_id: input.policy.policyId,
    policy_version: input.policy.policyVersion,
    checkpoint_height: input.trustedCheckpoint.height,
    checkpoint_hash: input.trustedCheckpoint.blockHash,
    checkpoint_chainwork: input.trustedCheckpoint.chainwork,
  };
}

function indeterminate(
  reason: Extract<OtsBitcoinVerificationResult, { verification: "INDETERMINATE" }>["reason"],
  evidence?: Partial<OtsBitcoinVerificationEvidence>,
): OtsBitcoinVerificationResult {
  return { verification: "INDETERMINATE", reason, ...(evidence ? { evidence } : {}) };
}

function invalid(
  reason: Extract<OtsBitcoinVerificationResult, { verification: "INVALID" }>["reason"],
  evidence?: Partial<OtsBitcoinVerificationEvidence>,
): OtsBitcoinVerificationResult {
  return { verification: "INVALID", reason, ...(evidence ? { evidence } : {}) };
}

function validAntiRollbackState(value: OtsBitcoinAntiRollbackState): boolean {
  return !!value && ["main", "test", "signet", "regtest"].includes(value.network) &&
    Number.isSafeInteger(value.checkpointHeight) && value.checkpointHeight >= 0 &&
    HEX_32.test(value.checkpointHash) && HEX_32.test(value.checkpointChainwork) &&
    Number.isSafeInteger(value.activeTipHeight) && value.activeTipHeight >= 0 &&
    HEX_32.test(value.activeTipHash) && HEX_32.test(value.activeTipChainwork);
}

function compareChainwork(left: string, right: string): number {
  const a = BigInt("0x" + left);
  const b = BigInt("0x" + right);
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Verify an OTS proof against a caller-owned offline OTS engine and local
 * Bitcoin Core reader. A valid result requires both a verified OTS proof and
 * an active-chain inclusion with the policy's confirmation depth.
 */
export async function verifyOtsBitcoinAnchor(
  input: OtsBitcoinVerificationInput,
): Promise<OtsBitcoinVerificationResult> {
  if (!(input.proof instanceof Uint8Array) || input.proof.byteLength === 0 ||
      input.proof.byteLength > MAX_PROOF_BYTES) {
    return invalid("proof_malformed");
  }
  if (typeof input.receiptDigestSha256 !== "string" || !HEX_32.test(input.receiptDigestSha256)) {
    return invalid("receipt_digest_invalid");
  }
  if (!isRecord(input.receipt)) return invalid("receipt_malformed");
  let computedReceiptDigest: string;
  try {
    computedReceiptDigest = await sha256Hex(new TextEncoder().encode(canonicalizeJson(input.receipt)));
  } catch {
    return invalid("receipt_malformed");
  }
  if (computedReceiptDigest !== input.receiptDigestSha256) return invalid("receipt_digest_mismatch");
  if (!validCheckpoint(input.trustedCheckpoint)) return indeterminate("checkpoint_unavailable");
  if (!validPolicy(input.policy)) return indeterminate("policy_invalid");
  if (input.policy.network !== input.trustedCheckpoint.network ||
      input.policy.genesisHash !== input.trustedCheckpoint.genesisHash) {
    return indeterminate("checkpoint_mismatch");
  }
  if (input.antiRollbackState && !validAntiRollbackState(input.antiRollbackState)) {
    return indeterminate("anti_rollback_state_invalid");
  }
  if (input.antiRollbackState &&
      (input.antiRollbackState.network !== input.trustedCheckpoint.network ||
        input.trustedCheckpoint.height < input.antiRollbackState.checkpointHeight)) {
    return indeterminate("checkpoint_rollback_detected");
  }

  const proofDigest = await sha256Hex(input.proof);
  const evidence = evidenceBase(input, proofDigest);
  const expectedDigest = Uint8Array.from(
    computedReceiptDigest.match(/../g)!.map((byte) => Number.parseInt(byte, 16)),
  );

  let inspection: OtsProofInspection;
  try {
    inspection = await input.otsProofEngine({ proof: input.proof.slice(), expectedDigest });
  } catch {
    return indeterminate("ots_verifier_unavailable", evidence);
  }
  if (!isRecord(inspection) || typeof inspection.status !== "string") {
    return indeterminate("ots_verifier_unavailable", evidence);
  }
  if (inspection.status === "INVALID") {
    if (inspection.reason === "digest_mismatch") return invalid("proof_digest_mismatch", evidence);
    if (inspection.reason === "malformed_proof") return invalid("proof_malformed", evidence);
    return invalid("ots_cryptographic_proof_invalid", evidence);
  }
  if (inspection.status === "PENDING") return indeterminate("proof_pending", evidence);
  if (inspection.status !== "ANCHORED" || !Array.isArray(inspection.attestations) ||
      inspection.attestations.length === 0) {
    return invalid("proof_malformed", evidence);
  }

  let chain: BitcoinCoreBlockchainInfo;
  let genesisHash: string;
  let checkpointActiveHash: string;
  let checkpointHeader: BitcoinCoreBlockHeader;
  try {
    [chain, genesisHash, checkpointActiveHash] = await Promise.all([
      input.bitcoin.getBlockchainInfo(),
      input.bitcoin.getBlockHash(0),
      input.bitcoin.getBlockHash(input.trustedCheckpoint.height),
    ]);
    checkpointHeader = await input.bitcoin.getBlockHeader(input.trustedCheckpoint.blockHash);
  } catch {
    return indeterminate("bitcoin_node_unavailable", evidence);
  }

  if (chain.chain !== input.policy.network || genesisHash !== input.policy.genesisHash) {
    return indeterminate("bitcoin_network_mismatch", { ...evidence, bitcoin_network: chain.chain });
  }
  const minimumProgress = input.policy.minimumVerificationProgress ?? 0.9999;
  if (!Number.isSafeInteger(chain.blocks) || !Number.isSafeInteger(chain.headers) ||
      chain.blocks < 0 || chain.headers < chain.blocks ||
      chain.initialblockdownload !== false || chain.blocks !== chain.headers ||
      !Number.isFinite(chain.verificationprogress) || chain.verificationprogress < minimumProgress ||
      normalizedWarnings(chain.warnings).length > 0 ||
      !HEX_32.test(chain.bestblockhash) || !HEX_32.test(chain.chainwork)) {
    return indeterminate("bitcoin_node_unsynchronized", {
      ...evidence, bitcoin_network: chain.chain, active_tip_height: chain.blocks,
      active_tip_hash: chain.bestblockhash,
    });
  }

  let activeTipHash: string;
  let activeTipHeader: BitcoinCoreBlockHeader;
  try {
    activeTipHash = await input.bitcoin.getBlockHash(chain.blocks);
    activeTipHeader = await input.bitcoin.getBlockHeader(activeTipHash);
  } catch {
    return indeterminate("bitcoin_node_unavailable", evidence);
  }
  if (activeTipHash !== chain.bestblockhash || activeTipHeader.hash !== activeTipHash ||
      activeTipHeader.height !== chain.blocks || activeTipHeader.chainwork !== chain.chainwork) {
    return indeterminate("bitcoin_node_unsynchronized", {
      ...evidence, bitcoin_network: chain.chain, active_tip_height: chain.blocks,
      active_tip_hash: chain.bestblockhash,
    });
  }

  if (chain.blocks < input.trustedCheckpoint.height ||
      checkpointActiveHash !== input.trustedCheckpoint.blockHash ||
      checkpointHeader.hash !== input.trustedCheckpoint.blockHash ||
      checkpointHeader.height !== input.trustedCheckpoint.height ||
      checkpointHeader.chainwork !== input.trustedCheckpoint.chainwork) {
    return indeterminate("checkpoint_mismatch", {
      ...evidence, bitcoin_network: chain.chain, active_tip_height: chain.blocks,
      active_tip_hash: chain.bestblockhash,
    });
  }

  if (input.antiRollbackState) {
    try {
      const priorCheckpointHash = await input.bitcoin.getBlockHash(input.antiRollbackState.checkpointHeight);
      if (priorCheckpointHash !== input.antiRollbackState.checkpointHash) {
        return indeterminate("checkpoint_rollback_detected", evidence);
      }
      const priorCheckpointHeader = await input.bitcoin.getBlockHeader(input.antiRollbackState.checkpointHash);
      const checkpointWorkOrder = compareChainwork(
        input.trustedCheckpoint.chainwork,
        input.antiRollbackState.checkpointChainwork,
      );
      if (priorCheckpointHeader.chainwork !== input.antiRollbackState.checkpointChainwork ||
          (input.trustedCheckpoint.height === input.antiRollbackState.checkpointHeight && checkpointWorkOrder !== 0) ||
          (input.trustedCheckpoint.height > input.antiRollbackState.checkpointHeight && checkpointWorkOrder <= 0)) {
        return indeterminate("checkpoint_rollback_detected", evidence);
      }

      if (chain.blocks < input.antiRollbackState.activeTipHeight) {
        return indeterminate("bitcoin_tip_rollback_detected", evidence);
      }
      const priorTipHash = await input.bitcoin.getBlockHash(input.antiRollbackState.activeTipHeight);
      if (priorTipHash !== input.antiRollbackState.activeTipHash) {
        return indeterminate("bitcoin_tip_rollback_detected", evidence);
      }
      const priorTipHeader = await input.bitcoin.getBlockHeader(input.antiRollbackState.activeTipHash);
      const tipWorkOrder = compareChainwork(chain.chainwork, input.antiRollbackState.activeTipChainwork);
      if (priorTipHeader.chainwork !== input.antiRollbackState.activeTipChainwork ||
          (chain.blocks === input.antiRollbackState.activeTipHeight && tipWorkOrder !== 0) ||
          (chain.blocks > input.antiRollbackState.activeTipHeight && tipWorkOrder <= 0)) {
        return indeterminate("bitcoin_tip_rollback_detected", evidence);
      }
    } catch {
      return indeterminate("bitcoin_tip_rollback_detected", evidence);
    }
  }

  for (const attestation of inspection.attestations) {
    if (!isRecord(attestation) || !Number.isSafeInteger(attestation.blockHeight) ||
        (attestation.blockHeight as number) < 0 ||
        typeof attestation.merkleRoot !== "string" || !HEX_32.test(attestation.merkleRoot)) {
      return invalid("ots_anchor_malformed", evidence);
    }

    let activeBlockHash: string;
    let activeHeader: BitcoinCoreBlockHeader;
    try {
      activeBlockHash = await input.bitcoin.getBlockHash(attestation.blockHeight as number);
      activeHeader = await input.bitcoin.getBlockHeader(activeBlockHash);
    } catch {
      return indeterminate("bitcoin_node_unavailable", evidence);
    }

    if (activeHeader.hash !== activeBlockHash || activeHeader.height !== attestation.blockHeight) {
      return indeterminate("bitcoin_anchor_not_active", evidence);
    }
    if (!Number.isSafeInteger(activeHeader.time) || activeHeader.time <= 0 || activeHeader.time > 0xffffffff) {
      return indeterminate("bitcoin_node_unsynchronized", evidence);
    }
    if (activeHeader.merkleroot !== attestation.merkleRoot) {
      return invalid("ots_merkle_root_mismatch", {
        ...evidence, bitcoin_network: chain.chain, anchor_block_height: attestation.blockHeight as number,
        anchor_block_hash: activeBlockHash, active_tip_height: chain.blocks,
        active_tip_hash: chain.bestblockhash,
      });
    }

    const confirmations = chain.blocks - (attestation.blockHeight as number) + 1;
    if (confirmations < 1) return indeterminate("bitcoin_anchor_not_active", evidence);
    const anchorEvidence: OtsBitcoinVerificationEvidence = {
      ...evidence,
      bitcoin_network: chain.chain,
      anchor_block_height: attestation.blockHeight as number,
      anchor_block_hash: activeBlockHash,
      active_tip_height: chain.blocks,
      active_tip_hash: chain.bestblockhash,
      active_tip_chainwork: chain.chainwork,
      confirmations_observed: confirmations,
      anchor_block_time_unix: activeHeader.time,
      timestamp_semantics: "bitcoin_header_time_estimate",
      aupc_signature_verified: null,
    };
    if (confirmations >= input.policy.requiredConfirmations) {
      let aupcStatus: AupcReceiptVerificationStatus;
      try {
        aupcStatus = await input.verifyAupcReceipt({
          receipt: input.receipt,
          receiptDigestSha256: computedReceiptDigest,
          bitcoinBlockTime: new Date(activeHeader.time * 1000).toISOString(),
          anchorBlockHeight: attestation.blockHeight as number,
          anchorBlockHash: activeBlockHash,
        });
      } catch {
        return indeterminate("aupc_signature_unavailable", anchorEvidence);
      }
      if (aupcStatus === "INVALID") {
        return invalid("aupc_signature_invalid", { ...anchorEvidence, aupc_signature_verified: false });
      }
      if (aupcStatus !== "VALID") {
        return indeterminate("aupc_signature_indeterminate", { ...anchorEvidence, aupc_signature_verified: null });
      }
      return {
        verification: "VALID",
        reason: "ots_anchor_confirmed",
        evidence: { ...anchorEvidence, aupc_signature_verified: true },
        nextState: {
          network: input.trustedCheckpoint.network,
          checkpointHeight: input.trustedCheckpoint.height,
          checkpointHash: input.trustedCheckpoint.blockHash,
          checkpointChainwork: input.trustedCheckpoint.chainwork,
          activeTipHeight: chain.blocks,
          activeTipHash: chain.bestblockhash,
          activeTipChainwork: chain.chainwork,
        },
      };
    }
  }

  return indeterminate("bitcoin_confirmations_insufficient", {
    ...evidence, bitcoin_network: chain.chain, active_tip_height: chain.blocks,
    active_tip_hash: chain.bestblockhash,
  });
}

/** Minimal JSON-RPC surface used by this verifier; all methods are read-only. */
export interface BitcoinCoreRpcOptions {
  endpoint: string;
  authorization?: string;
  fetchImpl?: (url: string, init: {
    method: "POST";
    headers: Record<string, string>;
    body: string;
    redirect: "error";
  }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
}

export function createLocalBitcoinCoreReader(options: BitcoinCoreRpcOptions): BitcoinCoreReader {
  const endpoint = new URL(options.endpoint);
  const host = endpoint.hostname.replace(/^\[|\]$/g, "");
  if (endpoint.protocol !== "http:" || !["127.0.0.1", "::1"].includes(host) ||
      endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new TypeError("bitcoin_rpc_endpoint_must_be_loopback_http");
  }
  if (options.authorization && /[\r\n]/.test(options.authorization)) {
    throw new TypeError("bitcoin_rpc_authorization_invalid");
  }
  const configuredFetch = options.fetchImpl ??
    ((globalThis as unknown as { fetch?: BitcoinCoreRpcOptions["fetchImpl"] }).fetch);
  if (!configuredFetch) throw new TypeError("bitcoin_rpc_fetch_unavailable");
  const requestFetch = configuredFetch;

  async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (options.authorization) headers.authorization = options.authorization;
    const response = await requestFetch(endpoint.toString(), {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "1.0", id: "aston-hito6-readonly", method, params }),
      redirect: "error",
    });
    if (!response.ok) throw new Error("bitcoin_rpc_http_" + response.status);
    const payload = await response.json();
    if (!isRecord(payload) || payload.error !== null || !("result" in payload)) {
      throw new Error("bitcoin_rpc_response_invalid");
    }
    return payload.result as T;
  }

  return {
    getBlockchainInfo: () => rpc<BitcoinCoreBlockchainInfo>("getblockchaininfo"),
    getBlockHash: (height) => rpc<string>("getblockhash", [height]),
    getBlockHeader: (hash) => rpc<BitcoinCoreBlockHeader>("getblockheader", [hash, true]),
  };
}

/** SHA-256 helper shared by tests and callers preparing proof metadata. */
export async function sha256Hex(input: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", input);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
