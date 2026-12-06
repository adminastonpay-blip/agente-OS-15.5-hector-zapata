import { SovereignKeyRegistry } from "./do/sovereign-key-registry";

export { SovereignKeyRegistry };

interface RegistryEnv {
  AUPC_KEY_REGISTRY: DurableObjectNamespace;
}

/**
 * Internal registry service adapter. This Worker is intended to have no
 * public route and workers_dev disabled; the issuer reaches it only through
 * the AUPC_TRUST_REGISTRY service binding after a separately reviewed setup.
 */
export default {
  async fetch(request: Request, env: RegistryEnv): Promise<Response> {
    const url = new URL(request.url);
    const allowed =
      (request.method === "POST" && ["/v1/events/append", "/v1/keys/resolve"].includes(url.pathname));
    if (!allowed) return Response.json({ ok: false, error: "not_found" }, { status: 404 });

    try {
      const id = env.AUPC_KEY_REGISTRY.idFromName("aston-aupc-sovereign-registry-v1");
      const stub = env.AUPC_KEY_REGISTRY.get(id);
      return await stub.fetch(new Request("https://aston-aupc-registry.internal" + url.pathname, request));
    } catch {
      return Response.json({ ok: false, error: "registry_unavailable" }, { status: 503 });
    }
  },
};
