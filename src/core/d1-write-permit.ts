import type { Env, Identity } from "../types";
import {
  canonicalizeJson,
  importEd25519PrivateKey,
  importEd25519PublicKey,
  sha256Hex,
  signAttestation,
  verifyAttestation,
  type AttestationEnvelope,
} from "./attestation";

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const ACTOR = /^[A-Za-z0-9][A-Za-z0-9._:@+-]{0,255}$/;
const DIGEST = /^[a-f0-9]{64}$/;

export interface D1WritePermitPayload {
  schema: "aston.control-gate.d1-write-permit.v1";
  permit_id: string;
  tenant_id: string;
  actor_id: string;
  action_type: string;
  target_id: string;
  action_digest: string;
  policy_digest: string;
  approval_id: string | null;
  approval_digest: string | null;
  issued_at: string;
  expires_at: string;
}

export interface D1WritePermit {
  envelope: AttestationEnvelope;
  payload: D1WritePermitPayload;
}

/** Issues a signed permit only after the caller has established policy and approval state. */
export async function signD1WritePermit(
  env: Env,
  identity: Identity,
  action: { action_type: string; target_id: string; payload: unknown },
  governance: { policy_digest: string; approval_id?: string; approval_digest?: string },
): Promise<D1WritePermit> {
  if (identity.method === "public" || !identity.tenant || !identity.actor ||
      !ID.test(identity.tenant) || !ACTOR.test(identity.actor) ||
      !/^[A-Z][A-Z0-9_]{2,63}$/.test(action.action_type) || !ID.test(action.target_id) ||
      !DIGEST.test(governance.policy_digest) ||
      !governance.approval_id || !ID.test(governance.approval_id) ||
      !governance.approval_digest || !DIGEST.test(governance.approval_digest)) {
    throw new TypeError("d1_write_permit_claims_invalid");
  }
  if (!env.CONTROL_GATE_D1_SIGNING_KEY_PKCS8_B64URL || !env.CONTROL_GATE_D1_KEY_ID) {
    throw new Error("control_gate_d1_signing_unavailable");
  }
  const actionDigest = await sha256Hex(canonicalizeJson({
    action_type: action.action_type,
    target_id: action.target_id,
    payload: action.payload,
  }));
  const now = Date.now();
  const payload: D1WritePermitPayload = {
    schema: "aston.control-gate.d1-write-permit.v1",
    permit_id: crypto.randomUUID(),
    tenant_id: identity.tenant,
    actor_id: identity.actor,
    action_type: action.action_type,
    target_id: action.target_id,
    action_digest: actionDigest,
    policy_digest: governance.policy_digest,
    approval_id: governance.approval_id ?? null,
    approval_digest: governance.approval_digest ?? null,
    issued_at: new Date(now).toISOString(),
    expires_at: new Date(now + 60_000).toISOString(),
  };
  const keyBytes = Uint8Array.from(atob(env.CONTROL_GATE_D1_SIGNING_KEY_PKCS8_B64URL.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - env.CONTROL_GATE_D1_SIGNING_KEY_PKCS8_B64URL.length % 4) % 4)), (c) => c.charCodeAt(0));
  const privateKey = await importEd25519PrivateKey(keyBytes);
  const envelope = await signAttestation(payload, privateKey, env.CONTROL_GATE_D1_KEY_ID, payload.permit_id);
  return { envelope, payload };
}

/** D1 adapter-side verification: signature, tenant, actor, exact action and expiry are mandatory. */
export async function verifyD1WritePermit(
  env: Env,
  permit: unknown,
  expected: { tenant_id: string; actor_id: string; action_type: string; target_id: string; payload: unknown },
): Promise<D1WritePermitPayload | null> {
  if (!permit || typeof permit !== "object" || Array.isArray(permit) ||
      !env.CONTROL_GATE_D1_PUBLIC_KEY_B64URL) return null;
  const value = permit as Record<string, unknown>;
  const envelope = value.envelope as AttestationEnvelope | undefined;
  const payload = value.payload as D1WritePermitPayload | undefined;
  if (!envelope || !payload || payload.schema !== "aston.control-gate.d1-write-permit.v1" ||
      !ID.test(payload.permit_id) || !ID.test(payload.tenant_id) || !ACTOR.test(payload.actor_id) ||
      !DIGEST.test(payload.action_digest) || !DIGEST.test(payload.policy_digest) ||
      !payload.approval_id || !ID.test(payload.approval_id) ||
      !payload.approval_digest || !DIGEST.test(payload.approval_digest)) return null;
  try {
    const base64 = env.CONTROL_GATE_D1_PUBLIC_KEY_B64URL.replace(/-/g, "+").replace(/_/g, "/");
    const publicBytes = Uint8Array.from(atob(base64 + "=".repeat((4 - base64.length % 4) % 4)), (c) => c.charCodeAt(0));
    const publicKey = await importEd25519PublicKey(publicBytes);
    if ((env.CONTROL_GATE_D1_KEY_ID && envelope.key_id !== env.CONTROL_GATE_D1_KEY_ID) ||
        !(await verifyAttestation(envelope, publicKey)) ||
        canonicalizeJson(envelope.payload) !== canonicalizeJson(payload)) return null;
    const now = Date.now();
    const issued = Date.parse(payload.issued_at);
    const expires = Date.parse(payload.expires_at);
    if (!Number.isFinite(issued) || !Number.isFinite(expires) || issued > now + 5_000 ||
        expires <= now || expires - issued > 60_000 ||
        payload.tenant_id !== expected.tenant_id || payload.actor_id !== expected.actor_id ||
        payload.action_type !== expected.action_type || payload.target_id !== expected.target_id) return null;
    const digest = await sha256Hex(canonicalizeJson({
      action_type: expected.action_type,
      target_id: expected.target_id,
      payload: expected.payload,
    }));
    return digest === payload.action_digest ? payload : null;
  } catch {
    return null;
  }
}
