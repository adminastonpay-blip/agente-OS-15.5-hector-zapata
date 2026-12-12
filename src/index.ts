import type { Env } from "./types";
import { handleETLQueue } from "./etl";
import { handleETLIngest } from "./etl-ingest";
import { ControlGate } from "./core/control-gate";
import { ModelRunner } from "./core/model-runner";
import { SessionMemory } from "./do/session";
import { GraphResolver } from "./do/graph-do";
import { Supervisor } from "./do/supervisor";
import { AgentNode } from "./do/agent-node";
import { SimulationTwin } from "./do/simulation";
import { MissionBrain } from "./do/mission-brain";
import { SafetyInterlock } from "./do/safety-interlock";
import { RecoveryWorkflow } from "./workflows/recovery";
import { MissionTokenVerifier, hashRecoveryMission } from "./core/mission-token";
import { isAllowedRecoveryOrigin } from "./security/recovery-guard";
import { ReplayGuard } from "./core/replay-guard";
import { AupcReceiptStore } from "./do/aupc-receipt-store";
import { SovereignIssuerIdentityStore } from "./do/sovereign-issuer-identity-store";
import { handleIssuerLifecycle } from "./routes/issuer-lifecycle";
import {
  VOICE_PROFILES,
  TTS_MODELS,
  applyVoicePersonality,
  inferActions,
  runTts,
} from "./lib/skills";
import { resolveIdentity } from "./lib/identity";
import { handleV21, pillarStatus } from "./routes/v21";
import { handleSovereign } from "./routes/sovereign";
import { handleFactory } from "./routes/factory";
import { handleDefense } from "./routes/defense";
import { handleEconomy } from "./routes/economy";
import { handleInfra } from "./routes/infra";
import { handleEngineering } from "./routes/engineering";
import { handleEngineeringHealth } from "./routes/engineering-health";
import { handleEngineeringAuditVerification } from "./routes/engineering-audit";
import { handleEngineeringAuditAnchorVerification } from "./routes/engineering-audit-anchor";
import { handleProvenance } from "./routes/provenance";
import { handleRisk } from "./routes/risk";
import { handleGovernedAgents } from "./agents/governed";
import { handleProofIssue } from "./routes/proof";
import { handleProofVerify } from "./routes/proof-verify";

import { handleStagingAudit } from "./audit/staging-endpoint";
import { isStagingRouteAllowed } from "./audit/staging-route-guard";
import { isOutputSafeForCredentialLeak } from "./safety/chat-output-guard";
import { authorizeApiRequest } from "./security/mvsp-access";
import { checkRequestRateLimit, enforceRequestBodyLimit } from "./security/request-guard";
import { sessionStorageKey } from "./security/session-key";
import { withRequestSpan, type TraceContext } from "./observability/request-span";

// Required: exported class names must match wrangler [exports.*] and bindings
export {
  SessionMemory,
  GraphResolver,
  Supervisor,
  AgentNode,
  SimulationTwin,
  MissionBrain,
  SafetyInterlock,
  ReplayGuard,
  AupcReceiptStore,
  SovereignIssuerIdentityStore,
  RecoveryWorkflow,
};

const VERSION = "21.6.3-cf-audit";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type,Authorization,Accept,X-Aston-Tenant,X-Aston-Plan,X-Sensor-Key,X-Payment-Key,X-Payment,X-402-Payment,X-Aston-Free,X-Require-Payment",
};

const SECURITY_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=31536000",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
};

const json = (d: unknown, s = 200) =>
  new Response(JSON.stringify(d), {
    status: s,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS,
      ...SECURITY_HEADERS,
    },
  });

const SYSTEM_CHAT =
  "Eres ASTON OS, asistente de Lane & Aston. Responde en español, claro y breve. No inventes precios ni stock.";

const SYSTEM_SOLVE =
  SYSTEM_CHAT +
  "\nPara problemas complejos: 1) reformulá el objetivo en una línea 2) listá 2-5 pasos 3) indicá la próxima acción 4) mencioná datos que falten.";

async function loadHistory(
  env: Env,
  session_id: string,
  body: any,
  identity: Awaited<ReturnType<typeof resolveIdentity>>
): Promise<{ stub: DurableObjectStub | null; history: any[] }> {
  let history: any[] = [];
  let stub: DurableObjectStub | null = null;

  // Soft-fail if SESSION binding is not available (deploy without DOs still serves chat)
  // Anonymous chat never persists history. Authenticated sessions are namespaced
  // by tenant + verified actor + caller session id to prevent cross-user collisions.
  if (env.SESSION && identity.method !== "public") {
    try {
      const storageKey = await sessionStorageKey(identity, session_id);
      stub = env.SESSION.get(env.SESSION.idFromName(storageKey));
      const mem = await (await stub.fetch("https://do/get")).json<{ history: any[] }>();
      history = mem.history ?? [];
    } catch {
      history = [];
      stub = null;
    }
  }

  if (!history.length && Array.isArray(body.history)) {
    history = body.history
      .filter(
        (h: any) =>
          h && (h.role === "user" || h.role === "assistant") && typeof h.content === "string"
      )
      .slice(-8);
  }
  return { stub, history };
}

async function appendHistory(
  stub: DurableObjectStub | null,
  message: string,
  answer: string
) {
  if (!stub) return;
  try {
    await stub.fetch("https://do/append", {
      method: "POST",
      body: JSON.stringify({ role: "user", content: message }),
    });
    await stub.fetch("https://do/append", {
      method: "POST",
      body: JSON.stringify({ role: "assistant", content: answer }),
    });
  } catch {
    /* ignore */
  }
}


async function handleChat(req: Request, env: Env, deep = false): Promise<Response> {
  try {
    if (!env.AI) {
      return json({ ok: false, error: "AI binding not configured" }, 503);
    }
    const body = await req.json<any>().catch(() => ({}));
    const message =
      typeof body.message === "string"
        ? body.message.trim()
        : typeof body.prompt === "string"
          ? body.prompt.trim()
          : "";
    if (!message) return json({ ok: false, error: "message requerido" }, 400);
    const session_id =
      typeof body.session_id === "string" && body.session_id
        ? body.session_id.slice(0, 80)
        : "default";
    const useDeep = deep || body.mode === "deep" || body.deep === true;
    const identity = await resolveIdentity(req, env);
    const { stub, history } = await loadHistory(env, session_id, body, identity);
    const messages = [
      { role: "system" as const, content: useDeep ? SYSTEM_SOLVE : SYSTEM_CHAT },
      ...history.slice(-8).map((h: any) => ({
        role: h.role as "user" | "assistant",
        content: h.content,
      })),
      { role: "user" as const, content: message },
    ];
    const authorization = await new ControlGate(env).authorizeChat(identity, messages);
    if (!authorization.ok) {
      return json(
        { ok: false, error: authorization.reason, policy: authorization.policy },
        authorization.status
      );
    }
    const out = await new ModelRunner(env).runChat(authorization.permit, messages, {
      maxTokens: useDeep ? 1024 : 512,
    });
    const answer = out.response || "";
    if (!isOutputSafeForCredentialLeak(answer)) {
      return json({ ok: false, error: "chat_output_guard_blocked" }, 502);
    }
    await appendHistory(stub, message, answer);
    const actions =
      body.agent?.actions_enabled || body.client?.agent_runtime ? inferActions(message) : [];
    return json({
      ok: true,
      answer,
      message: answer,
      speech: answer.slice(0, 500),
      session_id,
      model: out.model,
      mode: useDeep ? "deep" : "chat",
      version: VERSION,
      session_persisted: !!stub,
      actions: actions.length ? actions : undefined,
    });
  } catch (e: any) {
    return json(
      { ok: false, error: "AI service unavailable", detail: String(e?.message || e).slice(0, 300) },
      502
    );
  }
}

async function handleChatStream(_req: Request, _env: Env): Promise<Response> {
  // Streaming is disabled until the complete response can be checked before any bytes are released.
  return json({
    ok: false,
    error: "chat_stream_disabled_until_buffered_safety_guard_is_implemented",
  }, 503);
}

async function handleTts(req: Request, env: Env, identity: Awaited<ReturnType<typeof resolveIdentity>>): Promise<Response> {
  try {
    if (!env.AI) return json({ ok: false, error: "AI binding not configured" }, 503);
    const body = await req.json<any>().catch(() => ({}));
    const text =
      (typeof body.text === "string" && body.text.trim()) ||
      (typeof body.message === "string" && body.message.trim()) ||
      "";
    if (!text) return json({ ok: false, error: "text requerido" }, 400);
    const lang = (typeof body.language === "string" ? body.language : "es").toLowerCase();
    const preferred =
      typeof body.model === "string" && body.model.startsWith("@cf/")
        ? body.model
        : lang.startsWith("en")
          ? "@cf/deepgram/aura-2-en"
          : "@cf/deepgram/aura-2-es";
    const { binary, model, raw } = await runTts(env, identity, text, preferred);
    if (binary) {
      return new Response(binary, {
        status: 200,
        headers: { ...CORS, "Content-Type": "audio/mpeg", "X-ASTON-TTS-Model": model },
      });
    }
    return json({ ok: true, model, audio: raw, format: "unknown" });
  } catch (e: any) {
    return json(
      { ok: false, error: "TTS unavailable", detail: String(e?.message || e).slice(0, 250) },
      502
    );
  }
}

async function handleVoice(req: Request, env: Env, identity: Awaited<ReturnType<typeof resolveIdentity>>): Promise<Response> {
  try {
    if (!env.AI) return json({ ok: false, error: "AI binding not configured" }, 503);
    const body = await req.json<any>().catch(() => ({}));
    const text =
      (typeof body.text === "string" && body.text.trim()) ||
      (typeof body.message === "string" && body.message.trim()) ||
      "";
    if (!text) return json({ ok: false, error: "text requerido" }, 400);
    const profileKey = String(body.profile || body.voice || "aston_executive").toLowerCase();
    const profile = VOICE_PROFILES[profileKey] || VOICE_PROFILES.aston_executive;
    const spoken = applyVoicePersonality(text, profile.pace);
    const preferred =
      typeof body.model === "string" && body.model.startsWith("@cf/") ? body.model : profile.model;
    const { binary, model, raw } = await runTts(env, identity, spoken, preferred);
    if (binary && body.format !== "json") {
      return new Response(binary, {
        status: 200,
        headers: {
          ...CORS,
          "Content-Type": "audio/mpeg",
          "X-ASTON-TTS-Model": model,
          "X-ASTON-Voice-Profile": profile.id,
        },
      });
    }
    return json({ ok: true, profile: profile.id, model, text_spoken: spoken, audio: raw || null });
  } catch (e: any) {
    return json(
      { ok: false, error: "Voice unavailable", detail: String(e?.message || e).slice(0, 250) },
      502
    );
  }
}

async function handleRequest(req: Request, env: Env, traceContext: TraceContext): Promise<Response> {
    const u = new URL(req.url);
    const path = u.pathname.replace(/\/+$/, "") || "/";
    if (!isStagingRouteAllowed(env.DEPLOY_PROFILE, path, req.method)) {
      return json({ ok: false, error: "staging_route_disabled" }, 404);
    }
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    // The audit-only profile intentionally has no production data-plane bindings.
    // Serve its liveness endpoint before shared middleware that expects the full
    // ASTON runtime (rate-limit DO, D1, queues, sessions, and other services).
    // This branch is strictly profile-scoped and does not alter production behavior.
    if (
      env.DEPLOY_PROFILE === "21.6.3-audit-only-staging" &&
      req.method === "GET" &&
      (path === "/" || path === "/health")
    ) {
      const dependencies = { ai: !!env.AI, safety_interlock: !!env.SAFETY };
      const ready = dependencies.ai && dependencies.safety_interlock;
      return json({
        ok: ready,
        service: "ASTON OS",
        profile: env.DEPLOY_PROFILE,
        mode: "audit-only-staging",
        health_scope: "worker_and_required_bindings",
        dependencies,
        status: ready ? "ready" : "required_binding_missing",
      }, ready ? 200 : 503);
    }

    const auditResponse = await handleStagingAudit(req, env, handleChat);
    if (auditResponse) return auditResponse;
    const identity = await resolveIdentity(req, env);
    const rate = await checkRequestRateLimit(
      env,
      identity,
      path,
      req.method,
      req.headers.get("CF-Connecting-IP")
    );
    if ("unavailable" in rate) {
      return json({ ok: false, error: "rate_limit_service_unavailable" }, 503);
    }
    if (!rate.allowed) {
      const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
      return new Response(JSON.stringify({ ok: false, error: "rate_limit_exceeded", retry_after_seconds: retryAfter }), {
        status: 429,
        headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, ...SECURITY_HEADERS, "Retry-After": String(retryAfter) },
      });
    }

    const bounded = await enforceRequestBodyLimit(req, identity);
    if (!bounded.result.ok) {
      return json({ ok: false, error: "request_body_limit_exceeded", limit: bounded.result.limit }, 413);
    }
    req = bounded.request;

    const access = authorizeApiRequest(req, path, identity);
    if (!access.allowed) {
      return json({ ok: false, error: access.error }, access.status);
    }

    if (path === "/v1/etl/ingest" && req.method === "POST") {
      // ETL ingress is deliberately enabled only on the isolated staging Worker.
      if (!String(env.DEPLOY_PROFILE || "").toLowerCase().includes("staging")) {
        return json({ ok: false, error: "etl_ingest_disabled_outside_staging" }, 404);
      }
      return handleETLIngest(req, env, identity, json);
    }

    if (path === "/v1/recovery/diagnose" && req.method === "POST") {
      if (!env.RECOVERY_WORKFLOW || !env.MISSION_TOKEN_PUBLIC_KEY) {
        return json({ ok: false, error: "recovery_workflow_or_token_key_unavailable" }, 503);
      }
      const body = await req.json<any>().catch(() => null);
      if (!body || typeof body.mission_token !== "string" ||
          typeof body.origin !== "string" || typeof body.pool_id !== "string" ||
          !body.pool_id.trim() || body.pool_id.length > 128 ||
          !Number.isSafeInteger(body.error_code) ||
          !["low", "medium", "high", "critical"].includes(body.severity)) {
        return json({ ok: false, error: "invalid_recovery_request" }, 400);
      }
      if (!isAllowedRecoveryOrigin(body.origin, env.RECOVERY_ALLOWED_ORIGINS)) {
        return json({ ok: false, error: "recovery_origin_not_allowlisted" }, 403);
      }
      let claims;
      try {
        const verifier = await MissionTokenVerifier.fromBase64UrlPublicKey(
          env.MISSION_TOKEN_PUBLIC_KEY
        );
        claims = await verifier.verify(body.mission_token);
      } catch {
        return json({ ok: false, error: "mission_token_invalid" }, 403);
      }
      // Bind the signed delegation to the independently authenticated API caller.
      if (claims.sub !== identity.actor || claims.tenantId !== identity.tenant ||
          claims.action !== "recovery_diagnosis") {
        return json({ ok: false, error: "mission_token_identity_mismatch" }, 403);
      }
      const poolId = body.pool_id.slice(0, 128);
      const missionHash = await hashRecoveryMission({
        missionId: claims.missionId,
        origin: body.origin,
        poolId,
        errorCode: body.error_code,
        severity: body.severity,
      });
      if (missionHash !== claims.missionHash) {
        return json({ ok: false, error: "mission_token_payload_mismatch" }, 403);
      }
      const mission = {
        id: claims.missionId,
        origin: body.origin,
        pool_id: poolId,
        error_code: body.error_code,
        severity: body.severity,
        created_at: Date.now(),
        created_by: identity.actor,
        mission_token: body.mission_token,
      };
      try {
        const instance = await env.RECOVERY_WORKFLOW.create({
          id: crypto.randomUUID(),
          params: mission,
        });
        return json({ ok: true, workflow_id: instance.id, status: "accepted" }, 202);
      } catch {
        return json({ ok: false, error: "recovery_workflow_start_failed" }, 503);
      }
    }

    const issuerLifecycle = await handleIssuerLifecycle(path, req, env, identity, json);
    if (issuerLifecycle) return issuerLifecycle;

    const proofIssue = await handleProofIssue(path, req, env, identity, json);
    if (proofIssue) return proofIssue;

    const proofVerify = await handleProofVerify(path, req, env, json);
    if (proofVerify) return proofVerify;

    const auditAnchorVerification = await handleEngineeringAuditAnchorVerification(path, req, env, identity, json, traceContext);
    if (auditAnchorVerification) return auditAnchorVerification;

    if (path === "/" || path === "/health") {
      return json({
        ok: true,
        service: "ASTON OS",
        product: "Aston Risk Fabric",
        ts: Date.now(),
        version: VERSION,
        profile: env.DEPLOY_PROFILE ?? "21.6.3-cf-audit",
        pillars: pillarStatus(env),
        bindings: {
          ai: !!env.AI,
          session: !!env.SESSION,
          db: !!env.DB,
          etl_queue: !!env.ETL_QUEUE,
        },
        risk: {
          assess: "/v1/risk/assess",
          underwrite: "/v1/risk/underwrite",
          envelopes: "/v1/risk/envelopes",
          status: "/v1/risk/status",
        },
        agents: { plans: "/v1/agents/plans" },
        tagline: "Models think. Agents act. Aston decides how much trust they deserve.",
        chat_model: env.CHAT_MODEL,
        ai_bound: !!env.AI,
        skills: [
          "risk-envelope-v1",
          "arr-assess",
          "governed-agents-exposure",
          "decision-provenance",
          "chat",
        ],
      });
    }

    if (path === "/v1/capabilities" && req.method === "GET") {
      return json({
        ok: true,
        version: VERSION,
        pillars: pillarStatus(env),
        risk_fabric: true,
        risk_envelope_v1: true,
        governed_agents: true,
        decision_provenance: true,
      });
    }

    if (path === "/v1/models" && req.method === "GET") {
      return json({
        ok: true,
        chat_default: env.CHAT_MODEL,
        embed: env.EMBED_MODEL,
        tts: TTS_MODELS,
        voice_profiles: Object.keys(VOICE_PROFILES),
        version: VERSION,
      });
    }

    if ((path === "/chat" || path === "/v1/chat") && req.method === "POST") {
      return handleChat(req, env, false);
    }
    if ((path === "/v1/chat/stream" || path === "/chat/stream") && req.method === "POST") {
      return handleChatStream(req, env);
    }
    if (path === "/v1/solve" && req.method === "POST") return handleChat(req, env, true);
    if ((path === "/v1/tts" || path === "/v1/speech") && req.method === "POST") return handleTts(req, env, identity);
    if (path === "/v1/voice" && req.method === "POST") return handleVoice(req, env, identity);
    if (path === "/v1/voice/profiles" && req.method === "GET") {
      return json({
        ok: true,
        default: "aston_executive",
        profiles: Object.values(VOICE_PROFILES),
        version: VERSION,
      });
    }
    if (path === "/v1/validate" && req.method === "POST") {
      const body = await req.json<any>().catch(() => ({}));
      const accountId =
        (typeof body.account_id === "string" && body.account_id.trim()) ||
        (typeof body.id === "string" && body.id.trim()) ||
        "";
      if (!accountId) return json({ ok: false, error: "account_id required" }, 400);
      // Do not claim an account is active until a trusted billing/identity
      // provider is configured and its response is verified.
      return json({
        ok: false,
        valid: false,
        account_id: accountId,
        error: "account_validation_not_configured",
        version: VERSION,
      }, 503);
    }

    const engineeringAudit = await handleEngineeringAuditVerification(path, req, env, identity, json, traceContext);
    if (engineeringAudit) return engineeringAudit;

    const engineeringHealth = await handleEngineeringHealth(path, req, env, identity, json, traceContext);
    if (engineeringHealth) return engineeringHealth;

    const engineering = await handleEngineering(path, req, env, identity, json);
    if (engineering) return engineering;

    const risk = await handleRisk(path, req, env, identity, json);
    if (risk) return risk;

    const agents = await handleGovernedAgents(path, req, env, identity, json);
    if (agents) return agents;

    const provenance = await handleProvenance(path, req, env, identity, json);
    if (provenance) return provenance;

    const infra = await handleInfra(path, req, env, identity, json);
    if (infra) return infra;

    const economy = await handleEconomy(path, req, env, identity, json);
    if (economy) return economy;

    const defense = await handleDefense(path, req, env, identity, json);
    if (defense) return defense;

    const factory = await handleFactory(path, req, env, identity, json);
    if (factory) return factory;

    const sov = await handleSovereign(path, req, env, identity, json);
    if (sov) return sov;

    const v21 = await handleV21(path, req, env, identity, json);
    if (v21) return v21;

    return json({ error: "not found", version: VERSION }, 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    return withRequestSpan(req, env, (traceContext) => handleRequest(req, env, traceContext));
  },
  // ETL queue processing is wired here; queue consumers remain explicitly configured
  // per environment so this change does not activate production consumption.
  async queue(batch: MessageBatch<any>, env: Env): Promise<void> {
    await handleETLQueue(batch, env);
  },
} satisfies ExportedHandler<Env>;
