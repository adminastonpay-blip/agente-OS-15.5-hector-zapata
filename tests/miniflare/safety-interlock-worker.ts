import { SafetyInterlock } from "../../src/do/safety-interlock.ts";

export { SafetyInterlock };

export default {
  async fetch(_request: Request, env: any): Promise<Response> {
    try {
      const id = env.SAFETY.idFromName("miniflare-safety-smoke");
      const stub = env.SAFETY.get(id);
      const check = async () => {
        const response = await stub.fetch("https://do/rate-limit/check", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ limit: 3, window_ms: 60_000 }),
        });
        return { status: response.status, body: await response.json() as any };
      };

      const first = await check();
      const second = await check();
      const wrongPathResponse = await stub.fetch("https://do/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ limit: 3, window_ms: 60_000 }),
      });
      const ok =
        first.status === 200 &&
        second.status === 200 &&
        first.body?.allowed === true &&
        second.body?.allowed === true &&
        first.body?.remaining === 2 &&
        second.body?.remaining === 1 &&
        wrongPathResponse.status === 404;

      return Response.json(
        {
          ok,
          checks: [first, second],
          requestGuardPathStatus: wrongPathResponse.status,
        },
        { status: ok ? 200 : 500 },
      );
    } catch (error) {
      return Response.json(
        {
          ok: false,
          error: String((error as Error)?.message || error).slice(0, 300),
        },
        { status: 500 },
      );
    }
  },
};
