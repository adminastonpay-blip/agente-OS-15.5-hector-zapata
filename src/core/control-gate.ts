import type { Env, Identity } from "../types";
import type { MissionTokenPayload } from "./mission-token";
import { canonicalizeJson, sha256Hex } from "./attestation";
import { signD1WritePermit, type D1WritePermit } from "./d1-write-permit";
import { RateLimiter } from "./rate-limiter";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type InferenceScope = "chat" | "embeddings" | "tts" | "extraction" | "recovery_diagnosis";

const INFERENCE_PERMIT_TTL_MS = 60_000;
const issuedPermits = new WeakMap<object, { action: InferenceScope; payload: string; model: string; expiresAt: number }>();

declare const permitBrand: unique symbol;
export interface InferencePermit {
  readonly [permitBrand]: true;
}

export type GateResult =
  | { ok: true; permit: InferencePermit }
  | { ok: false; status: 403 | 429 | 503; reason: string; policy?: unknown };

/**
 * Accepts only identities produced by the existing authentication boundary.
 * Caller-supplied tenant/user fields are never trusted here.
 */
export class ControlGate {
  constructor(private readonly env: Env) {}


  /**
   * Atomically claims a verified Recovery token before any policy evaluation
   * or inference. The tenant selects the DO partition; the signed jti is the key.
   */
  async consumeMissionToken(payload: MissionTokenPayload): Promise<
    { ok: true } | { ok: false; status: 403 | 503; reason: string }
  > {
    if (payload.action !== "recovery_diagnosis" || !payload.tenantId || !payload.jti) {
      return { ok: false, status: 403, reason: "mission_token_scope_invalid" };
    }
    const namespace = this.env.REPLAY_GUARD;
    if (!namespace) {
      return { ok: false, status: 503, reason: "mission_replay_guard_unavailable" };
    }
    try {
      const stub = namespace.get(namespace.idFromName("recovery-replay:" + payload.tenantId));
      const response = await stub.fetch("https://replay.internal/consume", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jti: payload.jti, exp: payload.exp }),
      });
      if (response.status === 409) {
        return { ok: false, status: 403, reason: "mission_token_replay" };
      }
      if (!response.ok) {
        return { ok: false, status: 503, reason: "mission_replay_guard_unavailable" };
      }
      const result = await response.json<{ fresh?: boolean }>().catch((): { fresh?: boolean } => ({}));
      return result.fresh === true
        ? { ok: true }
        : { ok: false, status: 403, reason: "mission_token_replay" };
    } catch {
      return { ok: false, status: 503, reason: "mission_replay_guard_unavailable" };
    }
  }


  /**
   * Authorizes a narrowly-scoped D1 write. Human approvals are verified from the
   * SafetyInterlock's immutable decision record before a signed permit is issued.
   */
  async authorizeD1Write(
    identity: Identity,
    action: { action_type: string; target_id: string; payload: unknown },
    approvalId?: string,
  ): Promise<
    | { ok: true; permit: D1WritePermit }
    | { ok: false; status: 403 | 409 | 503; reason: string; approval_id?: string }
  > {
    if (!identity || identity.method === "public" || !identity.actor?.trim() ||
        !identity.tenant?.trim() || !Array.isArray(identity.roles) ||
        !action || typeof action.action_type !== "string" ||
        typeof action.target_id !== "string" || !action.target_id.trim()) {
      return { ok: false, status: 403, reason: "verified_d1_write_identity_required" };
    }
    const safety = this.env.SAFETY;
    if (!safety) return { ok: false, status: 503, reason: "safety_interlock_unavailable" };
    const tenantKey = identity.tenant.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
    const stub = safety.get(safety.idFromName(`${tenantKey}::safety`));
    const actionDigest = await sha256Hex(canonicalizeJson({
      action_type: action.action_type, target_id: action.target_id, payload: action.payload,
    }));

    if (approvalId) {
      let response: Response;
      try {
        response = await stub.fetch("https://safety.internal/approval/verify", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ approval_id: approvalId }),
        });
      } catch {
        return { ok: false, status: 503, reason: "safety_approval_verification_unavailable" };
      }
      const evidence = await response.json<{
        tenant_id?: string; action_digest?: string; policy_digest?: string; approval_digest?: string;
      }>().catch((): { tenant_id?: string; action_digest?: string; policy_digest?: string; approval_digest?: string } => ({}));
      if (!response.ok || evidence.tenant_id !== identity.tenant ||
          evidence.action_digest !== actionDigest ||
          typeof evidence.policy_digest !== "string" ||
          typeof evidence.approval_digest !== "string") {
        return { ok: false, status: response.status === 409 ? 409 : 403, reason: "human_approval_not_verified_for_exact_action" };
      }
      try {
        const permit = await signD1WritePermit(this.env, identity, action, {
          policy_digest: evidence.policy_digest,
          approval_id: approvalId,
          approval_digest: evidence.approval_digest,
        });
        return { ok: true, permit };
      } catch {
        return { ok: false, status: 503, reason: "control_gate_d1_signing_unavailable" };
      }
    }

    let evaluation: Response;
    try {
      evaluation = await stub.fetch("https://safety.internal/evaluate", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: {
            tool: "d1_write",
            args: {
              action_type: action.action_type,
              target_id: action.target_id,
              action_digest: actionDigest,
            },
            context: { objective: "authorize one tenant-scoped local D1 write" },
          },
          identity,
        }),
      });
    } catch {
      return { ok: false, status: 503, reason: "safety_policy_evaluation_unavailable" };
    }
    const decision = await evaluation.json<{ status?: string; policy?: unknown; approval_id?: string }>()
      .catch((): { status?: string; policy?: unknown; approval_id?: string } => ({}));
    if (!evaluation.ok) return { ok: false, status: 503, reason: "safety_policy_evaluation_failed" };
    if (decision.status === "pending_approval" && decision.approval_id) {
      return { ok: false, status: 409, reason: "human_approval_required", approval_id: decision.approval_id };
    }
    if (decision.status !== "allowed" || !decision.policy) {
      return { ok: false, status: 403, reason: "safety_policy_denied" };
    }
    try {
      const policyDigest = await sha256Hex(canonicalizeJson(decision.policy));
      const permit = await signD1WritePermit(this.env, identity, action, { policy_digest: policyDigest });
      return { ok: true, permit };
    } catch {
      return { ok: false, status: 503, reason: "control_gate_d1_signing_unavailable" };
    }
  }

  async authorizeAction(
    payload: MissionTokenPayload,
    actionContent: string
  ): Promise<GateResult> {
    if (payload.action !== "recovery_diagnosis" ||
        !payload.tenantId?.trim() || !payload.sub?.trim() ||
        typeof actionContent !== "string" || !actionContent.trim() ||
        actionContent.length > 16_000) {
      return { ok: false, status: 403, reason: "invalid_recovery_action" };
    }
    if (!this.env.AI || !this.env.SAFETY) {
      return { ok: false, status: 503, reason: "control_gate_binding_unavailable" };
    }

    const identity: Identity = {
      actor: payload.sub,
      method: "access",
      tenant: payload.tenantId,
      roles: ["recovery_diagnosis"],
      clearance: "confidential",
    };
    const contentHash = await this.sha256(actionContent);
    try {
      const safetyStub = this.env.SAFETY.get(
        this.env.SAFETY.idFromName("aston-recovery-safety:" + payload.tenantId)
      );
      const evaluation = await safetyStub.fetch("https://safety.internal/evaluate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: {
            tool: "recovery_diagnosis",
            args: { mission_id: payload.missionId, content_sha256: contentHash },
            context: { objective: "authorize recovery diagnosis", mission_id: payload.missionId },
          },
          identity,
        }),
      });
      const decision = await evaluation.json<{ status?: string; policy?: unknown }>()
        .catch((): { status?: string; policy?: unknown } => ({}));
      if (!evaluation.ok || decision.status !== "allowed") {
        return {
          ok: false,
          status: evaluation.ok ? 403 : 503,
          reason: decision.status === "pending_approval"
            ? "human_approval_required"
            : decision.status === "denied"
              ? "safety_policy_denied"
              : "safety_evaluation_failed",
          policy: decision.policy,
        };
      }

      const rate = await new RateLimiter(this.env).check(payload.tenantId, "recovery_diagnosis", 5, 60_000);
      if (!rate.allowed) {
        return {
          ok: false,
          status: rate.unavailable ? 503 : 429,
          reason: rate.unavailable ? "rate_limiter_unavailable" : "rate_limit_exceeded",
        };
      }
      const model = this.env.CHAT_MODEL;
      if (!model || !model.startsWith("@cf/")) {
        return { ok: false, status: 503, reason: "approved_recovery_model_not_configured" };
      }
      const permit = Object.freeze({});
      issuedPermits.set(permit, { action: "recovery_diagnosis", payload: actionContent, model, expiresAt: Date.now() + INFERENCE_PERMIT_TTL_MS });
      return { ok: true, permit: permit as unknown as InferencePermit };
    } catch {
      return { ok: false, status: 503, reason: "control_gate_unavailable" };
    }
  }

  /**
   * Issues a one-use capability for non-chat model operations.
   * The identity must come from resolveIdentity; raw tenant strings are never accepted.
   */
  async authorizeInference(
    identity: Identity,
    action: "embeddings" | "tts" | "extraction",
    payload: Record<string, unknown>,
    model: string
  ): Promise<GateResult> {
    if (
      !identity ||
      identity.method === "public" ||
      !identity.actor?.trim() ||
      !identity.tenant?.trim() ||
      !Array.isArray(identity.roles) ||
      !identity.clearance ||
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload) ||
      !model.startsWith("@cf/")
    ) {
      return { ok: false, status: 403, reason: "verified_inference_identity_required" };
    }
    const safety = this.env.SAFETY;
    if (!this.env.AI || !safety) {
      return { ok: false, status: 503, reason: "control_gate_binding_unavailable" };
    }
    const serialized = JSON.stringify(payload);
    if (!serialized || serialized.length > 32_000) {
      return { ok: false, status: 403, reason: "inference_payload_too_large" };
    }
    try {
      const safetyStub = safety.get(safety.idFromName("aston-model-safety:" + identity.tenant));
      const evaluation = await safetyStub.fetch("https://safety.internal/evaluate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: {
            tool: action === "embeddings" ? "model_embeddings" : action === "extraction" ? "model_extraction" : "model_tts",
            args: {
              model,
              payload: serialized.slice(0, 8_000),
              payload_sha256: await this.sha256(serialized),
            },
            context: { objective: action === "embeddings" ? "authorize tenant-scoped embeddings" : action === "extraction" ? "authorize structured document extraction" : "authorize text-to-speech" },
          },
          identity,
        }),
      });
      const decision = await evaluation.json<{ status?: string; policy?: unknown }>()
        .catch((): { status?: string; policy?: unknown } => ({}));
      if (!evaluation.ok || decision.status !== "allowed") {
        return {
          ok: false,
          status: evaluation.ok ? 403 : 503,
          reason: decision.status === "pending_approval" ? "human_approval_required"
            : decision.status === "denied" ? "safety_policy_denied" : "safety_evaluation_failed",
          policy: decision.policy,
        };
      }
      const rate = await new RateLimiter(this.env).check(identity.tenant, action);
      if (!rate.allowed) {
        return { ok: false, status: rate.unavailable ? 503 : 429,
          reason: rate.unavailable ? "rate_limiter_unavailable" : "rate_limit_exceeded" };
      }
      const permit = Object.freeze({});
      issuedPermits.set(permit, { action, payload: serialized, model, expiresAt: Date.now() + INFERENCE_PERMIT_TTL_MS });
      return { ok: true, permit: permit as unknown as InferencePermit };
    } catch {
      return { ok: false, status: 503, reason: "control_gate_unavailable" };
    }
  }

  async authorizeChat(identity: Identity, messages: ChatMessage[], modelOverride?: string): Promise<GateResult> {
    if (
      !identity ||
      identity.method === "public" ||
      !identity.actor?.trim() ||
      !identity.tenant?.trim() ||
      !Array.isArray(identity.roles) ||
      !identity.clearance
    ) {
      return { ok: false, status: 403, reason: "verified_identity_required" };
    }

    const safetyNamespace = this.env.SAFETY;
    if (!this.env.AI || !safetyNamespace) {
      return { ok: false, status: 503, reason: "control_gate_binding_unavailable" };
    }

    if (!Array.isArray(messages) || messages.length === 0) {
      return { ok: false, status: 403, reason: "invalid_inference_payload" };
    }

    const payload = JSON.stringify(messages);
    if (payload.length > 32_000) {
      return { ok: false, status: 403, reason: "inference_payload_too_large" };
    }

    try {
      const safetyStub = safetyNamespace.get(
        safetyNamespace.idFromName("aston-chat-safety")
      );
      const userMessage = [...messages].reverse().find((item) => item.role === "user");
      const evaluation = await safetyStub.fetch("https://safety.internal/evaluate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: {
            tool: "chat_completion",
            args: {
              message: userMessage?.content ?? "",
              payload_sha256: await this.sha256(payload),
            },
            context: { objective: "authorize chat model inference" },
          },
          identity,
        }),
      });

      const decision = await evaluation
        .json<{ status?: string; policy?: unknown }>()
        .catch((): { status?: string; policy?: unknown } => ({}));
      if (!evaluation.ok || decision.status !== "allowed") {
        return {
          ok: false,
          status: evaluation.ok ? 403 : 503,
          reason: decision.status === "pending_approval"
            ? "human_approval_required"
            : decision.status === "denied"
              ? "safety_policy_denied"
              : "safety_evaluation_failed",
          policy: decision.policy,
        };
      }

      const rate = await new RateLimiter(this.env).check(identity.tenant, "chat");
      if (!rate.allowed) {
        return {
          ok: false,
          status: rate.unavailable ? 503 : 429,
          reason: rate.unavailable ? "rate_limiter_unavailable" : "rate_limit_exceeded",
        };
      }

      const model = modelOverride || this.env.CHAT_MODEL;
      if (!model || !model.startsWith("@cf/")) {
        return { ok: false, status: 503, reason: "approved_chat_model_not_configured" };
      }

      const permit = Object.freeze({});
      issuedPermits.set(permit, { action: "chat", payload, model, expiresAt: Date.now() + INFERENCE_PERMIT_TTL_MS });
      return { ok: true, permit: permit as unknown as InferencePermit };
    } catch {
      return { ok: false, status: 503, reason: "control_gate_unavailable" };
    }
  }

  private async sha256(value: string): Promise<string> {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
}

/** Internal capability consumption: one permit, one exact payload, one inference. */
export function consumeInferencePermit(
  permit: InferencePermit,
  action: InferenceScope,
  payload: string,
  model: string
): boolean {
  if (!permit || typeof permit !== "object") return false;
  const issued = issuedPermits.get(permit as object);
  if (!issued || issued.action !== action || issued.payload !== payload || issued.model !== model) {
    return false;
  }
  if (Date.now() >= issued.expiresAt) {
    issuedPermits.delete(permit as object);
    return false;
  }
  issuedPermits.delete(permit as object);
  return true;
}
