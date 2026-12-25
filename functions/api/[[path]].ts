interface PagesContext {
  request: Request;
  waitUntil(promise: Promise<unknown>): void;
}

const AUTH_WORKER_ORIGIN = "https://routerguard.noreplylumichatai.workers.dev";

/**
 * Same-origin Pages proxy for the account API.
 * The fixed upstream prevents this endpoint from becoming an open proxy.
 * Browser Origin and Cookie headers are intentionally forwarded unchanged.
 */
export async function onRequest(context: PagesContext): Promise<Response> {
  const incoming = new URL(context.request.url);
  if (!incoming.pathname.startsWith("/api/")) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const upstreamUrl = new URL(incoming.pathname + incoming.search, AUTH_WORKER_ORIGIN);
  const headers = new Headers(context.request.headers);
  headers.delete("host");
  headers.delete("content-length");

  try {
    // Buffer browser POST bodies before proxying. Passing the incoming request's
    // ReadableStream directly into a second Request can fail in edge runtimes
    // for streamed JSON requests, surfacing in the admin UI as "Failed to fetch".
    const hasBody = !["GET", "HEAD"].includes(context.request.method);
    const requestBody = hasBody ? await context.request.arrayBuffer() : undefined;
    const upstreamRequest = new Request(upstreamUrl.toString(), {
      method: context.request.method,
      headers,
      body: requestBody,
      redirect: "manual",
    });
    const upstream = await fetch(upstreamRequest, { cache: "no-store" });
    // Preserve every upstream Set-Cookie header separately. Better Auth can
    // issue more than one cookie during sign-in and MFA; collapsing them can
    // leave the browser without the session needed by the workspace.
    const responseHeaders = new Headers();
    upstream.headers.forEach((value, key) => {
      if (key.toLowerCase() !== "set-cookie") responseHeaders.append(key, value);
    });
    const getSetCookie = (upstream.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
    const cookies = typeof getSetCookie === "function"
      ? getSetCookie.call(upstream.headers)
      : [];
    for (const cookie of cookies) responseHeaders.append("set-cookie", cookie);
    if (!cookies.length) {
      const fallbackCookie = upstream.headers.get("set-cookie");
      if (fallbackCookie) responseHeaders.append("set-cookie", fallbackCookie);
    }
    responseHeaders.delete("content-length");
    responseHeaders.delete("content-encoding");
    responseHeaders.delete("transfer-encoding");
    responseHeaders.set("cache-control", "no-store");
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("RouterGuard Pages API proxy failed.", {
      path: incoming.pathname,
      method: context.request.method,
      message: error instanceof Error ? error.message : "unknown error",
    });
    return Response.json(
      { error: "The RouterGuard API proxy could not complete this request. Please retry." },
      { status: 502, headers: { "cache-control": "no-store" } },
    );
  }
}
