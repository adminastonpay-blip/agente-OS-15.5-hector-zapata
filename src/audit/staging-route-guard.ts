const AUDIT_ONLY_STAGING_ALLOWED_PATHS = new Set([
  "/",
  "/health",
  "/v1/audit-target",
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
 * Production routing is unchanged. The audit-only profile has a deliberately
 * smaller allowlist than the legacy integration-staging profile.
 */
export function isStagingRouteAllowed(profile: string | undefined, path: string): boolean {
  const normalizedProfile = String(profile || "").toLowerCase();
  if (!normalizedProfile.includes("staging")) return true;

  const normalizedPath = path.replace(/\\/+$/, "") || "/";
  if (normalizedProfile.includes("audit-only-staging")) {
    return AUDIT_ONLY_STAGING_ALLOWED_PATHS.has(normalizedPath);
  }
  return STAGING_ALLOWED_PATHS.has(normalizedPath);
}
