/** Cloudflare Worker entry point for the vinext application. */
import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: { fetch(input: Request | string | URL, init?: RequestInit): Promise<Response> };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

const worker = {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const origin = request.headers.get("Origin");
    const path = new URL(request.url).pathname;
    const api = path === "/api/resolve" || path === "/api/download";
    const allowed = api && origin === "https://heracles1983.github.io";
    if (allowed && request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        "Access-Control-Allow-Origin": origin!, "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type", "Vary": "Origin",
      } });
    }
    const response = await handler.fetch(request, env, ctx);
    if (!allowed) return response;
    const headers = new Headers(response.headers);
    headers.set("Access-Control-Allow-Origin", origin!);
    headers.append("Vary", "Origin");
    return new Response(response.body, {status:response.status,statusText:response.statusText,headers});
  },
};

export default worker;

