import { betterAuth } from "better-auth";
import { twoFactor } from "better-auth/plugins";
import { getMigrations } from "better-auth/db/migration";
import { sendBrandedGmail, type GmailEnv } from "./email/gmail";

interface Env extends GmailEnv {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  APP_ORIGINS: string;
  MIGRATION_SECRET?: string;
}

function allowedOrigins(env: Env): string[] {
  return (env.APP_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean);
}

function createAuth(env: Env) {
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
    throw new Error("BETTER_AUTH_SECRET must be configured with at least 32 characters.");
  }

  return betterAuth({
    appName: "RouterGuard",
    baseURL: env.BETTER_AUTH_URL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    trustedOrigins: allowedOrigins(env),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 1800,
      sendResetPassword: async ({ user, url }) => {
        await sendBrandedGmail(env, {
          to: user.email,
          kind: "reset",
          actionUrl: url,
          recipientName: user.name,
          expiryMinutes: 30
        });
      }
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 3600,
      sendVerificationEmail: async ({ user, url }) => {
        await sendBrandedGmail(env, {
          to: user.email,
          kind: "verify",
          actionUrl: url,
          recipientName: user.name,
          expiryMinutes: 60
        });
      }
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "user",
          input: false
        }
      }
    },
    plugins: [
      twoFactor({
        issuer: "RouterGuard",
        skipVerificationOnEnable: false,
        accountLockout: {
          enabled: true,
          maxFailedAttempts: 5,
          durationSeconds: 900
        }
      })
    ],
    advanced: {
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip"]
      },
      defaultCookieAttributes: {
        httpOnly: true,
        secure: true,
        sameSite: "none"
      }
    }
  });
}

function json(data: unknown, status = 200, origin?: string) {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  if (origin) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-credentials", "true");
    headers.set("vary", "Origin");
  }
  return new Response(JSON.stringify(data), { status, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (origin && !allowedOrigins(env).includes(origin)) {
      return json({ error: "Origin not allowed" }, 403);
    }

    if (request.method === "OPTIONS") {
      if (!origin || !allowedOrigins(env).includes(origin)) {
        return json({ error: "Origin not allowed" }, 403);
      }
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": origin,
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "Content-Type, Authorization",
          "access-control-max-age": "600",
          "vary": "Origin"
        }
      });
    }

    if (url.pathname === "/internal/migrate") {
      // Temporary, owner-triggered schema migration. Remove this route and secret
      // after the first successful migration; never expose it as a public feature.
      if (!env.MIGRATION_SECRET || env.MIGRATION_SECRET.length < 32) {
        return json({ error: "Not found" }, 404, origin ?? undefined);
      }
      if (request.method !== "POST") {
        return json({ error: "Method not allowed" }, 405, origin ?? undefined);
      }
      if (request.headers.get("Authorization") !== `Bearer ${env.MIGRATION_SECRET}`) {
        return json({ error: "Unauthorized" }, 401, origin ?? undefined);
      }
      try {
        const migrationAuth = createAuth(env);
        const migrations = await getMigrations(migrationAuth.options);
        if (migrations.toBeCreated.length === 0 && migrations.toBeAdded.length === 0) {
          return json({ status: "up-to-date", created: [], updated: [] }, 200, origin ?? undefined);
        }
        await migrations.runMigrations();
        return json({
          status: "migrated",
          created: migrations.toBeCreated.map((item) => item.table),
          updated: migrations.toBeAdded.map((item) => item.table)
        }, 200, origin ?? undefined);
      } catch {
        // Avoid returning database details or migration SQL to the caller.
        return json({ error: "Migration failed; inspect private Worker logs." }, 500, origin ?? undefined);
      }
    }

    const auth = createAuth(env);
    if (url.pathname.startsWith("/api/auth/")) {
      const response = await auth.handler(request);
      if (!origin) return response;
      const headers = new Headers(response.headers);
      headers.set("access-control-allow-origin", origin);
      headers.set("access-control-allow-credentials", "true");
      headers.set("vary", "Origin");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
      });
    }

    if (url.pathname === "/api/admin/status" && request.method === "GET") {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session) return json({ error: "Authentication required" }, 401, origin ?? undefined);
      const user = session.user as typeof session.user & {
        role?: string;
        twoFactorEnabled?: boolean;
      };
      if (user.role !== "admin") return json({ error: "Admin access required" }, 403, origin ?? undefined);
      if (!user.twoFactorEnabled) {
        return json({ error: "Admin account must enroll in authenticator-based 2FA first." }, 403, origin ?? undefined);
      }
      return json({ status: "ok", role: "admin", mfaRequired: true }, 200, origin ?? undefined);
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return json({ service: "routerguard-api", status: "ok" });
    }

    return json({ error: "Not found" }, 404, origin ?? undefined);
  }
};
