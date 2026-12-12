import test from "node:test";
import assert from "node:assert/strict";
import { isStagingRouteAllowed } from "../src/audit/staging-route-guard.ts";

test("audit-only staging allows only the required path and HTTP method pairs", () => {
  const profile = "21.6.3-audit-only-staging";
  assert.equal(isStagingRouteAllowed(profile, "/", "GET"), true);
  assert.equal(isStagingRouteAllowed(profile, "/health", "GET"), true);
  assert.equal(isStagingRouteAllowed(profile, "/v1/audit-target", "POST"), true);
  assert.equal(isStagingRouteAllowed(profile, "/", "POST"), false);
  assert.equal(isStagingRouteAllowed(profile, "/health", "POST"), false);
  assert.equal(isStagingRouteAllowed(profile, "/v1/audit-target", "GET"), false);
  assert.equal(isStagingRouteAllowed(profile, "/v1/audit-target", "OPTIONS"), false);
  assert.equal(isStagingRouteAllowed(profile, "/v1/etl/ingest", "POST"), false);
  assert.equal(isStagingRouteAllowed(profile, "/v1/rag/ingest", "POST"), false);
  assert.equal(isStagingRouteAllowed(profile, "/v1/rag/query", "POST"), false);
  assert.equal(isStagingRouteAllowed(profile, "/v1/chat", "POST"), false);
  assert.equal(isStagingRouteAllowed(profile, "/v1/engineering/audit/verify", "GET"), false);
});

test("legacy integration-staging route behavior is preserved", () => {
  const profile = "21.6.3-audit-staging";
  assert.equal(isStagingRouteAllowed(profile, "/v1/etl/ingest", "POST"), true);
  assert.equal(isStagingRouteAllowed(profile, "/v1/rag/query", "POST"), true);
});

test("production routing is not restricted by staging guard", () => {
  assert.equal(isStagingRouteAllowed("21.6.3-cf-audit", "/v1/chat", "POST"), true);
});
