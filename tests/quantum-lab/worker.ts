/**
 * ASTON isolated PQC laboratory worker.
 * This entrypoint is test-only and is not imported by src/index.ts.
 * It exposes one deterministic self-test route and performs no persistence,
 * authorization, production writes, or external network calls.
 */
type ModernSubtle = SubtleCrypto & {
  encapsulateBits(algorithm: string, publicKey: CryptoKey): Promise<{ sharedKey: ArrayBuffer; ciphertext: ArrayBuffer }>;
  decapsulateBits(algorithm: string, privateKey: CryptoKey, ciphertext: ArrayBuffer): Promise<ArrayBuffer>;
};

function sameBytes(a: ArrayBuffer, b: ArrayBuffer): boolean {
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

async function runPqcSelfTest() {
  const subtle = crypto.subtle as ModernSubtle;
  const encoder = new TextEncoder();
  const message = encoder.encode("ASTON-PQC-LAB-V1|ML-DSA-65|positive-vector");
  const tamperedMessage = encoder.encode("ASTON-PQC-LAB-V1|ML-DSA-65|tampered-vector");

  // Exact profile only. There is deliberately no classical fallback.
  const signing = await subtle.generateKey("ML-DSA-65", false, ["sign", "verify"]) as CryptoKeyPair;
  const signature = await subtle.sign("ML-DSA-65", signing.privateKey, message);
  const validSignature = await subtle.verify("ML-DSA-65", signing.publicKey, signature, message);
  const tamperedMessageRejected = !(await subtle.verify("ML-DSA-65", signing.publicKey, signature, tamperedMessage));
  const alteredSignature = new Uint8Array(signature.slice(0));
  alteredSignature[0] ^= 1;
  const alteredSignatureRejected = !(await subtle.verify("ML-DSA-65", signing.publicKey, alteredSignature, message));

  // ML-KEM produces shared key material; it does not itself encrypt application data.
  const kem = await subtle.generateKey("ML-KEM-768", false, ["encapsulateBits", "decapsulateBits"]) as CryptoKeyPair;
  const encapsulated = await subtle.encapsulateBits("ML-KEM-768", kem.publicKey);
  const recovered = await subtle.decapsulateBits("ML-KEM-768", kem.privateKey, encapsulated.ciphertext);
  const kemRoundTrip = sameBytes(encapsulated.sharedKey, recovered);

  // ML-KEM uses implicit rejection: a modified ciphertext may decapsulate to a
  // different secret rather than throw. The required property is no matching secret.
  const alteredCiphertext = new Uint8Array(encapsulated.ciphertext.slice(0));
  alteredCiphertext[0] ^= 1;
  const alteredSecret = await subtle.decapsulateBits("ML-KEM-768", kem.privateKey, alteredCiphertext.buffer);
  const alteredCiphertextRejected = !sameBytes(encapsulated.sharedKey, alteredSecret);

  return {
    ok: validSignature && tamperedMessageRejected && alteredSignatureRejected && kemRoundTrip && alteredCiphertextRejected,
    classicalFallbackUsed: false,
    profiles: { signature: "aston.sig.ml-dsa-65.v1", keyEstablishment: "aston.kem.ml-kem-768.v1" },
    checks: {
      mlDsaValidSignature: validSignature,
      mlDsaTamperedMessageRejected: tamperedMessageRejected,
      mlDsaAlteredSignatureRejected: alteredSignatureRejected,
      mlKemRoundTrip: kemRoundTrip,
      mlKemAlteredCiphertextDoesNotRecoverOriginalSecret: alteredCiphertextRejected,
      classicalFallbackUsed: false,
    },
    scope: "isolated-local-test-only",
    note: "Primitive conformance proof only; not a production protocol, KMS/HSM integration, hybrid envelope, or quantum-safe system certification.",
  };
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "ASTON-PQC-LAB", scope: "isolated-local-test-only" });
    }
    if (request.method !== "POST" || url.pathname !== "/self-test") {
      return json({ error: "NOT_FOUND" }, 404);
    }
    try {
      const result = await runPqcSelfTest();
      return json(result, result.ok ? 200 : 500);
    } catch (error) {
      return json({
        ok: false,
        error: "PQC_PROFILE_UNAVAILABLE_OR_OPERATION_FAILED",
        detail: error instanceof Error ? error.message : "unknown_error",
        classicalFallbackUsed: false,
        scope: "isolated-local-test-only",
      }, 503);
    }
  },
};
