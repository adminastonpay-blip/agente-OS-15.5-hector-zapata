import {
  verifyAupcEvidencePackage,
  type AupcEvidencePackage,
  type IndependentTrustProvider,
} from "../sdk/independent-regulator";
import type { Env } from "../types";
import type { AupcPublicKeyRecord, AupcTrustedTimestamp } from "../core/aupc-verifier";

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const DIGEST = /^[a-f0-9]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function validPublicKey(value: unknown, expectedKeyId: string): value is AupcPublicKeyRecord {
  if (!isRecord(value)) return false;
  return value.key_id === expectedKeyId &&
    value.algorithm === "Ed25519" &&
    ["active", "retired", "revoked"].includes(String(value.status)) &&
    typeof value.public_key_raw_b64url === "string" &&
    /^[A-Za-z0-9_-]{43}$/.test(value.public_key_raw_b64url) &&
    typeof value.valid_from === "string" && Number.isFinite(Date.parse(value.valid_from)) &&
    (value.valid_until === null ||
      (typeof value.valid_until === "string" && Number.isFinite(Date.parse(value.valid_until)))) &&
    (value.revoked_at === null ||
      (typeof value.revoked_at === "string" && Number.isFinite(Date.parse(value.revoked_at)))) &&
    (value.compromise_effective_at === null ||
      (typeof value.compromise_effective_at === "string" &&
        Number.isFinite(Date.parse(value.compromise_effective_at))));
}

function validTimestamp(value: unknown): value is AupcTrustedTimestamp {
  return isRecord(value) &&
    value.verified === true &&
    typeof value.timestamp === "string" && Number.isFinite(Date.parse(value.timestamp)) &&
    typeof value.envelope_digest === "string" && DIGEST.test(value.envelope_digest) &&
    typeof value.source === "string" && value.source.length > 0 && value.source.length <= 256;
}

function validRequest(value: unknown): value is {
  schema_version: "1.0.0";
  evidence_package: AupcEvidencePackage;
} {
  if (!isRecord(value) ||
      Object.keys(value).some((key) => key !== "schema_version" && key !== "evidence_package") ||
      value.schema_version !== "1.0.0" ||
      !isRecord(value.evidence_package) ||
      Object.keys(value.evidence_package).some((key) =>
        !["schema_version", "receipt", "timestamp_proof", "trust_bundle_ref"].includes(key))) {
    return false;
  }
  const pkg = value.evidence_package;
  if (pkg.schema_version !== "1.0.0" ||
      !isRecord(pkg.receipt) ||
      !("timestamp_proof" in pkg) ||
      (pkg.trust_bundle_ref !== undefined &&
        (typeof pkg.trust_bundle_ref !== "string" || pkg.trust_bundle_ref.length > 256))) {
    return false;
  }
  const payload = pkg.receipt.payload;
  return isRecord(payload) &&
    payload.receipt_type === "ASTON_AUPC" &&
    typeof payload.receipt_id === "string" && ID.test(payload.receipt_id) &&
    typeof payload.tenant_id === "string" && payload.tenant_id.length > 0;
}

/**
 * Public, read-only verification endpoint. The request carries evidence, never
 * trust anchors. Trust and timestamp decisions come only from dedicated
 * service bindings; missing dependencies produce INDETERMINATE/503.
 */
export async function handleProofVerify(
  path: string,
  req: Request,
  env: Env,
  json: (data: unknown, status?: number) => Response,
): Promise<Response | null> {
  if (path !== "/v1/proof/verify") return null;
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const body = await req.json<unknown>().catch(() => null);
  if (!validRequest(body)) return json({ ok: false, error: "invalid_evidence_package" }, 400);

  const receipt = body.evidence_package.receipt;
  const payload = receipt.payload as Record<string, unknown>;
  const receiptId = payload.receipt_id as string;
  if (!env.AUPC_TRUST_REGISTRY || !env.AUPC_TIMESTAMP_VERIFIER) {
    return json({
      ok: false,
      verification: "INDETERMINATE",
      receipt_id: receiptId,
      reason: "verification_trust_dependencies_unavailable",
      limitations: ["No configured independent key registry and timestamp-proof verifier are available."],
    }, 503);
  }

  const trust: IndependentTrustProvider = {
    async resolvePublicKey(keyId) {
      if (!ID.test(keyId)) return null;
      let response: Response;
      try {
        response = await env.AUPC_TRUST_REGISTRY!.fetch(
          "https://aston-trust-registry.internal/v1/keys/resolve",
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              key_id: keyId,
              trust_bundle_ref: body.evidence_package.trust_bundle_ref ?? null,
            }),
          },
        );
      } catch {
        throw new Error("key_registry_unavailable");
      }
      if (!response.ok) {
        if (response.status === 404) return null;
        throw new Error("key_registry_unavailable");
      }
      const result = await response.json<unknown>().catch(() => null);
      if (!isRecord(result) || result.ok !== true || !validPublicKey(result.key, keyId)) {
        throw new Error("key_registry_unavailable");
      }
      return result.key;
    },
    async verifyTimestampProof(input) {
      let response: Response;
      try {
        response = await env.AUPC_TIMESTAMP_VERIFIER!.fetch(
          "https://aston-timestamp-verifier.internal/v1/timestamps/verify",
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              receipt_id: receiptId,
              envelope: input.receipt,
              proof: input.proof,
            }),
          },
        );
      } catch {
        throw new Error("timestamp_unavailable");
      }
      if (!response.ok) throw new Error("timestamp_unavailable");
      const result = await response.json<unknown>().catch(() => null);
      if (!isRecord(result) || result.ok !== true || !validTimestamp(result.timestamp)) {
        throw new Error("timestamp_unavailable");
      }
      return result.timestamp;
    },
  };

  const result = await verifyAupcEvidencePackage(body.evidence_package, trust);
  const dependencyUnavailable = [
    "key_registry_unavailable",
    "timestamp_unavailable",
    "verification_dependency_unavailable",
  ].includes(result.reason);
  return json({
    ok: result.verification === "VALID",
    verification: result.verification,
    receipt_id: result.receipt_id,
    verifier: { name: "ASTON AUPC verifier", version: "1.0.0" },
    signature_valid: result.signature_valid,
    key_status: result.key_status,
    reason: result.reason,
    limitations: [
      ...result.limitations,
      "This hosted endpoint is a convenience verifier, not an independent trust authority.",
      "A valid signature does not prove that the referenced external action occurred.",
    ],
  }, dependencyUnavailable ? 503 : 200);
}
