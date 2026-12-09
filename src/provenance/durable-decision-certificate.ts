/**
 * Isolated DC-1 Durable DecisionCertificate issuer.
 *
 * The Worker never holds private key material. Signing is delegated to a
 * private service binding backed by an operator-managed KMS/HSM boundary.
 * D1 is authoritative; R2 archival must complete before a certificate is
 * returned to the caller.
 */
import type { Env, Identity } from "../types";
import {
  assertDecisionCertificateSignerDescriptor,
  type DecisionCertificateSignerDescriptor,
} from "./decision-certificate-signer-contract";
import { canonicalJson, hashObject, sha256Hex } from "./hash";

export const DC1_DOMAIN = new TextEncoder().encode("ASTON:DecisionCertificate:DC-1\0");

export interface DurableDecisionCertificate {
  certificate_version: "1.0";
  crypto_profile: "DC-1";
  decision_id: string;
  question: string;
  outcome: string;
  evidence_hashes: string[];
  policy_version: string;
  ontology_version: string;
  model: string;
  agent_id?: string;
  human_approver?: string | null;
  constitution_id?: string | null;
  input_hash: string;
  context_hash: string;
  tenant: string;
  actor: string;
  issued_at: number;
  issuer_id: string;
  key_id: string;
  sig_alg: "Ed25519";
  signature: string;
  replay_key: string;
}

export type DurableIssuanceState =
  | "ARCHIVE_PENDING"
  | "ISSUED"
  | "ISSUANCE_DENIED"
  | "QUARANTINED";

export class DurableDecisionCertificateError extends Error {
  constructor(
    readonly code:
      | "SIGNER_UNAVAILABLE"
      | "SIGNER_RESPONSE_INVALID"
      | "D1_UNAVAILABLE"
      | "D1_PERSISTENCE_FAILED"
      | "IDEMPOTENCY_CONFLICT"
      | "ARCHIVE_UNAVAILABLE"
      | "ARCHIVE_INTEGRITY_MISMATCH"
      | "ISSUANCE_NOT_COMPLETE",
  ) {
    super(code);
    this.name = "DurableDecisionCertificateError";
  }
}

type SignerResponse = {
  issuer_id: string;
  key_id: string;
  algorithm: "Ed25519";
  signature_b64: string;
};

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  if (!/^[A-Za-z0-9+/]{86}==$/.test(value)) {
    throw new DurableDecisionCertificateError("SIGNER_RESPONSE_INVALID");
  }
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function base64UrlToBytes(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) {
    throw new DurableDecisionCertificateError("SIGNER_UNAVAILABLE");
  }
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=");
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function signerDescriptor(env: Env): DecisionCertificateSignerDescriptor {
  const descriptor = {
    issuer_id: env.DECISION_CERTIFICATE_ISSUER_ID,
    key_id: env.DECISION_CERTIFICATE_KEY_ID,
    algorithm: "Ed25519",
  };
  try {
    assertDecisionCertificateSignerDescriptor(descriptor);
  } catch {
    throw new DurableDecisionCertificateError("SIGNER_UNAVAILABLE");
  }
  return descriptor;
}

async function requestSignature(
  env: Env,
  descriptor: DecisionCertificateSignerDescriptor,
  payload: Uint8Array,
): Promise<string> {
  if (!env.DECISION_CERTIFICATE_SIGNER) {
    throw new DurableDecisionCertificateError("SIGNER_UNAVAILABLE");
  }
  let response: Response;
  try {
    response = await env.DECISION_CERTIFICATE_SIGNER.fetch(
      new Request("https://decision-certificate-signer.internal/v1/sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          issuer_id: descriptor.issuer_id,
          key_id: descriptor.key_id,
          algorithm: descriptor.algorithm,
          payload_b64: bytesToBase64(payload),
        }),
      }),
    );
  } catch {
    throw new DurableDecisionCertificateError("SIGNER_UNAVAILABLE");
  }
  if (!response.ok) throw new DurableDecisionCertificateError("SIGNER_UNAVAILABLE");
  let result: SignerResponse;
  try {
    result = await response.json() as SignerResponse;
    if (
      result.issuer_id !== descriptor.issuer_id ||
      result.key_id !== descriptor.key_id ||
      result.algorithm !== "Ed25519" ||
      typeof result.signature_b64 !== "string" ||
      base64ToBytes(result.signature_b64).byteLength !== 64
    ) throw new Error("invalid signer response");
  } catch {
    throw new DurableDecisionCertificateError("SIGNER_RESPONSE_INVALID");
  }
  const pinnedPublicKey = env.DECISION_CERTIFICATE_SIGNER_PUBLIC_KEY_B64URL;
  if (!pinnedPublicKey) throw new DurableDecisionCertificateError("SIGNER_UNAVAILABLE");
  try {
    const publicKey = await crypto.subtle.importKey(
      "raw",
      base64UrlToBytes(pinnedPublicKey),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      { name: "Ed25519" },
      publicKey,
      base64ToBytes(result.signature_b64),
      payload,
    );
    if (!valid) throw new Error("signer_signature_invalid");
  } catch {
    throw new DurableDecisionCertificateError("SIGNER_RESPONSE_INVALID");
  }
  return result.signature_b64;
}

async function ensureSchema(env: Env): Promise<void> {
  if (!env.DB) throw new DurableDecisionCertificateError("D1_UNAVAILABLE");
  try {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS decision_certificate_issuance (
      decision_id TEXT PRIMARY KEY,
      tenant TEXT NOT NULL,
      replay_key TEXT NOT NULL,
      request_digest TEXT NOT NULL,
      certificate_digest TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('ARCHIVE_PENDING','ISSUED','ISSUANCE_DENIED','QUARANTINED')),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant, replay_key)
    )`).run();
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS decision_certificate_outbox (
      outbox_id TEXT PRIMARY KEY,
      decision_id TEXT NOT NULL,
      tenant TEXT NOT NULL,
      object_key TEXT NOT NULL,
      certificate_digest TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('PENDING','DELIVERED','QUARANTINED')),
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error_code TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant, decision_id)
    )`).run();
  } catch {
    throw new DurableDecisionCertificateError("D1_PERSISTENCE_FAILED");
  }
}

function archiveKey(tenant: string, decisionId: string, digest: string): string {
  return `decision-certificates/${tenant}/${decisionId}/${digest}.json`;
}

async function readIssuance(env: Env, tenant: string, replayKey: string): Promise<any | null> {
  try {
    return await env.DB!.prepare(
      "SELECT decision_id, request_digest, certificate_digest, payload, status FROM decision_certificate_issuance WHERE tenant = ? AND replay_key = ?",
    ).bind(tenant, replayKey).first<any>();
  } catch {
    throw new DurableDecisionCertificateError("D1_UNAVAILABLE");
  }
}

async function archiveAndFinalize(
  env: Env,
  record: { decision_id: string; tenant: string; certificate_digest: string; payload: string; object_key: string },
): Promise<DurableDecisionCertificate> {
  if (!env.DB) throw new DurableDecisionCertificateError("D1_UNAVAILABLE");
  if (!env.DECISION_CERTIFICATE_ARCHIVE) {
    throw new DurableDecisionCertificateError("ARCHIVE_UNAVAILABLE");
  }
  const bucket = env.DECISION_CERTIFICATE_ARCHIVE;
  const quarantine = async () => {
    try {
      await env.DB!.batch([
        env.DB!.prepare("UPDATE decision_certificate_issuance SET status = 'QUARANTINED', updated_at = ? WHERE tenant = ? AND decision_id = ?").bind(Date.now(), record.tenant, record.decision_id),
        env.DB!.prepare("UPDATE decision_certificate_outbox SET status = 'QUARANTINED', last_error_code = 'ARCHIVE_INTEGRITY_MISMATCH', updated_at = ? WHERE tenant = ? AND decision_id = ?").bind(Date.now(), record.tenant, record.decision_id),
      ]);
    } catch {
      throw new DurableDecisionCertificateError("D1_PERSISTENCE_FAILED");
    }
    throw new DurableDecisionCertificateError("ARCHIVE_INTEGRITY_MISMATCH");
  };
  try {
    const existing = await bucket.get(record.object_key);
    if (existing) {
      const existingBytes = new Uint8Array(await existing.arrayBuffer());
      if (await sha256Hex(new TextDecoder().decode(existingBytes)) !== record.certificate_digest) {
        await quarantine();
      }
    } else {
      await bucket.put(record.object_key, record.payload, {
        httpMetadata: { contentType: "application/json" },
        customMetadata: { sha256: record.certificate_digest, immutable: "true" },
      });
      const check = await bucket.get(record.object_key);
      if (!check || await sha256Hex(new TextDecoder().decode(await check.arrayBuffer())) !== record.certificate_digest) {
        await quarantine();
      }
    }
  } catch (error) {
    if (error instanceof DurableDecisionCertificateError) throw error;
    try {
      await env.DB.prepare(
        "UPDATE decision_certificate_outbox SET attempts = attempts + 1, last_error_code = 'ARCHIVE_UNAVAILABLE', updated_at = ? WHERE tenant = ? AND decision_id = ?",
      ).bind(Date.now(), record.tenant, record.decision_id).run();
    } catch { /* durable pending row remains the retry source */ }
    throw new DurableDecisionCertificateError("ARCHIVE_UNAVAILABLE");
  }

  try {
    await env.DB.batch([
      env.DB.prepare("UPDATE decision_certificate_issuance SET status = 'ISSUED', updated_at = ? WHERE tenant = ? AND decision_id = ? AND status = 'ARCHIVE_PENDING'").bind(Date.now(), record.tenant, record.decision_id),
      env.DB.prepare("UPDATE decision_certificate_outbox SET status = 'DELIVERED', updated_at = ? WHERE tenant = ? AND decision_id = ? AND status = 'PENDING'").bind(Date.now(), record.tenant, record.decision_id),
    ]);
  } catch {
    throw new DurableDecisionCertificateError("D1_PERSISTENCE_FAILED");
  }
  return JSON.parse(record.payload) as DurableDecisionCertificate;
}

/**
 * Issues DC-1 only. Existing issueCertificate() remains untouched for
 * compatibility; callers must opt into this isolated API explicitly.
 */
export async function issueDurableDecisionCertificate(
  env: Env,
  identity: Identity,
  input: {
    question: string;
    outcome: string;
    evidence?: unknown[];
    policy_version?: string;
    ontology_version?: string;
    model?: string;
    agent_id?: string;
    human_approver?: string | null;
    constitution_id?: string | null;
    context?: Record<string, unknown>;
  },
): Promise<DurableDecisionCertificate> {
  if (!env.DB) throw new DurableDecisionCertificateError("D1_UNAVAILABLE");
  if (!env.DECISION_CERTIFICATE_ARCHIVE) throw new DurableDecisionCertificateError("ARCHIVE_UNAVAILABLE");
  await ensureSchema(env);

  const tenant = identity.tenant || "default";
  const evidenceHashes: string[] = [];
  for (const evidence of (input.evidence ?? []).slice(0, 32)) {
    evidenceHashes.push(await hashObject(evidence));
  }
  const context = input.context ?? {};
  const inputHash = await hashObject({ question: input.question, outcome: input.outcome, evidence_hashes: evidenceHashes });
  const contextHash = await hashObject(context);
  const policyVersion = input.policy_version || "policy-v1";
  const model = input.model || env.CHAT_MODEL || "unknown";
  const replayKey = await sha256Hex(`${inputHash}:${contextHash}:${policyVersion}:${model}`);
  const requestDigest = await hashObject({
    tenant, actor: identity.actor, question: String(input.question).slice(0, 2000),
    outcome: String(input.outcome).slice(0, 2000), evidence_hashes: evidenceHashes,
    policy_version: policyVersion, ontology_version: input.ontology_version || "onto-v1",
    model, agent_id: input.agent_id ?? null, human_approver: input.human_approver ?? null,
    constitution_id: input.constitution_id ?? null, context_hash: contextHash,
  });

  const prior = await readIssuance(env, tenant, replayKey);
  if (prior) {
    if (prior.request_digest !== requestDigest) throw new DurableDecisionCertificateError("IDEMPOTENCY_CONFLICT");
    if (prior.status === "ISSUED") return JSON.parse(prior.payload) as DurableDecisionCertificate;
    if (prior.status !== "ARCHIVE_PENDING") throw new DurableDecisionCertificateError("ISSUANCE_NOT_COMPLETE");
    const pending = await env.DB.prepare(
      "SELECT object_key FROM decision_certificate_outbox WHERE tenant = ? AND decision_id = ?",
    ).bind(tenant, prior.decision_id).first<{ object_key: string }>();
    if (!pending) throw new DurableDecisionCertificateError("D1_PERSISTENCE_FAILED");
    return archiveAndFinalize(env, { ...prior, object_key: pending.object_key });
  }

  const descriptor = signerDescriptor(env);
  const issuedAt = Date.now();
  const decisionId = `dec_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const unsigned = {
    certificate_version: "1.0" as const,
    crypto_profile: "DC-1" as const,
    decision_id: decisionId,
    question: String(input.question).slice(0, 2000),
    outcome: String(input.outcome).slice(0, 2000),
    evidence_hashes: evidenceHashes,
    policy_version: policyVersion,
    ontology_version: input.ontology_version || "onto-v1",
    model,
    agent_id: input.agent_id,
    human_approver: input.human_approver ?? null,
    constitution_id: input.constitution_id ?? null,
    input_hash: inputHash,
    context_hash: contextHash,
    tenant,
    actor: identity.actor,
    issued_at: issuedAt,
    issuer_id: descriptor.issuer_id,
    key_id: descriptor.key_id,
    sig_alg: "Ed25519" as const,
    replay_key: replayKey,
  };
  const canonical = new TextEncoder().encode(canonicalJson(unsigned));
  const signingPayload = new Uint8Array(DC1_DOMAIN.length + canonical.length);
  signingPayload.set(DC1_DOMAIN);
  signingPayload.set(canonical, DC1_DOMAIN.length);
  const signature = await requestSignature(env, descriptor, signingPayload);
  const certificate: DurableDecisionCertificate = { ...unsigned, signature };
  const payload = canonicalJson(certificate);
  const certificateDigest = await sha256Hex(payload);
  const objectKey = archiveKey(await sha256Hex(tenant), decisionId, certificateDigest);
  const now = Date.now();

  try {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO decision_certificate_issuance (decision_id, tenant, replay_key, request_digest, certificate_digest, payload, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'ARCHIVE_PENDING', ?, ?)",
      ).bind(decisionId, tenant, replayKey, requestDigest, certificateDigest, payload, now, now),
      env.DB.prepare(
        "INSERT INTO decision_certificate_outbox (outbox_id, decision_id, tenant, object_key, certificate_digest, status, attempts, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'PENDING', 0, ?, ?)",
      ).bind(crypto.randomUUID(), decisionId, tenant, objectKey, certificateDigest, now, now),
    ]);
  } catch {
    const raced = await readIssuance(env, tenant, replayKey);
    if (raced && raced.request_digest === requestDigest && raced.status === "ISSUED") {
      return JSON.parse(raced.payload) as DurableDecisionCertificate;
    }
    if (raced && raced.request_digest === requestDigest && raced.status === "ARCHIVE_PENDING") {
      const racedOutbox = await env.DB.prepare(
        "SELECT object_key FROM decision_certificate_outbox WHERE tenant = ? AND decision_id = ?",
      ).bind(tenant, raced.decision_id).first<{ object_key: string }>();
      if (racedOutbox) {
        return archiveAndFinalize(env, { ...raced, object_key: racedOutbox.object_key });
      }
    }
    throw new DurableDecisionCertificateError("D1_PERSISTENCE_FAILED");
  }

  return archiveAndFinalize(env, {
    decision_id: decisionId, tenant, certificate_digest: certificateDigest,
    payload, object_key: objectKey,
  });
}

/** Reconciles one durable pending item; safe to retry after an R2/D1 partial failure. */
export async function reconcileDurableDecisionCertificate(
  env: Env,
  tenant: string,
  decisionId: string,
): Promise<DurableDecisionCertificate> {
  await ensureSchema(env);
  const row = await env.DB!.prepare(
    "SELECT decision_id, tenant, certificate_digest, payload, status FROM decision_certificate_issuance WHERE tenant = ? AND decision_id = ?",
  ).bind(tenant, decisionId).first<any>();
  if (!row) throw new DurableDecisionCertificateError("D1_UNAVAILABLE");
  if (row.status === "ISSUED") return JSON.parse(row.payload) as DurableDecisionCertificate;
  if (row.status !== "ARCHIVE_PENDING") throw new DurableDecisionCertificateError("ISSUANCE_NOT_COMPLETE");
  const outbox = await env.DB!.prepare(
    "SELECT object_key FROM decision_certificate_outbox WHERE tenant = ? AND decision_id = ?",
  ).bind(tenant, decisionId).first<{ object_key: string }>();
  if (!outbox) throw new DurableDecisionCertificateError("D1_PERSISTENCE_FAILED");
  return archiveAndFinalize(env, { ...row, object_key: outbox.object_key });
}
