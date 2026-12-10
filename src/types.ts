/** Cloudflare Worker Env — optional resources soft-fail when unbound. */
export interface Env {
  // AI is expected; chat soft-fails if missing
  AI?: Ai;

  // Durable Objects — optional so deploy works even if binding lags
  SESSION?: DurableObjectNamespace;
  GRAPH?: DurableObjectNamespace;
  SUPERVISOR?: DurableObjectNamespace;
  AGENT?: DurableObjectNamespace;
  SIMULATION?: DurableObjectNamespace;
  MISSION?: DurableObjectNamespace;
  SAFETY?: DurableObjectNamespace;
  /** Tenant-partitioned, SQLite-backed single-use mission token claims. */
  REPLAY_GUARD?: DurableObjectNamespace;
  /** Tenant-partitioned immutable AUPC receipt store; absence fails issuance closed. */
  AUPC_RECEIPTS?: DurableObjectNamespace;
  /** Private tenant-partitioned sovereign issuer identity lifecycle ledger. */
  SOVEREIGN_ISSUER_IDENTITIES?: DurableObjectNamespace;
  /** Cloudflare Workflow binding used only by the authenticated Recovery entrypoint. */
  RECOVERY_WORKFLOW?: {
    create(options: { id?: string; params: MissionParams }): Promise<{ id: string }>;
  };

  // Optional platform resources
  DB?: D1Database;
  /** Optional Analytics Engine sink for privacy-safe request spans and metrics. */
  OBSERVABILITY?: AnalyticsEngineDataset;
  VECTORIZE?: VectorizeIndex;
  JOURNAL?: R2Bucket;
  /** Dedicated Object-Locked R2 bucket for external audit checkpoints and OTS receipts. */
  AUDIT_ARCHIVE?: R2Bucket;
  /** Dedicated service binding that validates OpenTimestamps proofs against Bitcoin headers. */
  OTS_VERIFIER?: Fetcher;
  /** Private service binding that resolves authoritative operation/evidence records for AUPC. */
  AUPC_PROOF_SOURCE?: Fetcher;
  /** Independent read-only public-key registry resolver used by the AUPC verifier. */
  AUPC_TRUST_REGISTRY?: Fetcher;
  /** Independent cryptographic timestamp/transparency proof verifier for AUPC receipts. */
  AUPC_TIMESTAMP_VERIFIER?: Fetcher;
  /** Private KMS/HSM-backed DecisionCertificate signing service; never stores raw keys in Worker. */
  DECISION_CERTIFICATE_SIGNER?: Fetcher;
  /** Dedicated R2 archive required before DC-1 issuance can be released. */
  DECISION_CERTIFICATE_ARCHIVE?: R2Bucket;
  ETL_QUEUE?: Queue;
  MISSIONS?: Queue;
  HYPERDRIVE?: Hyperdrive;

  // Vars / secrets
  AI_GATEWAY_ID?: string;
  CHAT_MODEL?: string;
  EMBED_MODEL?: string;
  DEPLOY_PROFILE?: string;
  AUDIT_ENABLED?: string;
  AUDIT_ANCHOR_REQUIRED?: string;
  CHAT_SAFETY_ENFORCED?: string;
  AUDIT_SECRET?: string;
  API_KEY?: string;
  /** Dedicated x402 payment entitlement credential; never authenticates an ASTON Identity. */
  PAYMENT_API_KEY?: string;
  /** Dedicated sensor credential; when absent, legacy API_KEY remains accepted for rollout compatibility. */
  SENSOR_API_KEY?: string;
  PII_HMAC_SECRET?: string;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  CF_ACCOUNT_ID?: string;
  CF_API_TOKEN?: string;
  /** Comma-separated HTTPS origins allowed for recovery HEAD probes. Empty means deny all. */
  RECOVERY_ALLOWED_ORIGINS?: string;
  /** Base64url-encoded raw 32-byte Ed25519 public key; configure out-of-band. */
  MISSION_TOKEN_PUBLIC_KEY?: string;
  /** Base64url PKCS#8 Ed25519 private key; configure only as a Worker secret. */
  AUPC_SIGNING_KEY_PKCS8_B64URL?: string;
  /** Public identifier for the active AUPC signing key. */
  AUPC_KEY_ID?: string;
  /** Stable operator-provisioned DecisionCertificate issuer identity. */
  DECISION_CERTIFICATE_ISSUER_ID?: string;
  /** Immutable key generation identifier for the active DC-1 signer. */
  DECISION_CERTIFICATE_KEY_ID?: string;
  /** Out-of-band pinned raw Ed25519 public key (base64url, 32 bytes) used to verify signer responses. */
  DECISION_CERTIFICATE_SIGNER_PUBLIC_KEY_B64URL?: string;
  /** Ed25519 PKCS#8 key used only to issue short-lived SafetyInterlock approver JWTs. */
  SAFETY_APPROVER_TOKEN_SIGNING_KEY_PKCS8_B64URL?: string;
  /** Raw Ed25519 public key paired with the SafetyInterlock approver token signer. */
  SAFETY_APPROVER_TOKEN_PUBLIC_KEY_B64URL?: string;
  /** Expected issuer for signed SafetyInterlock approver JWTs. */
  SAFETY_APPROVER_TOKEN_ISSUER?: string;
  /** Ed25519 PKCS#8 key used by ControlGate for action-bound local D1 write permits. */
  CONTROL_GATE_D1_SIGNING_KEY_PKCS8_B64URL?: string;
  /** Public identifier for the ControlGate D1 permit signing key. */
  CONTROL_GATE_D1_KEY_ID?: string;
  /** Raw Ed25519 public key for D1 adapter permit verification. */
  CONTROL_GATE_D1_PUBLIC_KEY_B64URL?: string;
}

export interface Identity {
  actor: string;
  method: "access" | "apikey" | "sensor" | "public";
  tenant: string;
  roles: string[];
  clearance: "public" | "internal" | "confidential" | "secret";
  /** Optional plan asserted by a verified identity provider, never by a request header. */
  plan?: "free" | "pro" | "sovereign" | "gov";
}

export interface Mission {
  id: string;
  origin: string;
  pool_id: string;
  error_code: number;
  severity: "low" | "medium" | "high" | "critical";
  created_at: number;
  created_by: string;
}

/** Recovery payload carries a signed, narrowly scoped mission token. */
export interface MissionParams extends Mission {
  mission_token: string;
}
