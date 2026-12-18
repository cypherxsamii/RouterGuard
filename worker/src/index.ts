import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { twoFactor } from "better-auth/plugins";
import { sendBrandedGmail, sendSecurityAlert, type GmailEnv } from "./email/gmail";

interface Env extends GmailEnv {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  APP_ORIGINS: string;
}

function allowedOrigins(env: Env): string[] {
  return (env.APP_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean);
}

const ADMIN_SECURITY_EMAIL = "cypherxsamii@gmail.com";

async function notifySecurity(env: Env, recipients: string[], subject: string, heading: string, detail: string) {
  const unique = [...new Set(recipients.map((value) => value.trim().toLowerCase()).filter(Boolean))];
  await Promise.all(unique.map((to) => sendSecurityAlert(env, {
    to, subject, heading, detail, eventTime: new Date().toISOString()
  })));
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
      password: {
        hash: async (password) => {
          if (password.length < 12 || password.length > 128 ||
              !/[A-Z]/.test(password) || !/[a-z]/.test(password) ||
              !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
            throw new APIError("BAD_REQUEST", { message: "Password must be 12–128 characters and include uppercase, lowercase, a number, and a special character." });
          }
          const { hashPassword } = await import("better-auth/crypto");
          return hashPassword(password);
        }
      },
      resetPasswordTokenExpiresIn: 1800,
      sendResetPassword: async ({ user, url }) => {
        await sendBrandedGmail(env, {
          to: user.email,
          kind: "reset",
          actionUrl: url,
          recipientName: user.name,
          expiryMinutes: 30
        });
        await notifySecurity(env, [ADMIN_SECURITY_EMAIL], "RouterGuard password recovery requested", "Password recovery requested", "A password-reset link was requested for account " + user.email + ". The private reset link was sent only to that account email.");
      },
      onPasswordReset: async ({ user }) => {
        await notifySecurity(env, [user.email, ADMIN_SECURITY_EMAIL], "RouterGuard password changed", "Password successfully changed", "The password for RouterGuard account " + user.email + " was successfully changed.");
      },
      revokeSessionsOnPasswordReset: true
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

    const auth = createAuth(env);
    if (url.pathname.startsWith("/api/auth/")) {
      const securityPath = url.pathname === "/api/auth/two-factor/verify-totp" || url.pathname === "/api/auth/two-factor/disable";
      const beforeSession = securityPath ? await auth.api.getSession({ headers: request.headers }) : null;
      const beforeEnabled = Boolean(beforeSession?.user && (beforeSession.user as typeof beforeSession.user & { twoFactorEnabled?: boolean }).twoFactorEnabled);
      const response = await auth.handler(request);
      if (response.ok && beforeSession?.user?.email && securityPath) {
        try {
          const afterSession = await auth.api.getSession({ headers: request.headers });
          const afterEnabled = Boolean(afterSession?.user && (afterSession.user as typeof afterSession.user & { twoFactorEnabled?: boolean }).twoFactorEnabled);
          const event = !beforeEnabled && afterEnabled ? "enabled" : beforeEnabled && !afterEnabled ? "disabled" : null;
          if (event) await notifySecurity(env, [beforeSession.user.email, ADMIN_SECURITY_EMAIL],
            "RouterGuard two-factor authentication " + event, "Two-factor authentication " + event,
            "Authenticator-based two-factor authentication was " + event + " for account " + beforeSession.user.email + ".");
        } catch (error) {
          console.error("Security notification delivery failed after completed 2FA change.", error instanceof Error ? error.message : "unknown error");
        }
      }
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
