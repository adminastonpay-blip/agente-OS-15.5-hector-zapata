import type { Env, Identity } from "../types";
import { issueSafetyApproverToken } from "../core/safety-approver-token";
import {
  deterministicTriage,
  proposeMitigation,
  deepInvestigate,
  persistIncident,
  listIncidents,
  gateMitigation,
  normalizeEvidence,
  type Incident,
} from "../defense/autodefense";

export async function handleDefense(
  path: string,
  req: Request,
  env: Env,
  identity: Identity,
  json: (d: unknown, s?: number) => Response
): Promise<Response | null> {
  // Full pipeline in one call
  if (path === "/v1/defense/ingest" && req.method === "POST") {
    const body = await req.json<any>().catch(() => ({}));
    const evidence = normalizeEvidence(body);
    if (!evidence.length) return json({ ok: false, error: "evidence or message required" }, 400);

    const triage = deterministicTriage(evidence);
    const id = `inc_${crypto.randomUUID().slice(0, 12)}`;
    const now = Date.now();

    let incident: Incident = {
      id,
      tenant: identity.tenant || "default",
      title: String(body.title || evidence[0].value).slice(0, 120),
      severity: triage.severity,
      status: triage.auto_close ? "false_positive" : "triaged",
      evidence,
      triage,
      created_at: now,
      updated_at: now,
    };

    // Deep investigate only if not auto-closed benign
    if (!triage.auto_close && (triage.label === "suspicious" || triage.label === "malicious")) {
      incident.status = "investigating";
      try {
        incident.investigation = await deepInvestigate(env, identity, incident);
      } catch (e: any) {
        incident.investigation = `investigate_error: ${String(e?.message || e).slice(0, 120)}`;
      }
    }

    const mitigation = proposeMitigation(triage, evidence);
    incident.mitigation = mitigation;

    let gate: any = { status: "skipped", message: "no mitigation needed" };
    if (!triage.auto_close) {
      incident.status = "mitigating";
      gate = await gateMitigation(env, identity, mitigation, incident);
      if (gate.status === "pending_approval") incident.status = "pending_approval";
      else if (gate.status === "allowed") incident.status = "closed";
      else if (gate.status === "denied") incident.status = "open";
    }

    incident.updated_at = Date.now();
    await persistIncident(env, incident);

    return json({
      ok: true,
      incident: {
        id: incident.id,
        severity: incident.severity,
        status: incident.status,
        triage: incident.triage,
        investigation: incident.investigation,
        mitigation: incident.mitigation,
      },
      gate,
      principles: {
        deterministic_first: true,
        human_in_the_loop_high_impact: true,
        no_magic_shield: true,
      },
    });
  }

  if (path === "/v1/defense/triage" && req.method === "POST") {
    const body = await req.json<any>().catch(() => ({}));
    const evidence = normalizeEvidence(body);
    if (!evidence.length) return json({ ok: false, error: "evidence required" }, 400);
    return json({ ok: true, triage: deterministicTriage(evidence) });
  }

  if (path === "/v1/defense/investigate" && req.method === "POST") {
    const body = await req.json<any>().catch(() => ({}));
    const evidence = normalizeEvidence(body);
    if (!evidence.length) return json({ ok: false, error: "evidence required" }, 400);
    const triage = deterministicTriage(evidence);
    const incident: Incident = {
      id: `tmp_${Date.now()}`,
      tenant: identity.tenant || "default",
      title: "adhoc",
      severity: triage.severity,
      status: "investigating",
      evidence,
      triage,
      created_at: Date.now(),
      updated_at: Date.now(),
    };
    const investigation = await deepInvestigate(env, identity, incident);
    return json({
      ok: true,
      triage,
      investigation,
      mitigation: proposeMitigation(triage, evidence),
    });
  }

  if (path === "/v1/defense/incidents" && req.method === "GET") {
    const items = await listIncidents(env, identity);
    return json({
      ok: true,
      count: items.length,
      incidents: items.map((i) => ({
        id: i.id,
        title: i.title,
        severity: i.severity,
        status: i.status,
        created_at: i.created_at,
        updated_at: i.updated_at,
      })),
    });
  }

  // Human decision: only a verified Cloudflare Access identity with the explicit approver role may sign a short-lived token.
  if (path === "/v1/defense/approve" && req.method === "POST") {
    if (!env.SAFETY) return json({ ok: false, error: "SAFETY DO not bound" }, 503);
    if (identity.method !== "access" || !identity.actor || !identity.tenant ||
        !Array.isArray(identity.roles) || !identity.roles.includes("approver")) {
      return json({ ok: false, error: "verified_human_approver_role_required" }, 403);
    }
    const body = await req.json<unknown>().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ ok: false, error: "invalid_approval_request" }, 400);
    }
    const request = body as Record<string, unknown>;
    if (typeof request.approval_id !== "string" || !request.approval_id.trim() ||
        request.approval_id.length > 128 ||
        (request.approved !== undefined && typeof request.approved !== "boolean")) {
      return json({ ok: false, error: "invalid_approval_request" }, 400);
    }
    const approval_id = request.approval_id;
    const approved = request.approved ?? true;
    const stub = env.SAFETY.get(env.SAFETY.idFromName(tenantKeySafe(identity)));
    let contextResponse: Response;
    try {
      contextResponse = await stub.fetch("https://safety.internal/approval/context", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approval_id }),
      });
    } catch {
      return json({ ok: false, error: "safety_approval_context_unavailable" }, 503);
    }
    const context = await contextResponse.json<{
      approval_id?: string; tenant_id?: string; requester_actor?: string; action_digest?: string; expires_at?: number;
    }>().catch((): { approval_id?: string; tenant_id?: string; requester_actor?: string; action_digest?: string; expires_at?: number } => ({}));
    if (!contextResponse.ok || context.approval_id !== approval_id ||
        context.tenant_id !== identity.tenant ||
        typeof context.requester_actor !== "string" || !context.requester_actor ||
        typeof context.action_digest !== "string" ||
        !/^[a-f0-9]{64}$/.test(context.action_digest) ||
        typeof context.expires_at !== "number" || context.expires_at <= Date.now()) {
      return json({ ok: false, error: "approval_context_invalid_or_out_of_scope" }, 403);
    }
    if (approved && context.requester_actor === identity.actor) {
      return json({ ok: false, error: "requester_cannot_approve_own_action" }, 403);
    }
    let operator_token: string;
    try {
      operator_token = await issueSafetyApproverToken(env, {
        sub: identity.actor,
        tenant_id: identity.tenant,
        roles: ["approver"],
        approval_id,
        action_digest: context.action_digest,
      });
    } catch {
      return json({ ok: false, error: "approver_token_signing_unavailable" }, 503);
    }
    let res: Response;
    try {
      res = await stub.fetch("https://safety.internal/decide", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approval_id, approved, operator_token }),
      });
    } catch {
      return json({ ok: false, error: "safety_decision_unavailable" }, 503);
    }
    const data = await res.json<any>().catch(() => ({}));
    return json({ ok: res.ok && !data.error, ...data }, res.status);
  }

  if (path === "/v1/defense/status" && req.method === "GET") {
    return json({
      ok: true,
      service: "ASTON OS Autodefense",
      pipeline: ["collect", "triage", "investigate", "mitigate", "human_approve"],
      safety_bound: !!env.SAFETY,
      supervisor_bound: !!env.SUPERVISOR,
      d1: !!env.DB,
      limits: {
        auto_block_critical: false,
        human_required_for: ["block_ip", "block_pattern"],
        auto_allowed: ["observe", "rate_limit_soft"],
      },
      note: "Assists operators — does not claim global network restart or perfect AI detection",
    });
  }

  return null;
}

function tenantKeySafe(identity: Identity): string {
  const t = (identity.tenant || "default").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  return `${t}::safety`;
}
