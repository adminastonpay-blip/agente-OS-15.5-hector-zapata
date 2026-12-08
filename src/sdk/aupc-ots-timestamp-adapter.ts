import { canonicalizeJson } from "../core/attestation";
import {
  sha256Hex,
  verifyOtsBitcoinAnchor,
  type OtsBitcoinVerificationInput,
  type OtsBitcoinVerificationResult,
} from "./ots-verifier";

export type AupcTimestampVerificationResult =
  | {
      ok: true;
      timestamp: {
        verified: true;
        timestamp: string;
        envelope_digest: string;
        source: string;
        semantics: "bitcoin_header_time_estimate";
        anchor_block_height: number;
        confirmations_observed: number;
        confirmations_required: number;
      };
    }
  | {
      ok: false;
      verification: "INVALID" | "INDETERMINATE";
      reason: string;
    };

export type OtsAnchorVerifier = (
  input: OtsBitcoinVerificationInput,
) => Promise<OtsBitcoinVerificationResult>;

/**
 * Bridges the existing offline OTS + Bitcoin Core verifier to the AUPC
 * timestamp-verifier service response contract.
 *
 * This is an adapter, not an OTS engine, Bitcoin node, trust root, or service.
 * Callers must inject independently provisioned checkpoint/policy material,
 * a pinned OTS proof engine, a local Bitcoin Core reader, and trusted AUPC
 * signature verification. No caller-supplied "verified" flag is accepted.
 */
export async function verifyAupcTimestampProof(
  input: OtsBitcoinVerificationInput,
  verifyAnchor: OtsAnchorVerifier = verifyOtsBitcoinAnchor,
): Promise<AupcTimestampVerificationResult> {
  let envelopeDigest: string;
  try {
    envelopeDigest = await sha256Hex(
      new TextEncoder().encode(canonicalizeJson(input.receipt)),
    );
  } catch {
    return { ok: false, verification: "INVALID", reason: "receipt_malformed" };
  }

  if (envelopeDigest !== input.receiptDigestSha256) {
    return { ok: false, verification: "INVALID", reason: "receipt_digest_mismatch" };
  }

  let result: OtsBitcoinVerificationResult;
  try {
    result = await verifyAnchor(input);
  } catch {
    return { ok: false, verification: "INDETERMINATE", reason: "timestamp_verifier_unavailable" };
  }

  if (result.verification === "INVALID") {
    return { ok: false, verification: "INVALID", reason: result.reason };
  }
  if (result.verification !== "VALID") {
    return { ok: false, verification: "INDETERMINATE", reason: result.reason };
  }

  const evidence = result.evidence;
  if (evidence.receipt_digest_sha256 !== envelopeDigest ||
      evidence.aupc_signature_verified !== true ||
      evidence.bitcoin_network !== input.policy.network ||
      evidence.timestamp_semantics !== "bitcoin_header_time_estimate" ||
      typeof evidence.anchor_block_hash !== "string" || !/^[a-f0-9]{64}$/.test(evidence.anchor_block_hash) ||
      !Number.isSafeInteger(evidence.active_tip_height) ||
      (evidence.active_tip_height ?? -1) < (evidence.anchor_block_height ?? 0) ||
      !Number.isSafeInteger(evidence.anchor_block_time_unix) ||
      (evidence.anchor_block_time_unix ?? 0) <= 0 ||
      !Number.isSafeInteger(evidence.anchor_block_height) ||
      (evidence.anchor_block_height ?? -1) < 0 ||
      !Number.isSafeInteger(evidence.confirmations_observed) ||
      (evidence.confirmations_observed ?? 0) < evidence.confirmations_required ||
      evidence.confirmations_required < 1 ||
      evidence.confirmations_observed !== (evidence.active_tip_height! - evidence.anchor_block_height! + 1)) {
    return { ok: false, verification: "INDETERMINATE", reason: "timestamp_verifier_evidence_incomplete" };
  }

  return {
    ok: true,
    timestamp: {
      verified: true,
      timestamp: new Date(evidence.anchor_block_time_unix! * 1000).toISOString(),
      envelope_digest: envelopeDigest,
      source: "opentimestamps-bitcoin:" + input.policy.network,
      semantics: "bitcoin_header_time_estimate",
      anchor_block_height: evidence.anchor_block_height!,
      confirmations_observed: evidence.confirmations_observed!,
      confirmations_required: evidence.confirmations_required,
    },
  };
}
