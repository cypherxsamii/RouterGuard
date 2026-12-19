const USER_ROUTES = new Set(["/", "/signin", "/login", "/signup", "/reset-password", "/demo", "/app"]);
const ADMIN_HOSTS = new Set(["router-guard-admin.pages.dev"]);

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  // The API proxy and real static assets must remain reachable.
  if (path === "/api" || path.startsWith("/api/") || /\.(?:js|mjs|css|map|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|otf|json|txt|xml|webmanifest)$/i.test(path)) {
    return context.next();
  }

  const isAdminHost = ADMIN_HOSTS.has(url.hostname.toLowerCase());
  const allowed = isAdminHost ? path === "/" : USER_ROUTES.has(path);
  if (allowed) return context.next();

  return new Response(
    "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>404 · RouterGuard</title><body style=\"font:16px system-ui;background:#0b1220;color:#e8eef8;display:grid;min-height:100vh;place-items:center;margin:0\"><main style=\"text-align:center;padding:2rem\"><h1>404 · Page not found</h1><p>This RouterGuard page does not exist.</p></main></body></html>",
    { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }
  );
}
