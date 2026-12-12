import test from "node:test";
import assert from "node:assert/strict";
import { isStagingRouteAllowed } from "../src/audit/staging-route-guard.ts";

test("audit-only staging allows only health and the protected audit endpoint", () => {
  const profile = "21.6.3-audit-only-staging";
  assert.equal(isStagingRouteAllowed(profile, "/"), true);
  assert.equal(isStagingRouteAllowed(profile, "/health"), true);
  assert.equal(isStagingRouteAllowed(profile, "/v1/audit-target"), true);
  assert.equal(isStagingRouteAllowed(profile, "/v1/etl/ingest"), false);
  assert.equal(isStagingRouteAllowed(profile, "/v1/rag/ingest"), false);
  assert.equal(isStagingRouteAllowed(profile, "/v1/rag/query"), false);
  assert.equal(isStagingRouteAllowed(profile, "/v1/chat"), false);
  assert.equal(isStagingRouteAllowed(profile, "/v1/engineering/audit/verify"), false);
});

test("legacy integration-staging route behavior is preserved", () => {
  const profile = "21.6.3-audit-staging";
  assert.equal(isStagingRouteAllowed(profile, "/v1/etl/ingest"), true);
  assert.equal(isStagingRouteAllowed(profile, "/v1/rag/query"), true);
});

test("production routing is not restricted by staging guard", () => {
  assert.equal(isStagingRouteAllowed("21.6.3-cf-audit", "/v1/chat"), true);
});
