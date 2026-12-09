/**
 * ASTON Q0.5.1 — Sovereign issuer identity contract.
 *
 * Contract-only first slice. It validates stable tenant-scoped issuer identities
 * and explicit delegation envelopes; it does not enroll identities, persist state,
 * authorize a request by itself, or contact a KMS/HSM provider.
 *
 * Persistence must enforce issuer_id uniqueness within the tenant namespace and
 * append-only lifecycle history before this contract is used by a runtime service.
 */

export const ASTON_ISSUER_IDENTITY_SCHEMA = "aston.crypto.issuer-identity" as const;
export const ASTON_ISSUER_IDENTITY_VERSION = "1.0.0" as const;

export type IssuerIdentityStatus = "pending" | "active" | "suspended" | "revoked";
export type IssuerEnvironment = "development" | "staging" | "production";

export interface SovereignIssuerIdentity {
  schema: typeof ASTON_ISSUER_IDENTITY_SCHEMA;
  schema_version: typeof ASTON_ISSUER_IDENTITY_VERSION;
  tenant_id: string;
  issuer_id: string;
  status: IssuerIdentityStatus;
  created_at: string;
  activated_at: string | null;
  allowed_environments: IssuerEnvironment[];
  allowed_workloads: string[];
  allowed_purposes: string[];
}

export interface IssuerScopeRequest {
  tenant_id: string;
  issuer_id: string;
  environment: IssuerEnvironment;
  workload_id: string;
  purpose: string;
}

export interface IssuerDelegationGrant {
  schema: "aston.crypto.issuer-delegation";
  schema_version: "1.0.0";
  tenant_id: string;
  grant_id: string;
  delegator_issuer_id: string;
  delegate_issuer_id: string;
  allowed_environments: IssuerEnvironment[];
  allowed_workloads: string[];
  allowed_purposes: string[];
  valid_from: string;
  valid_until: string;
  approved_by: string;
  approval_reference: string;
  revoked_at: string | null;
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const ENVIRONMENTS: readonly IssuerEnvironment[] = ["development", "staging", "production"];
const IDENTITY_KEYS = [
  "schema", "schema_version", "tenant_id", "issuer_id", "status", "created_at",
  "activated_at", "allowed_environments", "allowed_workloads", "allowed_purposes",
] as const;
const DELEGATION_KEYS = [
  "schema", "schema_version", "tenant_id", "grant_id", "delegator_issuer_id",
  "delegate_issuer_id", "allowed_environments", "allowed_workloads",
  "allowed_purposes", "valid_from", "valid_until", "approved_by",
  "approval_reference", "revoked_at",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value;
}

function assertUniqueIdentifiers(value: unknown, field: string, min = 1): asserts value is string[] {
  if (!Array.isArray(value) || value.length < min || value.length > 128 ||
      value.some((entry) => typeof entry !== "string" || !ID.test(entry)) ||
      new Set(value).size !== value.length) {
    throw new TypeError(`aston_issuer_identity_${field}_invalid`);
  }
}

function assertExactKeys(value: Record<string, unknown>, keys: readonly string[], code: string): void {
  if (Object.keys(value).length !== keys.length ||
      Object.keys(value).some((key) => !keys.includes(key))) {
    throw new TypeError(code);
  }
}

/** Validates an immutable identity descriptor; caller-supplied IDs are never generated or trusted implicitly. */
export function assertSovereignIssuerIdentity(value: unknown): asserts value is SovereignIssuerIdentity {
  if (!isRecord(value)) throw new TypeError("aston_issuer_identity_invalid");
  assertExactKeys(value, IDENTITY_KEYS, "aston_issuer_identity_fields_invalid");
  if (value.schema !== ASTON_ISSUER_IDENTITY_SCHEMA ||
      value.schema_version !== ASTON_ISSUER_IDENTITY_VERSION ||
      typeof value.tenant_id !== "string" || !ID.test(value.tenant_id) ||
      typeof value.issuer_id !== "string" || !ID.test(value.issuer_id) ||
      !["pending", "active", "suspended", "revoked"].includes(String(value.status)) ||
      !isTimestamp(value.created_at) ||
      !(value.activated_at === null || isTimestamp(value.activated_at))) {
    throw new TypeError("aston_issuer_identity_descriptor_invalid");
  }
  if (value.status === "active" && value.activated_at === null) {
    throw new TypeError("aston_issuer_identity_activation_missing");
  }
  if (value.activated_at !== null && Date.parse(value.activated_at as string) < Date.parse(value.created_at as string)) {
    throw new TypeError("aston_issuer_identity_activation_before_creation");
  }
  assertUniqueIdentifiers(value.allowed_environments, "environments");
  if ((value.allowed_environments as string[]).some((item) => !ENVIRONMENTS.includes(item as IssuerEnvironment))) {
    throw new TypeError("aston_issuer_identity_environment_unknown");
  }
  assertUniqueIdentifiers(value.allowed_workloads, "workloads");
  assertUniqueIdentifiers(value.allowed_purposes, "purposes");
}

/** Fails closed unless the identity is active and every requested scope is explicitly granted. */
export function assertIssuerIdentityScope(
  identity: SovereignIssuerIdentity,
  request: IssuerScopeRequest,
): void {
  assertSovereignIssuerIdentity(identity);
  if (!request || request.tenant_id !== identity.tenant_id ||
      request.issuer_id !== identity.issuer_id) {
    throw new TypeError("aston_issuer_identity_scope_identity_mismatch");
  }
  if (identity.status !== "active") {
    throw new TypeError("aston_issuer_identity_not_active");
  }
  if (!ENVIRONMENTS.includes(request.environment) ||
      !identity.allowed_environments.includes(request.environment) ||
      typeof request.workload_id !== "string" || !ID.test(request.workload_id) ||
      !identity.allowed_workloads.includes(request.workload_id) ||
      typeof request.purpose !== "string" || !ID.test(request.purpose) ||
      !identity.allowed_purposes.includes(request.purpose)) {
    throw new TypeError("aston_issuer_identity_scope_not_granted");
  }
}

/** Validates explicit delegation and proves it is a strict subset of the delegator's active scope. */
export function assertIssuerDelegationGrant(
  value: unknown,
  delegator: SovereignIssuerIdentity,
): asserts value is IssuerDelegationGrant {
  assertSovereignIssuerIdentity(delegator);
  if (delegator.status !== "active") throw new TypeError("aston_issuer_delegator_not_active");
  if (!isRecord(value)) throw new TypeError("aston_issuer_delegation_invalid");
  assertExactKeys(value, DELEGATION_KEYS, "aston_issuer_delegation_fields_invalid");
  if (value.schema !== "aston.crypto.issuer-delegation" || value.schema_version !== "1.0.0" ||
      value.tenant_id !== delegator.tenant_id ||
      typeof value.grant_id !== "string" || !ID.test(value.grant_id) ||
      typeof value.delegator_issuer_id !== "string" || value.delegator_issuer_id !== delegator.issuer_id ||
      typeof value.delegate_issuer_id !== "string" || !ID.test(value.delegate_issuer_id) ||
      value.delegate_issuer_id === delegator.issuer_id ||
      !isTimestamp(value.valid_from) || !isTimestamp(value.valid_until) ||
      Date.parse(value.valid_from) >= Date.parse(value.valid_until) ||
      typeof value.approved_by !== "string" || !ID.test(value.approved_by) ||
      typeof value.approval_reference !== "string" || !ID.test(value.approval_reference) ||
      !(value.revoked_at === null || isTimestamp(value.revoked_at))) {
    throw new TypeError("aston_issuer_delegation_descriptor_invalid");
  }
  assertUniqueIdentifiers(value.allowed_environments, "delegation_environments");
  assertUniqueIdentifiers(value.allowed_workloads, "delegation_workloads");
  assertUniqueIdentifiers(value.allowed_purposes, "delegation_purposes");
  if ((value.allowed_environments as string[]).some((item) =>
    !delegator.allowed_environments.includes(item as IssuerEnvironment)) ||
      (value.allowed_workloads as string[]).some((item) => !delegator.allowed_workloads.includes(item)) ||
      (value.allowed_purposes as string[]).some((item) => !delegator.allowed_purposes.includes(item))) {
    throw new TypeError("aston_issuer_delegation_exceeds_parent_scope");
  }
  if (value.revoked_at !== null &&
      Date.parse(value.revoked_at as string) < Date.parse(value.valid_from as string)) {
    throw new TypeError("aston_issuer_delegation_revocation_before_validity");
  }
}

/** Restricted canonical JSON for stable identity and delegation evidence digests. */
export function canonicalizeIssuerTrustDescriptor(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(canonicalizeIssuerTrustDescriptor).join(",") + "]";
  const record = value as Record<string, unknown>;
  return "{" + Object.keys(record).sort().map((key) =>
    JSON.stringify(key) + ":" + canonicalizeIssuerTrustDescriptor(record[key])
  ).join(",") + "}";
}
