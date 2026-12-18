import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { emailOTP, twoFactor } from "better-auth/plugins";
import { sendBrandedGmail, sendBrandedOtpGmail, sendSecurityAlert, type GmailEnv } from "./email/gmail";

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

async function recordSecurityEvent(env: Env, event: {
  accountId?: string | null;
  email?: string | null;
  eventType: string;
  ipAddress?: string | null;
  location?: string | null;
  userAgent?: string | null;
}) {
  try {
    await env.DB.prepare(
      "INSERT INTO security_events (id,account_id,email,event_type,ip_address,approximate_location,user_agent) VALUES (?,?,?,?,?,?,?)"
    ).bind(
      crypto.randomUUID(), event.accountId ?? null, event.email ?? null, event.eventType,
      event.ipAddress ?? null, event.location ?? null, event.userAgent ?? null
    ).run();
  } catch (error) {
    console.error("Security event could not be stored. Apply the latest D1 migrations.", error instanceof Error ? error.message : "unknown error");
  }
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
      emailOTP({
        overrideDefaultEmailVerification: true,
        sendVerificationOnSignUp: true,
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 3,
        resendStrategy: "rotate",
        storeOTP: "hashed",
        rateLimit: { window: 60, max: 3 },
        async sendVerificationOTP({ email, otp }) {
          await sendBrandedOtpGmail(env, { to: email, otp, expiryMinutes: 5 });
        }
      }),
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
    if (url.pathname === "/api/account/set-password" && request.method === "POST") {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session || !session.user.emailVerified) return json({ error: "Verified account session required" }, 401, origin ?? undefined);
      try {
        const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1").bind(session.user.id).first<{status:string}>();
        if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403, origin ?? undefined);
      } catch (error) {
        console.error("Account access status check unavailable. Apply the latest D1 migrations.", error instanceof Error ? error.message : "unknown error");
      }
      let body: { newPassword?: unknown };
      try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
      const password = typeof body.newPassword === "string" ? body.newPassword : "";
      if (password.length < 12 || password.length > 128 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) return json({ error: "Password must be 12–128 characters and include uppercase, lowercase, a number, and a special character." }, 400, origin ?? undefined);
      await auth.api.setPassword({ body: { newPassword: password }, headers: request.headers });
      return json({ status: "password-set" }, 200, origin ?? undefined);
    }

    if (url.pathname.startsWith("/api/auth/")) {
      const securityPath = url.pathname === "/api/auth/two-factor/verify-totp" || url.pathname === "/api/auth/two-factor/disable";
      const passwordChangePath = url.pathname === "/api/auth/change-password";
      const profileUpdatePath = url.pathname === "/api/auth/update-user";
      const loginPath = url.pathname === "/api/auth/sign-in/email";
      const mfaVerifyPath = url.pathname === "/api/auth/two-factor/verify-totp" || url.pathname === "/api/auth/two-factor/verify-backup-code";
      let isMfaChallenge = false;
      let loginAccountEmail = "";
      if (loginPath && request.method === "POST") {
        try { const body = await request.clone().json() as { email?: unknown }; loginAccountEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""; } catch { /* Invalid payload is handled by Better Auth. */ }
      }
      if (mfaVerifyPath && request.method === "POST") {
        try { const body = await request.clone().json() as { trustDevice?: unknown }; isMfaChallenge = url.pathname.endsWith("verify-backup-code") || body.trustDevice === false; } catch { /* Invalid payload is handled by Better Auth. */ }
      }
      if (loginPath && loginAccountEmail) {
        try {
          const access = await env.DB.prepare(
            "SELECT c.status FROM account_access_controls c JOIN user u ON u.id=c.account_id WHERE lower(u.email)=? LIMIT 1"
          ).bind(loginAccountEmail).first<{ status: string }>();
          if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403, origin ?? undefined);
        } catch (error) {
          console.error("Account access status check unavailable. Apply the latest D1 migrations.", error instanceof Error ? error.message : "unknown error");
        }
      }
      if (!loginPath && url.pathname !== "/api/auth/sign-out") {
        try {
          const current = await auth.api.getSession({ headers: request.headers });
          if (current?.user) {
            const access = await env.DB.prepare(
              "SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1"
            ).bind(current.user.id).first<{ status: string }>();
            if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403, origin ?? undefined);
          }
        } catch (error) {
          console.error("Account access status check unavailable. Apply the latest D1 migrations.", error instanceof Error ? error.message : "unknown error");
        }
      }

      const requestCf = (request as Request & { cf?: { city?: string; region?: string; country?: string; timezone?: string } }).cf;
      const publicIp = request.headers.get("cf-connecting-ip") || "Unavailable";
      const approximateLocation = [requestCf?.city, requestCf?.region, requestCf?.country].filter(Boolean).join(", ") || request.headers.get("cf-ipcountry") || "Approximate location unavailable";
      const userAgent = request.headers.get("user-agent") || "Unavailable";
      const signInContext = "Approximate location: " + approximateLocation + ". Public IP: " + publicIp + ". Device/browser: " + userAgent + ". Time: " + new Date().toISOString() + ". Location is inferred from network IP and may be inaccurate, especially with VPNs or mobile networks.";

      const passwordChangeSession = passwordChangePath ? await auth.api.getSession({ headers: request.headers }) : null;
      const profileChangeSession = profileUpdatePath ? await auth.api.getSession({ headers: request.headers }) : null;
      let requestedProfile: { name?: unknown; image?: unknown } = {};
      if (profileUpdatePath && request.method === "POST") {
        try { requestedProfile = await request.clone().json() as typeof requestedProfile; } catch { /* Better Auth validates the request payload. */ }
      }
      const beforeSession = securityPath ? await auth.api.getSession({ headers: request.headers }) : null;
      const beforeEnabled = Boolean(beforeSession?.user && (beforeSession.user as typeof beforeSession.user & { twoFactorEnabled?: boolean }).twoFactorEnabled);
      const response = await auth.handler(request);
      if (response.ok && loginPath && loginAccountEmail) {
        try {
          const authResult = await response.clone().json().catch(() => ({})) as { twoFactorRedirect?: boolean };
          const detail = signInContext + (authResult.twoFactorRedirect ? " Additional authenticator verification was requested; this alert records the accepted password step, not proof that the MFA challenge was completed." : "");
          const loginUser = await auth.api.getSession({ headers: request.headers });
          await recordSecurityEvent(env,{accountId:loginUser?.user.id,email:loginAccountEmail,eventType:authResult.twoFactorRedirect?"sign_in.password_accepted":"sign_in.completed",ipAddress:publicIp,location:approximateLocation,userAgent});
          await notifySecurity(env, [loginAccountEmail], "RouterGuard sign-in activity", authResult.twoFactorRedirect ? "Sign-in verification started" : "New sign-in to your RouterGuard account", detail);
        } catch (error) {
          console.error("Sign-in security notification delivery failed.", error instanceof Error ? error.message : "unknown error");
        }
      }
      if (response.ok && mfaVerifyPath && isMfaChallenge) {
        try {
          const signedIn = await auth.api.getSession({ headers: request.headers });
          if (signedIn?.user?.email) {
            const account = signedIn.user as typeof signedIn.user & { role?: string };
            const recipients = account.role === "admin" ? [signedIn.user.email, ADMIN_SECURITY_EMAIL] : [signedIn.user.email];
            await recordSecurityEvent(env,{accountId:signedIn.user.id,email:signedIn.user.email,eventType:"mfa.sign_in.completed",ipAddress:publicIp,location:approximateLocation,userAgent});
            await notifySecurity(env, recipients, "RouterGuard MFA sign-in completed", "Authenticator verification completed", signInContext);
          }
        } catch (error) {
          console.error("MFA sign-in notification delivery failed.", error instanceof Error ? error.message : "unknown error");
        }
      }
      if (response.ok && beforeSession?.user?.email && securityPath) {
        try {
          const afterSession = await auth.api.getSession({ headers: request.headers });
          const afterEnabled = Boolean(afterSession?.user && (afterSession.user as typeof afterSession.user & { twoFactorEnabled?: boolean }).twoFactorEnabled);
          const event = !beforeEnabled && afterEnabled ? "enabled" : beforeEnabled && !afterEnabled ? "disabled" : null;
          if (event) {
            await recordSecurityEvent(env,{accountId:beforeSession.user.id,email:beforeSession.user.email,eventType:"authenticator."+event,ipAddress:publicIp,location:approximateLocation,userAgent});
            await notifySecurity(env, [beforeSession.user.email, ADMIN_SECURITY_EMAIL],
              "RouterGuard two-factor authentication " + event, "Two-factor authentication " + event,
              "Authenticator-based two-factor authentication was " + event + " for account " + beforeSession.user.email + ". " + signInContext);
          }
        } catch (error) {
          console.error("Security notification delivery failed after completed 2FA change.", error instanceof Error ? error.message : "unknown error");
        }
      }
      if (response.ok && profileChangeSession?.user?.email && profileUpdatePath) {
        try {
          const oldName = profileChangeSession.user.name ?? "";
          const oldImage = profileChangeSession.user.image ?? null;
          const nameChanged = typeof requestedProfile.name === "string" && requestedProfile.name.trim() !== oldName;
          const imageChanged = Object.prototype.hasOwnProperty.call(requestedProfile, "image") && requestedProfile.image !== oldImage;
          const changes = [nameChanged ? "display name" : "", imageChanged ? "profile photo" : ""].filter(Boolean);
          if (changes.length) {
            await recordSecurityEvent(env,{accountId:profileChangeSession.user.id,email:profileChangeSession.user.email,eventType:"profile.updated",ipAddress:publicIp,location:approximateLocation,userAgent});
            await notifySecurity(env, [profileChangeSession.user.email, ADMIN_SECURITY_EMAIL],
              "RouterGuard profile updated", "Account profile updated",
              "The " + changes.join(" and ") + " for RouterGuard account " + profileChangeSession.user.email + " was updated. " + signInContext);
          }
        } catch (error) {
          console.error("Profile-change security notification delivery failed.", error instanceof Error ? error.message : "unknown error");
        }
      }
      if (response.ok && passwordChangeSession?.user?.email && passwordChangePath) {
        try {
          await recordSecurityEvent(env,{accountId:passwordChangeSession.user.id,email:passwordChangeSession.user.email,eventType:"password.changed",ipAddress:publicIp,location:approximateLocation,userAgent});
          await notifySecurity(env, [passwordChangeSession.user.email, ADMIN_SECURITY_EMAIL], "RouterGuard password changed", "Password successfully changed", "The sign-in password for RouterGuard account " + passwordChangeSession.user.email + " was changed. Other active sessions were requested to be revoked. " + signInContext);
        }
        catch (error) { console.error("Password-change notification delivery failed.", error instanceof Error ? error.message : "unknown error"); }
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


    // All privileged key-management routes require a verified admin session and TOTP.
    const adminKeyRoute = url.pathname.startsWith("/api/admin/activation-keys");
    const adminUsersRoute = url.pathname === "/api/admin/users" || url.pathname.startsWith("/api/admin/users/");
    const adminSecurityEventsRoute = url.pathname === "/api/admin/security-events";
    const adminManagementRoute = adminUsersRoute || adminSecurityEventsRoute;
    const userKeyRoute = url.pathname === "/api/activation-keys/redeem" || url.pathname === "/api/account/entitlement";
    if (adminKeyRoute || adminManagementRoute || userKeyRoute) {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session) return json({ error: "Authentication required" }, 401, origin ?? undefined);
      const account = session.user as typeof session.user & { role?: string; twoFactorEnabled?: boolean };
      if ((adminKeyRoute || adminManagementRoute) && (account.role !== "admin" || !account.twoFactorEnabled)) {
        return json({ error: "Admin role and authenticator MFA are required" }, 403, origin ?? undefined);
      }
      const now = new Date().toISOString();
      if (url.pathname === "/api/admin/users" && request.method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT u.id, u.name, u.email, u.emailVerified AS emailVerified, u.createdAt AS createdAt, COALESCE(c.status,'active') AS status, c.reason AS reason FROM user u LEFT JOIN account_access_controls c ON c.account_id=u.id WHERE COALESCE(u.role,'user') <> 'admin' ORDER BY u.createdAt DESC LIMIT 200"
        ).all();
        return json({ users: rows.results ?? [] }, 200, origin ?? undefined);
      }
      const userControlMatch = url.pathname.match(/^\/api\/admin\/users\/([a-f0-9-]+)\/(disable|enable)$/i);
      if (userControlMatch && request.method === "POST") {
        let body: { reason?: unknown } = {};
        try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
        const userId = userControlMatch[1];
        const action = userControlMatch[2].toLowerCase();
        const target = await env.DB.prepare("SELECT id,email,role FROM user WHERE id=? LIMIT 1").bind(userId).first<{id:string;email:string;role?:string}>();
        if (!target || target.role === "admin") return json({ error: "User not found or administrator accounts cannot be changed here." }, 404, origin ?? undefined);
        const reason = typeof body.reason === "string" ? body.reason.trim().slice(0,240) : "";
        if (action === "disable" && !reason) return json({ error: "A reason is required to disable an account." }, 400, origin ?? undefined);
        if (action === "disable") {
          await env.DB.prepare("INSERT INTO account_access_controls (account_id,status,reason,updated_by,updated_at) VALUES (?,'disabled',?,?,?) ON CONFLICT(account_id) DO UPDATE SET status='disabled',reason=excluded.reason,updated_by=excluded.updated_by,updated_at=excluded.updated_at")
            .bind(userId,reason,session.user.id,now).run();
        } else {
          await env.DB.prepare("INSERT INTO account_access_controls (account_id,status,reason,updated_by,updated_at) VALUES (?,'active',NULL,?,?) ON CONFLICT(account_id) DO UPDATE SET status='active',reason=NULL,updated_by=excluded.updated_by,updated_at=excluded.updated_at")
            .bind(userId,session.user.id,now).run();
        }
        await env.DB.prepare("INSERT INTO admin_audit_events (id,admin_account_id,action,target_id,reason) VALUES (?,?,?,?,?)")
          .bind(crypto.randomUUID(),session.user.id,"account."+action,userId,reason || null).run();
        const controlCf = (request as Request & {cf?:{city?:string;region?:string;country?:string}}).cf;
        const controlLocation = [controlCf?.city,controlCf?.region,controlCf?.country].filter(Boolean).join(", ") || request.headers.get("cf-ipcountry") || "Approximate location unavailable";
        const controlIp = request.headers.get("cf-connecting-ip") || "Unavailable";
        const controlAgent = request.headers.get("user-agent") || "Unavailable";
        await recordSecurityEvent(env,{accountId:userId,email:target.email,eventType:"account."+action,ipAddress:controlIp,location:controlLocation,userAgent:controlAgent});
        if (target.email) {
          try {
            await notifySecurity(env,[target.email,ADMIN_SECURITY_EMAIL],"RouterGuard account access "+action,"Account access "+action,
              "An administrator "+action+" access for RouterGuard account "+target.email+". Reason: "+(reason||"No reason supplied.")+". Approximate location: "+controlLocation+". Public IP: "+controlIp+". Device/browser: "+controlAgent+".");
          } catch (error) {
            console.error("Account access notification delivery failed.", error instanceof Error ? error.message : "unknown error");
          }
        }
        return json({ status: action === "disable" ? "disabled" : "active" },200,origin ?? undefined);
      }
      if (url.pathname === "/api/admin/security-events" && request.method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT id,account_id AS accountId,email,event_type AS eventType,ip_address AS ipAddress,approximate_location AS location,user_agent AS userAgent,created_at AS createdAt FROM security_events ORDER BY created_at DESC LIMIT 100"
        ).all();
        return json({ events: rows.results ?? [] },200,origin ?? undefined);
      }
      if (userKeyRoute && !account.emailVerified) {
        return json({ error: "Verify your email before using activation keys" }, 403, origin ?? undefined);
      }
      if (userKeyRoute) {
        try {
          const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1").bind(session.user.id).first<{status:string}>();
          if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403, origin ?? undefined);
        } catch (error) {
          console.error("Account access status check unavailable. Apply the latest D1 migrations.", error instanceof Error ? error.message : "unknown error");
        }
      }
      if (url.pathname === "/api/admin/activation-keys" && request.method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT id, plan, status, expires_at AS expiresAt, max_activations AS maxActivations, activation_count AS activationCount, created_at AS createdAt, revoked_at AS revokedAt, revoke_reason AS revokeReason FROM activation_keys ORDER BY created_at DESC LIMIT 100"
        ).all();
        return json({ keys: rows.results ?? [] }, 200, origin ?? undefined);
      }

      if (url.pathname === "/api/admin/activation-keys" && request.method === "POST") {
        let body: { plan?: unknown; days?: unknown; maxActivations?: unknown };
        try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
        const plan = body.plan;
        const days = Number(body.days);
        const maxActivations = Number(body.maxActivations);
        if (!["advanced", "pro"].includes(String(plan)) || !Number.isInteger(days) || days < 1 || days > 3650 ||
            !Number.isInteger(maxActivations) || maxActivations < 1 || maxActivations > 1000) {
          return json({ error: "Choose Advanced or Pro, 1–3650 days, and 1–1000 activations." }, 400, origin ?? undefined);
        }
        const random = new Uint8Array(24);
        crypto.getRandomValues(random);
        const rawKey = "RG-" + Array.from(random, byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawKey));
        const keyHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
        const id = crypto.randomUUID();
        const expiresAt = new Date(Date.now() + days * 86400000).toISOString();
        await env.DB.batch([
          env.DB.prepare("INSERT INTO activation_keys (id,key_hash,plan,status,expires_at,max_activations,created_by) VALUES (?,?,?,'active',?,?,?)")
            .bind(id,keyHash,plan,expiresAt,maxActivations,session.user.id),
          env.DB.prepare("INSERT INTO admin_audit_events (id,admin_account_id,action,target_id,metadata_json) VALUES (?,?, 'activation_key.created', ?, ?)")
            .bind(crypto.randomUUID(),session.user.id,id,JSON.stringify({ plan, days, maxActivations, expiresAt }))
        ]);
        return json({ key: rawKey, id, plan, expiresAt, maxActivations, warning: "Copy this key now. It cannot be displayed again." }, 201, origin ?? undefined);
      }

      const revokeMatch = url.pathname.match(/^\/api\/admin\/activation-keys\/([a-f0-9-]+)\/revoke$/i);
      if (revokeMatch && request.method === "POST") {
        let body: { reason?: unknown } = {};
        try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
        const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 240) : "";
        if (!reason) return json({ error: "A short revocation reason is required." }, 400, origin ?? undefined);
        const keyId = revokeMatch[1];
        const changed = await env.DB.prepare("UPDATE activation_keys SET status='revoked', revoked_at=?, revoke_reason=? WHERE id=? AND status IN ('active','deactivated')")
          .bind(now,reason,keyId).run();
        if (!changed.meta.changes) return json({ error: "Key not found or already revoked." }, 404, origin ?? undefined);
        await env.DB.prepare("INSERT INTO admin_audit_events (id,admin_account_id,action,target_id,reason) VALUES (?,?, 'activation_key.revoked', ?, ?)")
          .bind(crypto.randomUUID(),session.user.id,keyId,reason).run();
        return json({ status: "revoked" }, 200, origin ?? undefined);
      }

      if (url.pathname === "/api/activation-keys/redeem" && request.method === "POST") {
        let body: { key?: unknown };
        try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
        const rawKey = typeof body.key === "string" ? body.key.trim().toUpperCase() : "";
        if (!/^RG-[A-F0-9]{48}$/.test(rawKey)) return json({ error: "Invalid activation key." }, 400, origin ?? undefined);
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawKey));
        const keyHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
        const key = await env.DB.prepare("SELECT id, plan, expires_at AS expiresAt FROM activation_keys WHERE key_hash=? AND status='active' AND expires_at>? AND activation_count<max_activations")
          .bind(keyHash,now).first<{id:string;plan:string;expiresAt:string}>();
        if (!key) return json({ error: "Key is invalid, expired, revoked or fully used." }, 400, origin ?? undefined);
        const existing = await env.DB.prepare("SELECT id FROM activation_key_activations WHERE key_id=? AND account_id=? AND deactivated_at IS NULL")
          .bind(key.id,session.user.id).first();
        if (existing) return json({ error: "This account has already used this key." }, 409, origin ?? undefined);
        const reservation = await env.DB.prepare("UPDATE activation_keys SET activation_count=activation_count+1 WHERE id=? AND status='active' AND expires_at>? AND activation_count<max_activations")
          .bind(key.id,now).run();
        if (!reservation.meta.changes) return json({ error: "Key is no longer available." }, 409, origin ?? undefined);
        try {
          await env.DB.prepare("INSERT INTO activation_key_activations (id,key_id,account_id) VALUES (?,?,?)")
            .bind(crypto.randomUUID(),key.id,session.user.id).run();
        } catch {
          await env.DB.prepare("UPDATE activation_keys SET activation_count=MAX(0,activation_count-1) WHERE id=?").bind(key.id).run();
          return json({ error: "This key could not be activated for this account." }, 409, origin ?? undefined);
        }
        await env.DB.prepare("INSERT INTO admin_audit_events (id,admin_account_id,action,target_id,metadata_json) VALUES (?,?, 'activation_key.redeemed', ?, ?)")
          .bind(crypto.randomUUID(),session.user.id,key.id,JSON.stringify({ plan:key.plan })).run();
        return json({ status:"activated",plan:key.plan,expiresAt:key.expiresAt },201,origin ?? undefined);
      }

      if (url.pathname === "/api/account/entitlement" && request.method === "GET") {
        const entitlement = await env.DB.prepare(
          "SELECT k.plan, k.expires_at AS expiresAt FROM activation_key_activations a JOIN activation_keys k ON k.id=a.key_id WHERE a.account_id=? AND a.deactivated_at IS NULL AND k.status='active' AND k.expires_at>? ORDER BY k.expires_at DESC LIMIT 1"
        ).bind(session.user.id,now).first<{plan:string;expiresAt:string}>();
        return json({ plan: entitlement?.plan ?? "basic", expiresAt: entitlement?.expiresAt ?? null },200,origin ?? undefined);
      }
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
