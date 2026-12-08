import { canonicalizeJson, importEd25519PrivateKey, importEd25519PublicKey } from "./attestation";
import type { Env } from "../types";

const encoder = new TextEncoder();
const TOKEN_TTL_SECONDS = 90;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const SUBJECT = /^[A-Za-z0-9][A-Za-z0-9._:@+-]{0,255}$/;
const DIGEST = /^[a-f0-9]{64}$/;

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export interface SafetyApproverClaims {
  iss: string;
  aud: "aston-safety-interlock";
  sub: string;
  tenant_id: string;
  roles: string[];
  approval_id: string;
  action_digest: string;
  iat: number;
  exp: number;
  jti: string;
}

function encode(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replaceAll("+", "-").replaceAll("/", "_");
}

function decode(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new TypeError("invalid_base64url");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function isClaims(value: unknown): value is SafetyApproverClaims {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const c = value as Record<string, unknown>;
  return typeof c.iss === "string" && c.iss.length > 0 &&
    c.aud === "aston-safety-interlock" &&
    typeof c.sub === "string" && SUBJECT.test(c.sub) &&
    typeof c.tenant_id === "string" && ID.test(c.tenant_id) &&
    Array.isArray(c.roles) && c.roles.every((role) => typeof role === "string") &&
    c.roles.includes("approver") &&
    typeof c.approval_id === "string" && ID.test(c.approval_id) &&
    typeof c.action_digest === "string" && DIGEST.test(c.action_digest) &&
    Number.isSafeInteger(c.iat) && Number.isSafeInteger(c.exp) &&
    typeof c.jti === "string" && ID.test(c.jti);
}

/** Sign a short-lived approver assertion after the Worker authenticates a human Access identity. */
export async function issueSafetyApproverToken(
  env: Env,
  input: Omit<SafetyApproverClaims, "iss" | "aud" | "iat" | "exp" | "jti">,
): Promise<string> {
  if (!env.SAFETY_APPROVER_TOKEN_SIGNING_KEY_PKCS8_B64URL || !env.SAFETY_APPROVER_TOKEN_ISSUER) {
    throw new Error("safety_approver_token_signing_unavailable");
  }
  if (!input.roles.includes("approver") || !SUBJECT.test(input.sub) || !ID.test(input.tenant_id) ||
      !ID.test(input.approval_id) || !DIGEST.test(input.action_digest)) {
    throw new Error("safety_approver_claims_invalid");
  }
  const now = Math.floor(Date.now() / 1000);
  const claims: SafetyApproverClaims = {
    ...input,
    iss: env.SAFETY_APPROVER_TOKEN_ISSUER,
    aud: "aston-safety-interlock",
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
    jti: crypto.randomUUID(),
  };
  const header = encode(encoder.encode(canonicalizeJson({ alg: "EdDSA", typ: "JWT" })));
  const payload = encode(encoder.encode(canonicalizeJson(claims)));
  const signingInput = header + "." + payload;
  const privateKeyBytes = decode(env.SAFETY_APPROVER_TOKEN_SIGNING_KEY_PKCS8_B64URL);
  const privateKey = await importEd25519PrivateKey(privateKeyBytes);
  const signature = await crypto.subtle.sign({ name: "Ed25519" }, privateKey, encoder.encode(signingInput));
  return signingInput + "." + encode(new Uint8Array(signature));
}

/** Verify signature, issuer, audience, expiry, identity scope, role and exact pending-action binding. */
export async function verifySafetyApproverToken(
  env: Env,
  token: unknown,
  expected: { approval_id: string; tenant_id: string; action_digest: string },
): Promise<SafetyApproverClaims | null> {
  if (typeof token !== "string" || token.length > 8192 ||
      !env.SAFETY_APPROVER_TOKEN_PUBLIC_KEY_B64URL || !env.SAFETY_APPROVER_TOKEN_ISSUER) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(decode(parts[0]))) as Record<string, unknown>;
    const claimsValue = JSON.parse(new TextDecoder().decode(decode(parts[1]))) as unknown;
    if (header.alg !== "EdDSA" || header.typ !== "JWT" || !isClaims(claimsValue)) return null;
    const claims = claimsValue;
    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== env.SAFETY_APPROVER_TOKEN_ISSUER ||
        claims.aud !== "aston-safety-interlock" ||
        claims.iat > now + 5 || claims.exp <= now || claims.exp - claims.iat > TOKEN_TTL_SECONDS ||
        claims.approval_id !== expected.approval_id ||
        claims.tenant_id !== expected.tenant_id ||
        claims.action_digest !== expected.action_digest) return null;
    const publicKey = await importEd25519PublicKey(decode(env.SAFETY_APPROVER_TOKEN_PUBLIC_KEY_B64URL));
    const valid = await crypto.subtle.verify(
      { name: "Ed25519" }, publicKey, toArrayBuffer(decode(parts[2])),
      toArrayBuffer(encoder.encode(parts[0] + "." + parts[1])),
    );
    return valid ? claims : null;
  } catch {
    return null;
  }
}
