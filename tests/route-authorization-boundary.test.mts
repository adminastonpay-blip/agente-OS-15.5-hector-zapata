import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
const access = readFileSync(new URL("../src/security/mvsp-access.ts", import.meta.url), "utf8");
const stagingAudit = readFileSync(new URL("../src/audit/staging-endpoint.ts", import.meta.url), "utf8");

function position(source: string, fragment: string): number {
  const found = source.indexOf(fragment);
  assert.notEqual(found, -1, `expected source fragment: ${fragment}`);
  return found;
}

test("central API authorization executes before every ordinary route handler", () => {
  const guard = position(worker, "const access = authorizeApiRequest(req, path, identity);");
  const handlers = [
    "handleETLIngest(req, env, identity, json)",
    "handleIssuerLifecycle(path, req, env, identity, json)",
    "handleProofIssue(path, req, env, identity, json)",
    "handleProofVerify(path, req, env, json)",
    "handleEngineeringAuditAnchorVerification(path, req, env, identity, json, traceContext)",
    "handleEngineeringAuditVerification(path, req, env, identity, json, traceContext)",
    "handleEngineeringHealth(path, req, env, identity, json, traceContext)",
    "handleEngineering(path, req, env, identity, json)",
    "handleRisk(path, req, env, identity, json)",
    "handleGovernedAgents(path, req, env, identity, json)",
    "handleProvenance(path, req, env, identity, json)",
    "handleInfra(path, req, env, identity, json)",
    "handleEconomy(path, req, env, identity, json)",
    "handleDefense(path, req, env, identity, json)",
    "handleFactory(path, req, env, identity, json)",
    "handleSovereign(path, req, env, identity, json)",
    "handleV21(path, req, env, identity, json)",
  ];
  for (const handler of handlers) {
    assert.ok(position(worker, handler) > guard, `${handler} must remain behind central authorization`);
  }
});

test("staging audit is the only explicit pre-guard route and has its own gates", () => {
  const auditCall = position(worker, "const auditResponse = await handleStagingAudit(req, env, handleChat);");
  const guard = position(worker, "const access = authorizeApiRequest(req, path, identity);");
  assert.ok(auditCall < guard, "staging audit exception must remain explicit and reviewable");
  assert.match(stagingAudit, /env\.AUDIT_ENABLED !== "true"/);
  assert.match(stagingAudit, /DEPLOY_PROFILE[\s\S]*includes\("staging"\)/);
  assert.match(stagingAudit, /env\.AUDIT_SECRET/);
  assert.match(stagingAudit, /x-audit-token/);
  assert.match(stagingAudit, /equalSecret\(supplied, env\.AUDIT_SECRET\)/);
  assert.match(stagingAudit, /env\.SAFETY\.get/);
  assert.match(stagingAudit, /policy\.status !== "allowed"/);
});

test("public API access remains an explicit path allowlist, not a wildcard", () => {
  assert.match(access, /const PUBLIC_READ_PATHS = new Set\(\[/);
  assert.match(access, /const PUBLIC_POST_PATHS = new Set\(\[/);
  assert.doesNotMatch(access, /PUBLIC_(?:READ|POST)_PATHS\s*=\s*new Set\(\s*\[\s*"\*"/);
  assert.match(access, /identity\.method === "public" && hasPresentedCredentials\(req\)/);
});
