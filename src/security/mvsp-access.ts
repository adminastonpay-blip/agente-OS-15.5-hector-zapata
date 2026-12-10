import type { Identity } from "../types";

export type ApiAccessDecision =
  | { allowed: true }
  | { allowed: false; status: 401 | 403; error: "authentication_required" | "invalid_credentials" | "privileged_role_required" };

const PUBLIC_READ_PATHS = new Set([
  "/", "/health", "/v1/capabilities", "/v1/models", "/v1/voice/profiles",
  "/v1/risk/status", "/v1/defense/status", "/v1/infra/status",
  "/v1/economy/status", "/v1/provenance/status", "/v1/sovereign/status",
  "/v1/sovereign/tenant", "/v1/crypto/pq", "/v1/ai/routes",
]);

// These POST routes are intentionally public and do not mutate tenant data,
// policy, infrastructure, or agent execution state.
const PUBLIC_POST_PATHS = new Set([
  "/chat", "/v1/chat", "/chat/stream", "/v1/chat/stream",
  "/v1/solve", "/v1/tts", "/v1/speech", "/v1/voice",
  "/v1/risk/score", "/v1/defense/triage", "/v1/constitution/check",
  "/v1/economy/quote", "/v1/crypto/identity", "/v1/crypto/sign",
  "/v1/validate", "/v1/proof/verify",
]);

export type TrustedTenantPlan = "free" | "pro" | "sovereign" | "gov";

export function planFromTrustedIdentity(identity: Identity): TrustedTenantPlan {
  if (identity.plan) return identity.plan;
  if (identity.clearance === "secret" && identity.method !== "public") return "gov";
  if (
    identity.method !== "public" &&
    (identity.roles.includes("admin") || identity.roles.includes("executor"))
  ) return "sovereign";
  return "free";
}

export function anonymousIdentity(): Identity {
  return {
    actor: "public",
    method: "public",
    tenant: "public",
    roles: ["viewer"],
    clearance: "public",
    plan: "free",
  };
}

function hasPresentedCredentials(req: Request): boolean {
  return Boolean(
    req.headers.get("Cf-Access-Jwt-Assertion") ||
    req.headers.get("Authorization") ||
    req.headers.get("X-Sensor-Key")
  );
}

function isPrivileged(identity: Identity): boolean {
  return identity.method !== "public" &&
    (identity.roles.includes("admin") || identity.roles.includes("executor"));
}

/**
 * Central API boundary:
 * - public endpoints are an explicit allowlist;
 * - private reads require a verified identity;
 * - ordinary non-public writes require an authenticated admin/executor;
 * - policy writes require the dedicated policy_admin role;
 * - invalid supplied credentials never silently downgrade to public access.
 */
export function authorizeApiRequest(
  req: Request,
  path: string,
  identity: Identity
): ApiAccessDecision {
  if (identity.method === "public" && hasPresentedCredentials(req)) {
    return { allowed: false, status: 401, error: "invalid_credentials" };
  }

  const method = req.method.toUpperCase();
  // Issuer identity history is a privileged, explicitly scoped read.
  // Keep this check before the generic authenticated-read allowance.
  if (method === "GET" && path === "/v1/issuer-identities/history") {
    if (identity.method === "public") return { allowed: false, status: 401, error: "authentication_required" };
    return identity.method === "access" && (identity.roles.includes("issuer_admin") || identity.roles.includes("approver") || identity.roles.includes("issuer_auditor"))
      ? { allowed: true }
      : { allowed: false, status: 403, error: "privileged_role_required" };
  }

  if (method === "GET" || method === "HEAD") {
    if (PUBLIC_READ_PATHS.has(path)) return { allowed: true };
    if (identity.method === "public") {
      return { allowed: false, status: 401, error: "authentication_required" };
    }
    return { allowed: true };
  }

  if (method === "POST" && PUBLIC_POST_PATHS.has(path)) {
    return { allowed: true };
  }

  // Issuer lifecycle operations use narrowly scoped, independently authenticated roles.
  if (method === "GET" && path === "/v1/issuer-identities/history") {
    if (identity.method === "public") return { allowed: false, status: 401, error: "authentication_required" };
    return identity.method === "access" && (identity.roles.includes("issuer_admin") || identity.roles.includes("approver") || identity.roles.includes("issuer_auditor"))
      ? { allowed: true }
      : { allowed: false, status: 403, error: "privileged_role_required" };
  }
  if (method === "POST" && path === "/v1/issuer-identities/approve") {
    if (identity.method === "public") return { allowed: false, status: 401, error: "authentication_required" };
    return identity.method === "access" && identity.roles.includes("approver")
      ? { allowed: true }
      : { allowed: false, status: 403, error: "privileged_role_required" };
  }
  if (method === "POST" && path === "/v1/issuer-identities/commit") {
    if (identity.method === "public") return { allowed: false, status: 401, error: "authentication_required" };
    return identity.method === "access" && identity.roles.includes("issuer_admin")
      ? { allowed: true }
      : { allowed: false, status: 403, error: "privileged_role_required" };
  }

  // Policy mutation is a dedicated governance capability, not a generic
  // admin/executor write. The role must come from the verified identity.
  if (path === "/v1/access/policies" && method === "POST") {
    if (identity.method === "public") {
      return { allowed: false, status: 401, error: "authentication_required" };
    }
    if (!identity.roles.includes("policy_admin")) {
      return { allowed: false, status: 403, error: "privileged_role_required" };
    }
    return { allowed: true };
  }

  if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") {
    if (identity.method === "public") {
      return { allowed: false, status: 401, error: "authentication_required" };
    }
    if (!isPrivileged(identity)) {
      return { allowed: false, status: 403, error: "privileged_role_required" };
    }
    return { allowed: true };
  }

  // Unsupported methods are left to route handlers to return their normal 404/405.
  return { allowed: true };
}
