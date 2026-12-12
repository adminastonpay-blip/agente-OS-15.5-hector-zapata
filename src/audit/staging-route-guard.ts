const AUDIT_ONLY_STAGING_METHODS = new Map([
  ["/", "GET"],
  ["/health", "GET"],
  ["/v1/audit-target", "POST"],
]);

const STAGING_ALLOWED_PATHS = new Set([
  "/",
  "/health",
  "/v1/engineering/health",
  "/v1/engineering/audit/verify",
  "/v1/audit-target",
  "/v1/audit/anchor/verify",
  "/v1/etl/ingest",
  // RAG is enabled only on the integration staging profile.
  "/v1/rag/ingest",
  "/v1/rag/query",
]);

/**
 * Production routing is unchanged. The audit-only profile restricts both
 * paths and HTTP methods; the legacy integration-staging profile retains its
 * existing path allowlist until it is separately reconciled.
 */
export function isStagingRouteAllowed(
  profile: string | undefined,
  path: string,
  method = "GET"
): boolean {
  const normalizedProfile = String(profile || "").toLowerCase();
  if (!normalizedProfile.includes("staging")) return true;

  const normalizedPath = path.replace(/\/+$/, "") || "/";
  if (normalizedProfile.includes("audit-only-staging")) {
    return AUDIT_ONLY_STAGING_METHODS.get(normalizedPath) === String(method).toUpperCase();
  }
  return STAGING_ALLOWED_PATHS.has(normalizedPath);
}
