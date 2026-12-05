/**
 * Tenant-partitioned durable AUPC receipt store.
 *
 * The caller must address one object per authenticated tenant using a
 * domain-separated hash of that tenant ID. Tenant IDs are still stored and
 * checked on every operation as a second isolation boundary.
 */
interface ReceiptClaim {
  tenant_id: string;
  operation_id: string;
  receipt_id: string;
  source_digest: string;
  envelope: unknown;
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const DIGEST = /^[a-f0-9]{64}$/;

function validClaim(value: unknown): value is ReceiptClaim {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  if (typeof v.tenant_id !== "string" || v.tenant_id.length < 1 || v.tenant_id.length > 256 ||
      typeof v.operation_id !== "string" || !ID.test(v.operation_id) ||
      typeof v.receipt_id !== "string" || !ID.test(v.receipt_id) ||
      typeof v.source_digest !== "string" || !DIGEST.test(v.source_digest) ||
      !v.envelope || typeof v.envelope !== "object" || Array.isArray(v.envelope)) return false;
  const envelope = v.envelope as Record<string, unknown>;
  const payload = envelope.payload as Record<string, unknown> | undefined;
  return envelope.schema_version === "1.0.0" &&
    envelope.algorithm === "Ed25519" &&
    typeof envelope.signature === "string" &&
    !!payload && payload.receipt_type === "ASTON_AUPC" &&
    payload.tenant_id === v.tenant_id &&
    payload.receipt_id === v.receipt_id &&
    (payload.operation as Record<string, unknown> | undefined)?.operation_id === v.operation_id;
}

export class AupcReceiptStore {
  private readonly sql: SqlStorage;

  constructor(state: DurableObjectState) {
    this.sql = state.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS aupc_receipts (
        receipt_id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        operation_id TEXT NOT NULL,
        source_digest TEXT NOT NULL,
        envelope_json TEXT NOT NULL,
        envelope_digest TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (tenant_id, operation_id)
      )
    `);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS idx_aupc_receipts_tenant_receipt
      ON aupc_receipts (tenant_id, receipt_id)`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS aupc_receipts_no_update
      BEFORE UPDATE ON aupc_receipts BEGIN
        SELECT RAISE(ABORT, 'aupc_receipts_are_immutable');
      END`);
    this.sql.exec(`CREATE TRIGGER IF NOT EXISTS aupc_receipts_no_delete
      BEFORE DELETE ON aupc_receipts BEGIN
        SELECT RAISE(ABORT, 'aupc_receipts_are_immutable');
      END`);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/claim") {
      const body = await request.json<unknown>().catch(() => null);
      if (!validClaim(body)) {
        return Response.json({ ok: false, error: "invalid_receipt_claim" }, { status: 400 });
      }
      try {
        const envelopeJson = JSON.stringify(body.envelope);
        const encoder = new TextEncoder();
        const digestBytes = await crypto.subtle.digest("SHA-256", encoder.encode(envelopeJson));
        const envelopeDigest = Array.from(new Uint8Array(digestBytes), b => b.toString(16).padStart(2, "0")).join("");
        // No await is allowed between lookup and INSERT: the DO input gate
        // serializes the uniqueness decision within this tenant partition.
        const existing = this.sql.exec(
          "SELECT receipt_id, tenant_id, operation_id, source_digest, envelope_json FROM aupc_receipts WHERE tenant_id = ? AND operation_id = ?",
          body.tenant_id, body.operation_id,
        ).toArray()[0] as Record<string, unknown> | undefined;
        if (existing) {
          if (existing.source_digest !== body.source_digest) {
            return Response.json({ ok: false, error: "receipt_operation_conflict" }, { status: 409 });
          }
          return Response.json({
            ok: true, created: false, receipt_id: existing.receipt_id,
            envelope: JSON.parse(String(existing.envelope_json)),
          });
        }

        this.sql.exec(
          `INSERT OR IGNORE INTO aupc_receipts
            (receipt_id, tenant_id, operation_id, source_digest, envelope_json, envelope_digest, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          body.receipt_id, body.tenant_id, body.operation_id, body.source_digest,
          envelopeJson, envelopeDigest, Date.now(),
        );
        const inserted = Number(
          (this.sql.exec("SELECT changes() AS inserted").toArray()[0] as { inserted: number } | undefined)?.inserted ?? 0
        );
        if (inserted === 1) {
          return Response.json({ ok: true, created: true, receipt_id: body.receipt_id, envelope: body.envelope }, { status: 201 });
        }

        const winner = this.sql.exec(
          "SELECT receipt_id, source_digest, envelope_json FROM aupc_receipts WHERE tenant_id = ? AND operation_id = ?",
          body.tenant_id, body.operation_id,
        ).toArray()[0] as Record<string, unknown> | undefined;
        if (winner && winner.source_digest === body.source_digest) {
          return Response.json({
            ok: true, created: false, receipt_id: winner.receipt_id,
            envelope: JSON.parse(String(winner.envelope_json)),
          });
        }
        return Response.json({ ok: false, error: "receipt_id_conflict" }, { status: 409 });
      } catch {
        return Response.json({ ok: false, error: "receipt_store_unavailable" }, { status: 503 });
      }
    }

    if (request.method === "POST" && url.pathname === "/get") {
      const body = await request.json<{ tenant_id?: string; receipt_id?: string }>().catch(() => null);
      if (!body || typeof body.tenant_id !== "string" || !body.tenant_id ||
          typeof body.receipt_id !== "string" || !ID.test(body.receipt_id)) {
        return Response.json({ ok: false, error: "invalid_receipt_lookup" }, { status: 400 });
      }
      try {
        const row = this.sql.exec(
          "SELECT receipt_id, tenant_id, envelope_json FROM aupc_receipts WHERE tenant_id = ? AND receipt_id = ?",
          body.tenant_id, body.receipt_id,
        ).toArray()[0] as Record<string, unknown> | undefined;
        if (!row) return Response.json({ ok: false, error: "receipt_not_found" }, { status: 404 });
        return Response.json({
          ok: true, receipt_id: row.receipt_id, tenant_id: row.tenant_id,
          envelope: JSON.parse(String(row.envelope_json)),
        });
      } catch {
        return Response.json({ ok: false, error: "receipt_store_unavailable" }, { status: 503 });
      }
    }

    return Response.json({ ok: false, error: "not_found" }, { status: 404 });
  }
}
