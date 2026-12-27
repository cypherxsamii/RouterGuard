/// <reference path="./router-cwmp.d.mts" />
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { emailOTP, twoFactor } from "better-auth/plugins";
import { sendBrandedGmail, sendBrandedOtpGmail, sendSecurityAlert, sendCampaignGmail, sendSupportRequest, SmtpDeliveryOutcomeUnknownError, type GmailEnv } from "./email/gmail";
import { composeCustomCampaign } from "./email/campaign";
import { normalizeCampaignAiDraft } from "./email/campaign-copy.mjs";
import { ROUTER_INTEGRATIONS } from "./router-integrations";
import { authorizeRouterCommand } from "./router-command-policy.mjs";
import { assessRouterCapability } from "./router-capability-assessment.mjs";
import { deviceInfoManufacturerMatches, routerManufacturerMatches } from "./router-manufacturer-identity.mjs";
import { issueRouterProfileAttestation, verifyRouterProfileAttestation } from "./router-profile-attestation.mjs";
import { buildGetParameterValuesRequest, buildInformResponse, cwmpUnauthorizedResponse, generateCwmpSecret, hashCwmpSecret, matchesCwmpIdentity, parseBasicAuthorization, parseCwmpInform, parseCwmpParameterValuesResponse, parseCwmpFaultResponse, readCwmpHeaderId, verifyCwmpSecret } from "./router-cwmp.mjs";
import { assessCwmpEnrollmentEvidence } from "./router-cwmp-evidence.mjs";
import { normalizeTr181HostInventory } from "./router-cwmp-hosts.mjs";
import { normalizeTr181TrafficCounters } from "./router-cwmp-traffic.mjs";
import { calculateTr181TrafficRates } from "./router-cwmp-traffic-rates.mjs";
import { buildTr098WifiMetadataParameterPaths, buildTr181WifiMetadataParameterPaths, normalizeTr098WifiInventoryCounts, normalizeTr181WifiInventoryCounts, normalizeWifiMetadata } from "./router-cwmp-wifi.mjs";

interface Env extends GmailEnv {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  APP_ORIGINS: string;
  ALLOW_PUBLIC_SIGNUP?: string;
  ADMIN_SECURITY_EMAIL?: string;
  AI?: { run(model: string, input: { messages: Array<{ role: "system" | "user"; content: string }>; max_tokens?: number; temperature?: number }): Promise<{ response?: string }> };
}

function isPrivateRouterGateway(value: string): boolean {
  if (typeof value !== "string" || value.length === 0 || value !== value.trim()) return false;
  const octets = value.split(".");
  if (octets.length === 4 && octets.every((part) => /^(0|[1-9][0-9]{0,2})$/.test(part) && Number(part) <= 255)) {
    return octets[0] === "10" || (octets[0] === "172" && Number(octets[1]) >= 16 && Number(octets[1]) <= 31) || (octets[0] === "192" && octets[1] === "168");
  }
  if (!value.includes(":") || value.includes("%") || !/^[0-9a-f:]+$/i.test(value)) return false;
  try {
    const hostname = new URL("http://[" + value + "]/").hostname.toLowerCase();
    const address = hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : "";
    return address.startsWith("fc") || address.startsWith("fd");
  } catch {
    return false;
  }
}

function allowedOrigins(env: Env): string[] {
  return (env.APP_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean);
}

type WorkerExecutionContext = { waitUntil(promise: Promise<unknown>): void };

const DEFAULT_ADMIN_SECURITY_EMAIL = "cypherxsamii@gmail.com";

function adminSecurityRecipients(env: Env): string[] {
  const recipient = (env.ADMIN_SECURITY_EMAIL || DEFAULT_ADMIN_SECURITY_EMAIL).trim().toLowerCase();
  return recipient ? [recipient] : [];
}

async function notifySecurity(env: Env, recipients: string[], subject: string, heading: string, detail: string) {
  const unique = [...new Set(recipients.map((value) => value.trim().toLowerCase()).filter(Boolean))];
  const eventTime = new Date().toISOString();
  const eventType = subject.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 80) || "security_activity";
  const severity = /failed|disabled|locked|revoked|suspicious|rejected/i.test(subject) ? "warning" : "info";
  const eventWrites = await Promise.allSettled(unique.map(async (email) => {
    await env.DB.prepare(
      "INSERT INTO account_security_events (id,account_id,event_type,severity,title,detail,created_at) SELECT ?,id,?,?,?,?,? FROM user WHERE lower(email)=lower(?)"
    ).bind(crypto.randomUUID(), eventType, severity, heading, detail.slice(0, 4000), eventTime, email).run();
    await env.DB.prepare(
      "DELETE FROM account_security_events WHERE account_id=(SELECT id FROM user WHERE lower(email)=lower(?)) AND id NOT IN (SELECT id FROM account_security_events WHERE account_id=(SELECT id FROM user WHERE lower(email)=lower(?)) ORDER BY created_at DESC,id DESC LIMIT 100)"
    ).bind(email, email).run();
  }));
  const eventFailures = eventWrites.filter((result) => result.status === "rejected").length;
  if (eventFailures) console.error("One or more RouterGuard security events could not be recorded.", { failed: eventFailures, total: unique.length });
  const results = await Promise.allSettled(unique.map((to) => sendSecurityAlert(env, {
    to, subject, heading, detail, eventTime
  })));
  const failed = results.filter((result) => result.status === "rejected").length;
  if (failed) console.error("One or more RouterGuard security alert emails could not be delivered.", { failed, total: unique.length });
}

function scheduleSecurityNotification(ctx: WorkerExecutionContext, env: Env, recipients: string[], subject: string, heading: string, detail: string) {
  ctx.waitUntil(notifySecurity(env, recipients, subject, heading, detail).catch((error) => {
    console.error("RouterGuard security notification task failed.", error instanceof Error ? error.message : "unknown error");
  }));
}

async function retireCwmpEnrollmentsOverEntitlement(env: Env, now: string, accountId?: string): Promise<number> {
  const accountFilter = accountId ? " AND r.account_id=?" : "";
  const sql =
    "WITH ranked AS (" +
    " SELECT r.id, ROW_NUMBER() OVER (PARTITION BY r.account_id ORDER BY r.created_at ASC,r.id ASC) AS enrollment_rank," +
    " COALESCE((SELECT k.max_routers FROM activation_key_activations a JOIN activation_keys k ON k.id=a.key_id" +
    " WHERE a.account_id=r.account_id AND a.deactivated_at IS NULL AND k.status='active' AND k.expires_at>?" +
    " ORDER BY CASE k.plan WHEN 'pro' THEN 2 WHEN 'advanced' THEN 1 ELSE 0 END DESC,k.expires_at DESC LIMIT 1),1) AS max_routers" +
    " FROM router_cwmp_enrollments r WHERE r.status IN ('pending','connected') AND r.expires_at>?" + accountFilter +
    ") UPDATE router_cwmp_enrollments SET status='revoked',revoked_at=COALESCE(revoked_at,?),rpc_state='idle'," +
    " rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL,rpc_profile='igd',rpc_kind='device_info',rpc_host_count=0," +
    " device_info_json=NULL,device_info_updated_at=NULL,connected_hosts_json=NULL,connected_hosts_updated_at=NULL," +
    " connected_hosts_status='not_requested',traffic_counters_json=NULL,traffic_counters_updated_at=NULL,traffic_counters_status='not_requested',wifi_inventory_json=NULL,wifi_inventory_updated_at=NULL,wifi_inventory_status='not_requested',wifi_metadata_json=NULL,wifi_metadata_updated_at=NULL,wifi_metadata_status='not_requested',updated_at=? WHERE id IN (SELECT id FROM ranked WHERE enrollment_rank>max_routers)";
  const query = env.DB.prepare(sql);
  const result = accountId
    ? await query.bind(now, now, accountId, now, now).run()
    : await query.bind(now, now, now, now).run();
  return result.meta?.changes ?? 0;
}

async function recordAdminAudit(
  env: Env,
  adminAccountId: string,
  action: string,
  targetId: string | null,
  reason: string | null,
  metadata: Record<string, string | number | boolean | null> = {}
): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO admin_audit_events (id,admin_account_id,action,target_id,reason,created_at,metadata_json) VALUES (?,?,?,?,?,?,?)"
  ).bind(crypto.randomUUID(), adminAccountId, action, targetId, reason, new Date().toISOString(), JSON.stringify(metadata)).run();
  await env.DB.prepare(
    "DELETE FROM admin_audit_events WHERE id NOT IN (SELECT id FROM admin_audit_events ORDER BY created_at DESC,id DESC LIMIT 1000)"
  ).run();
}

function createAuth(env: Env, ctx: WorkerExecutionContext) {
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
    // D1-backed counters survive Worker isolate recycling and are shared across instances.
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 3 },
        "/request-password-reset": { window: 300, max: 3 },
        "/reset-password": { window: 300, max: 5 }
      }
    },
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
        // Do not make the public reset-request response wait for email delivery.
        // This keeps account-existence timing less distinguishable while
        // Cloudflare continues the delivery task after the response returns.
        ctx.waitUntil((async () => {
          try {
            await sendBrandedGmail(env, {
              to: user.email,
              kind: "reset",
              actionUrl: url,
              recipientName: user.name,
              expiryMinutes: 30
            });
            await notifySecurity(env, adminSecurityRecipients(env), "RouterGuard password recovery requested", "Password recovery requested", "A password-reset link was requested for account " + user.email + ". The private reset link was sent only to that account email.");
          } catch (error) {
            console.error("Password-reset email delivery failed.", error instanceof Error ? error.message : "unknown error");
          }
        })());
      },
      onPasswordReset: async ({ user }) => {
        scheduleSecurityNotification(ctx, env, [user.email, ...adminSecurityRecipients(env)], "RouterGuard password changed", "Password successfully changed", "The password for RouterGuard account " + user.email + " was successfully changed.");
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
        changeEmail: { enabled: true, verifyCurrentEmail: true },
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
  async scheduled(_event: ScheduledController, env: Env, ctx: WorkerExecutionContext): Promise<void> {
    ctx.waitUntil((async () => {
      const now = new Date();
      const nowIso = now.toISOString();
      // Retire expired CWMP credentials during the scheduled maintenance pass so
      // stale enrollments stop occupying the active-profile unique index even
      // when the account does not attempt another enrollment.
      await env.DB.prepare(
        "UPDATE router_cwmp_enrollments SET status='revoked',revoked_at=COALESCE(revoked_at,?),rpc_state='idle',rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL,rpc_profile='igd',rpc_kind='device_info',rpc_host_count=0,device_info_json=NULL,device_info_updated_at=NULL,connected_hosts_json=NULL,connected_hosts_updated_at=NULL,connected_hosts_status='not_requested',traffic_counters_json=NULL,traffic_counters_updated_at=NULL,traffic_counters_status='not_requested',wifi_inventory_json=NULL,wifi_inventory_updated_at=NULL,wifi_inventory_status='not_requested',wifi_metadata_json=NULL,wifi_metadata_updated_at=NULL,wifi_metadata_status='not_requested',updated_at=? WHERE status IN ('pending','connected') AND expires_at<=?"
      ).bind(nowIso, nowIso, nowIso).run();
      // Release abandoned read-only RPC slots even if a router never polls again.
      // Five minutes is the same response window enforced by the ACS request path.
      await env.DB.prepare(
        "UPDATE router_cwmp_enrollments SET rpc_state='idle',rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL,rpc_profile='igd',connected_hosts_status=CASE WHEN rpc_kind IN ('hosts_count','hosts') THEN 'error' ELSE connected_hosts_status END,traffic_counters_status=CASE WHEN rpc_kind='traffic' THEN 'error' ELSE traffic_counters_status END,wifi_inventory_status=CASE WHEN rpc_kind='wifi' THEN 'error' ELSE wifi_inventory_status END,wifi_metadata_status=CASE WHEN rpc_kind='wifi_metadata' THEN 'error' ELSE wifi_metadata_status END,rpc_kind='device_info',rpc_host_count=0,updated_at=? WHERE status IN ('pending','connected') AND expires_at>? AND rpc_state IN ('queued','awaiting_response') AND (rpc_started_at IS NULL OR julianday(rpc_started_at) IS NULL OR julianday(rpc_started_at)<=julianday(?,'-5 minutes') OR julianday(rpc_started_at)>julianday(?))"
      ).bind(nowIso, nowIso, nowIso, nowIso).run();
      // Keep only a rolling day of hashed source-IP authentication counters.
      await env.DB.prepare("DELETE FROM router_cwmp_auth_attempts WHERE window_bucket<?")
        .bind(Math.floor((Date.now()-86400000)/600000)).run();
      // Reconcile active router credentials against the effective plan after revocation or expiry.
      await retireCwmpEnrollmentsOverEntitlement(env, nowIso);
      const today = nowIso.slice(0, 10);
      const rows = await env.DB.prepare(
        "SELECT DISTINCT a.id AS activationId, u.email, k.expires_at AS expiresAt FROM activation_key_activations a JOIN activation_keys k ON k.id=a.key_id JOIN user u ON u.id=a.account_id WHERE a.deactivated_at IS NULL AND k.status='active' AND ((date(k.expires_at)=date(?,'+10 days')) OR (date(k.expires_at)>date(?) AND date(k.expires_at)<=date(?,'+3 days')) OR k.expires_at<=?)"
      ).bind(today, today, today, nowIso).all<{activationId:string;email:string;expiresAt:string}>();
      for (const row of rows.results ?? []) {
        const expiry = new Date(row.expiresAt);
        const daysLeft = Math.ceil((expiry.getTime() - now.getTime()) / 86400000);
        const type = daysLeft <= 0 ? "expired" : daysLeft <= 3 ? "last3_" + today : "10_day";
        const already = await env.DB.prepare("SELECT 1 AS found FROM activation_expiry_notifications WHERE activation_id=? AND reminder_type=?").bind(row.activationId,type).first();
        if (already) continue;
        try {
          await sendSecurityAlert(env, {
            to: row.email,
            subject: daysLeft <= 0 ? "RouterGuard plan expired" : "RouterGuard plan expiry reminder",
            heading: daysLeft <= 0 ? "Your RouterGuard plan has expired" : "Your RouterGuard plan is nearing expiry",
            detail: daysLeft <= 0
              ? "Your RouterGuard plan expired on " + row.expiresAt + ". Renew your plan with a new activation key to continue using paid features."
              : "Your RouterGuard " + (daysLeft === 10 ? "10-day" : "daily final-three-days") + " expiry reminder: your plan expires on " + row.expiresAt + " (" + daysLeft + " day(s) remaining).",
            eventTime: nowIso
          });
          await env.DB.prepare("INSERT OR IGNORE INTO activation_expiry_notifications (activation_id,reminder_type,sent_at) VALUES (?,?,?)").bind(row.activationId,type,nowIso).run();
        } catch (error) {
          console.error("Plan expiry reminder delivery failed.", error instanceof Error ? error.message : "unknown error");
        }
      }
    })());
  },
  async fetch(request: Request, env: Env, ctx: WorkerExecutionContext): Promise<Response> {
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

    if (url.pathname === "/api/router-integrations") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, origin ?? undefined);      return json({
        registryVersion: "2026-12-20.1",
        integrations: ROUTER_INTEGRATIONS
      }, 200, origin ?? undefined);
    }

    if (url.pathname === "/api/network/context" && request.method === "GET") {
      // Cloudflare connection metadata identifies the public network operator.
      // This response is not written to D1 or an activity log.
      const cf = (request as Request & { cf?: { asn?: number; asOrganization?: string; city?: string; region?: string; country?: string } }).cf;
      return json({
        publicIp: request.headers.get("cf-connecting-ip") || null,
        asn: typeof cf?.asn === "number" ? cf.asn : null,
        asOrganization: cf?.asOrganization || null,
        city: cf?.city || null,
        region: cf?.region || null,
        country: cf?.country || request.headers.get("cf-ipcountry") || null
      }, 200, origin ?? undefined);
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return json({ service: "routerguard", status: "ok" }, 200, origin ?? undefined);
    }

    if (url.pathname === "/ready" && request.method === "GET") {
      let databaseReady = false;
      let cwmpSchemaReady = false;
      try {
        const requiredColumns: Record<string, string[]> = {
          user: ["id", "name", "email", "emailVerified", "role", "twoFactorEnabled"],
          session: ["id", "userId", "token", "expiresAt"],
          account: ["id", "userId", "accountId", "providerId", "password"],
          verification: ["id", "identifier", "value", "expiresAt"],
          rateLimit: ["id", "key", "count", "lastRequest"],
          twoFactor: ["id", "userId", "secret", "backupCodes", "verified", "failedVerificationCount", "lockedUntil"],
          account_access_controls: ["account_id", "status"],
          activation_keys: ["id", "key_hash", "max_activations", "max_routers", "activation_count"],
          support_requests: ["id", "account_id", "kind", "created_at"],
          account_security_events: ["id", "account_id", "event_type", "severity", "title", "detail", "created_at"],
        };
        databaseReady = true;
        for (const [table, required] of Object.entries(requiredColumns)) {
          const columns = await env.DB.prepare(`PRAGMA table_info("${table}")`).all<{name:string}>();
          const available = new Set((columns.results ?? []).map((column) => column.name));
          if (!required.every((column) => available.has(column))) {
            databaseReady = false;
            break;
          }
        }
        const requiredCwmpColumns: Record<string, string[]> = {
          router_cwmp_enrollments: [
            "id", "account_id", "router_profile_id", "username", "secret_hash",
            "expected_manufacturer", "expected_product_class", "expected_serial_number",
            "observed_manufacturer", "observed_oui", "observed_product_class", "observed_serial_number",
            "status", "created_at", "updated_at", "last_inform_at", "inform_count",
            "expires_at", "revoked_at", "rpc_state", "rpc_id", "rpc_namespace",
            "device_info_json", "device_info_updated_at", "rpc_started_at", "rpc_profile",
            "rpc_kind", "rpc_host_count", "connected_hosts_json", "connected_hosts_updated_at",
            "connected_hosts_status", "rpc_host_interface_index", "rpc_host_interface_queue",
            "traffic_counters_json", "traffic_counters_updated_at", "traffic_counters_status",
            "wifi_inventory_json", "wifi_inventory_updated_at", "wifi_inventory_status", "wifi_metadata_json", "wifi_metadata_updated_at", "wifi_metadata_status"
          ],
          router_cwmp_auth_attempts: ["ip_hash", "window_bucket", "attempts", "created_at"]
        };
        cwmpSchemaReady = true;
        for (const [table, required] of Object.entries(requiredCwmpColumns)) {
          const columns = await env.DB.prepare(`PRAGMA table_info("${table}")`).all<{name:string}>();
          const available = new Set((columns.results ?? []).map((column) => column.name));
          if (!required.every((column) => available.has(column))) {
            cwmpSchemaReady = false;
            break;
          }
        }
      } catch {
        databaseReady = false;
        cwmpSchemaReady = false;
      }
      const authReady = Boolean(env.BETTER_AUTH_SECRET && env.BETTER_AUTH_SECRET.length >= 32 && env.BETTER_AUTH_URL && allowedOrigins(env).length > 0);
      const emailReady = Boolean(
        env.GOOGLE_APP_PASSWORD?.trim() &&
        env.ROUTERGUARD_FROM_EMAIL?.trim() &&
        env.ROUTERGUARD_LOGO_URL?.trim()
      );
      const signupEnabled = env.ALLOW_PUBLIC_SIGNUP === "true";
      const ready = databaseReady && cwmpSchemaReady && authReady && (!signupEnabled || emailReady);
      return json({
        service: "routerguard",
        status: ready ? "ready" : "not-ready",
        checks: {
          databaseSchema: databaseReady,
          cwmpSchema: cwmpSchemaReady,
          authenticationConfig: authReady,
          emailDeliveryConfigured: emailReady,
          publicSignupEnabled: signupEnabled
        }
      }, ready ? 200 : 503, origin ?? undefined);
    }


    if (url.pathname === "/api/router/cwmp/acs") {
 if(request.method!=="POST")return new Response("Method not allowed",{status:405,headers:{"cache-control":"no-store"}});
 if(url.protocol!=="https:")return new Response("HTTPS required",{status:400,headers:{"cache-control":"no-store"}});
 const rejectUnauthorized=async():Promise<Response>=>{
  const clientIp=request.headers.get("CF-Connecting-IP");
  if(!clientIp)return new Response("CWMP source identity unavailable.",{status:503,headers:{"cache-control":"no-store"}});
  if(clientIp){
   try{
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(clientIp));
    const ipHash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
    const bucket=Math.floor(Date.now()/600000);
    const attempt=await env.DB.prepare("INSERT INTO router_cwmp_auth_attempts (ip_hash,window_bucket,attempts,created_at) VALUES (?,?,1,?) ON CONFLICT(ip_hash,window_bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts").bind(ipHash,bucket,new Date().toISOString()).first<{attempts:number}>();
    if((attempt?.attempts??0)>10)return new Response("Too many CWMP authentication failures.",{status:429,headers:{"cache-control":"no-store","retry-after":String(Math.max(1,Math.ceil(((bucket+1)*600000-Date.now())/1000))) }});
   }catch{return new Response("CWMP authentication temporarily unavailable.",{status:503,headers:{"cache-control":"no-store"}});}
  }
  return cwmpUnauthorizedResponse();
 };
 const credentials=parseBasicAuthorization(request.headers.get("authorization"));if(!credentials)return await rejectUnauthorized();
 type CwmpEnrollmentRow={id:string;account_id:string;secret_hash:string;expected_manufacturer:string;expected_product_class:string;expected_serial_number:string|null;observed_serial_number:string|null;status:string;expires_at:string;rpc_state:"idle"|"queued"|"awaiting_response";rpc_id:string|null;rpc_namespace:string|null;rpc_started_at:string|null;rpc_profile:"igd"|"device2";rpc_kind:"device_info"|"hosts_count"|"hosts"|"traffic"|"wifi"|"wifi_metadata";rpc_host_count:number;rpc_host_interface_index:number;rpc_host_interface_queue:string;connected_hosts_json:string|null;traffic_counters_json:string|null;traffic_counters_updated_at:string|null;traffic_counters_status:"not_requested"|"pending"|"available"|"empty"|"unsupported"|"error";wifi_inventory_json:string|null;wifi_inventory_updated_at:string|null;wifi_inventory_status:"not_requested"|"pending"|"available"|"unsupported"|"error";wifi_metadata_json:string|null;wifi_metadata_updated_at:string|null;wifi_metadata_status:"not_requested"|"pending"|"available"|"unsupported"|"error"};
 let enrollment:CwmpEnrollmentRow|null=null;
 try{enrollment=await env.DB.prepare("SELECT id,account_id,secret_hash,expected_manufacturer,expected_product_class,expected_serial_number,observed_serial_number,status,expires_at,rpc_state,rpc_id,rpc_namespace,rpc_started_at,rpc_profile,rpc_kind,rpc_host_count,rpc_host_interface_index,rpc_host_interface_queue,connected_hosts_json,traffic_counters_json,traffic_counters_updated_at,traffic_counters_status,wifi_inventory_json,wifi_inventory_updated_at,wifi_inventory_status,wifi_metadata_json,wifi_metadata_updated_at,wifi_metadata_status FROM router_cwmp_enrollments WHERE username=? AND status IN ('pending','connected') AND expires_at>? LIMIT 1").bind(credentials.username,new Date().toISOString()).first<CwmpEnrollmentRow>();}catch{return new Response("CWMP service migration is not applied.",{status:503,headers:{"cache-control":"no-store"}});}
 if(!enrollment||!(await verifyCwmpSecret(credentials.password,enrollment.secret_hash)))return await rejectUnauthorized();
 const quotaNow = new Date().toISOString();
 if (await retireCwmpEnrollmentsOverEntitlement(env, quotaNow, enrollment.account_id)) {
  enrollment = await env.DB.prepare("SELECT id,account_id,secret_hash,expected_manufacturer,expected_product_class,expected_serial_number,observed_serial_number,status,expires_at,rpc_state,rpc_id,rpc_namespace,rpc_started_at,rpc_profile,rpc_kind,rpc_host_count,rpc_host_interface_index,rpc_host_interface_queue,connected_hosts_json,traffic_counters_json,traffic_counters_updated_at,traffic_counters_status,wifi_inventory_json,wifi_inventory_updated_at,wifi_inventory_status FROM router_cwmp_enrollments WHERE username=? AND status IN ('pending','connected') AND expires_at>? LIMIT 1").bind(credentials.username,quotaNow).first<CwmpEnrollmentRow>();
  if(!enrollment||!(await verifyCwmpSecret(credentials.password,enrollment.secret_hash)))return await rejectUnauthorized();
 }
 const queueDevice2Fallback=async():Promise<Response>=>{
  const nextId="rg-"+crypto.randomUUID().replace(/-/g,""),queuedAt=new Date().toISOString();
  const queued=await env.DB.prepare("UPDATE router_cwmp_enrollments SET rpc_state='queued',rpc_id=?,rpc_profile='device2',rpc_kind='device_info',rpc_host_count=0,rpc_host_interface_queue='[]',connected_hosts_json=NULL,rpc_started_at=?,updated_at=? WHERE id=? AND rpc_state='awaiting_response' AND rpc_id=? AND rpc_profile='igd' AND rpc_kind='device_info' AND status IN ('pending','connected') AND expires_at>?").bind(nextId,queuedAt,queuedAt,enrollment!.id,enrollment!.rpc_id,queuedAt).run();
  if((queued.meta?.changes??0)!==1)return new Response("CWMP data-model fallback is no longer active.",{status:409,headers:{"cache-control":"no-store"}});
  return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 };

 const queueHostsCount=async():Promise<Response>=>{
  const nextId="rg-"+crypto.randomUUID().replace(/-/g,""),queuedAt=new Date().toISOString();
  const queued=await env.DB.prepare("UPDATE router_cwmp_enrollments SET rpc_state='queued',rpc_id=?,rpc_profile=?,rpc_kind='hosts_count',rpc_host_count=0,rpc_host_interface_queue='[]',connected_hosts_json=NULL,rpc_started_at=?,connected_hosts_status='pending',updated_at=? WHERE id=? AND rpc_state='awaiting_response' AND rpc_id=? AND rpc_kind='device_info' AND status IN ('pending','connected') AND expires_at>?").bind(nextId,enrollment!.rpc_profile,queuedAt,queuedAt,enrollment!.id,enrollment!.rpc_id,queuedAt).run();
  if((queued.meta?.changes??0)!==1)return new Response("CWMP host inventory request is no longer active.",{status:409,headers:{"cache-control":"no-store"}});
  return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 };
 const queueHosts=async(hostCount:number,hostInterfaceIndex=1,remainingInterfaces:Array<{index:number;count:number}>=[],accumulatedHostsJson:string|null=null):Promise<Response>=>{
  const boundedCount=Math.max(1,Math.min(64,hostCount));
  const nextId="rg-"+crypto.randomUUID().replace(/-/g,""),queuedAt=new Date().toISOString();
  const queueJson=JSON.stringify(remainingInterfaces.filter(item=>Number.isInteger(item.index)&&item.index>=1&&item.index<=4&&Number.isInteger(item.count)&&item.count>0&&item.count<=65535));
  const queued=await env.DB.prepare("UPDATE router_cwmp_enrollments SET rpc_state='queued',rpc_id=?,rpc_profile=?,rpc_kind='hosts',rpc_host_count=?,rpc_host_interface_index=?,rpc_host_interface_queue=?,connected_hosts_json=?,rpc_started_at=?,connected_hosts_status='pending',updated_at=? WHERE id=? AND rpc_state='awaiting_response' AND rpc_id=? AND rpc_kind IN ('hosts_count','hosts') AND status IN ('pending','connected') AND expires_at>?").bind(nextId,enrollment!.rpc_profile,boundedCount,hostInterfaceIndex,queueJson,accumulatedHostsJson,queuedAt,queuedAt,enrollment!.id,enrollment!.rpc_id,queuedAt).run();
  if((queued.meta?.changes??0)!==1)return new Response("CWMP host inventory request is no longer active.",{status:409,headers:{"cache-control":"no-store"}});
  return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 };
 const queueDevice2HostsFallback=async():Promise<Response>=>{
  const nextId="rg-"+crypto.randomUUID().replace(/-/g,""),queuedAt=new Date().toISOString();
  const queued=await env.DB.prepare("UPDATE router_cwmp_enrollments SET rpc_state='queued',rpc_id=?,rpc_profile='device2',rpc_kind='hosts_count',rpc_host_count=0,rpc_started_at=?,connected_hosts_status='pending',updated_at=? WHERE id=? AND rpc_state='awaiting_response' AND rpc_id=? AND rpc_profile='igd' AND rpc_kind IN ('hosts_count','hosts') AND status IN ('pending','connected') AND expires_at>?").bind(nextId,queuedAt,queuedAt,enrollment!.id,enrollment!.rpc_id,queuedAt).run();
  if((queued.meta?.changes??0)!==1)return new Response("CWMP host inventory fallback is no longer active.",{status:409,headers:{"cache-control":"no-store"}});
  return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 };
 const finishHostInventory=async(status:"available"|"empty"|"unsupported"|"error",hostsJson:string|null=null):Promise<Response>=>{
  const completedAt=new Date().toISOString(),nextId="rg-"+crypto.randomUUID().replace(/-/g,"");
  const completed=await env.DB.prepare("UPDATE router_cwmp_enrollments SET connected_hosts_json=?,connected_hosts_updated_at=?,connected_hosts_status=?,rpc_state='queued',rpc_id=?,rpc_namespace=COALESCE(rpc_namespace,'urn:dslforum-org:cwmp-1-0'),rpc_started_at=?,rpc_profile='device2',rpc_kind='traffic',rpc_host_count=16,rpc_host_interface_queue='[]',traffic_counters_status='pending',updated_at=? WHERE id=? AND rpc_state='awaiting_response' AND rpc_id=? AND status IN ('pending','connected') AND expires_at>?").bind(hostsJson,completedAt,status,nextId,completedAt,completedAt,enrollment!.id,enrollment!.rpc_id,completedAt).run();
  if((completed.meta?.changes??0)!==1)return new Response("CWMP response is no longer active.",{status:409,headers:{"cache-control":"no-store"}});
  return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 };
 const finishTrafficInventory=async(status:"available"|"empty"|"unsupported"|"error",trafficJson:string|null=null):Promise<Response>=>{
  const completedAt=new Date().toISOString();
  let enrichedJson:string|null=null;
  let rateSnapshot:{reportedCount:number;returnedCount:number;truncated:boolean;sampleIntervalMs:number|null;interfaces:Array<{index:number;name:string;status:string;bytesSent:string|null;bytesReceived:string|null;packetsSent:string|null;packetsReceived:string|null;txBytesPerSecond:string|null;rxBytesPerSecond:string|null;rateStatus:"baseline"|"available"|"counter_reset"|"incomplete"}>}|null=null;
  if((status==="available"||status==="empty")&&trafficJson){
   try{
    const current=JSON.parse(trafficJson) as {reportedCount:number;returnedCount:number;truncated:boolean;interfaces:Array<{index:number;name:string;status:string;bytesSent:string|null;bytesReceived:string|null;packetsSent:string|null;packetsReceived:string|null}>};
    const previous=enrollment!.traffic_counters_json?JSON.parse(enrollment!.traffic_counters_json) as typeof current:null;
    const previousAt=Date.parse(enrollment!.traffic_counters_updated_at||"");
    const elapsedMs=Number.isFinite(previousAt)?Date.parse(completedAt)-previousAt:0;
    rateSnapshot=calculateTr181TrafficRates(current,previous,elapsedMs);
    enrichedJson=JSON.stringify(rateSnapshot);
   }catch{return new Response("CWMP traffic snapshot could not be normalized.",{status:422,headers:{"cache-control":"no-store"}});}
  }
  const nextId="rg-"+crypto.randomUUID().replace(/-/g,"");
  const completed=await env.DB.prepare("UPDATE router_cwmp_enrollments SET traffic_counters_json=?,traffic_counters_updated_at=?,traffic_counters_status=?,rpc_state='queued',rpc_id=?,rpc_namespace=COALESCE(rpc_namespace,'urn:dslforum-org:cwmp-1-0'),rpc_started_at=?,rpc_profile='device2',rpc_kind='wifi',rpc_host_count=0,rpc_host_interface_index=1,rpc_host_interface_queue='[]',wifi_inventory_status='pending',updated_at=? WHERE id=? AND rpc_state='awaiting_response' AND rpc_id=? AND rpc_kind='traffic' AND status IN ('pending','connected') AND expires_at>?").bind(enrichedJson,completedAt,status,nextId,completedAt,completedAt,enrollment!.id,enrollment!.rpc_id,completedAt).run();
  if((completed.meta?.changes??0)!==1)return new Response("CWMP traffic response is no longer active.",{status:409,headers:{"cache-control":"no-store"}});
  return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 };
 const queueWifiIgdFallback=async():Promise<Response>=>{
  const fallbackId="rg-"+crypto.randomUUID().replace(/-/g,"");
  const fallbackAt=new Date().toISOString();
  const queued=await env.DB.prepare("UPDATE router_cwmp_enrollments SET rpc_state='queued',rpc_id=?,rpc_namespace=COALESCE(rpc_namespace,'urn:dslforum-org:cwmp-1-0'),rpc_started_at=?,rpc_profile='igd',rpc_kind='wifi',wifi_inventory_status='pending',updated_at=? WHERE id=? AND rpc_state='awaiting_response' AND rpc_id=? AND rpc_kind='wifi' AND rpc_profile='device2' AND status IN ('pending','connected') AND expires_at>?").bind(fallbackId,fallbackAt,fallbackAt,enrollment!.id,enrollment!.rpc_id,fallbackAt).run();
  if((queued.meta?.changes??0)!==1)return new Response("CWMP Wi-Fi fallback is no longer active.",{status:409,headers:{"cache-control":"no-store"}});
  return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 };
 const finishWifiInventory=async(status:"available"|"unsupported"|"error",wifiJson:string|null=null):Promise<Response>=>{
  const completedAt=new Date().toISOString();
  let metadataPaths:string[]=[];
  if(status==="available"&&wifiJson){
   try{const counts=JSON.parse(wifiJson) as any;const raw=enrollment!.rpc_profile==="igd"?buildTr098WifiMetadataParameterPaths({"InternetGatewayDevice.LANDevice.1.WLANConfigurationNumberOfEntries":String(counts.wlanConfigurations?.reportedCount??"")}):buildTr181WifiMetadataParameterPaths({"Device.WiFi.RadioNumberOfEntries":String(counts.radios?.reportedCount??""),"Device.WiFi.SSIDNumberOfEntries":String(counts.ssids?.reportedCount??""),"Device.WiFi.AccessPointNumberOfEntries":String(counts.accessPoints?.reportedCount??"")});metadataPaths=raw.slice(0,160);}catch{metadataPaths=[];}
  }
  if(metadataPaths.length){
   const nextId="rg-"+crypto.randomUUID().replace(/-/g,"");
   const completed=await env.DB.prepare("UPDATE router_cwmp_enrollments SET wifi_inventory_json=?,wifi_inventory_updated_at=?,wifi_inventory_status=?,wifi_metadata_status='pending',rpc_state='queued',rpc_id=?,rpc_kind='wifi_metadata',rpc_namespace=COALESCE(rpc_namespace,'urn:dslforum-org:cwmp-1-0'),rpc_started_at=?,updated_at=? WHERE id=? AND rpc_state='awaiting_response' AND rpc_id=? AND rpc_kind='wifi' AND status IN ('pending','connected') AND expires_at>?").bind(wifiJson,completedAt,status,nextId,completedAt,completedAt,enrollment!.id,enrollment!.rpc_id,completedAt).run();
   if((completed.meta?.changes??0)!==1)return new Response("CWMP Wi-Fi response is no longer active.",{status:409,headers:{"cache-control":"no-store"}});
   return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
  }
  const completed=await env.DB.prepare("UPDATE router_cwmp_enrollments SET wifi_inventory_json=?,wifi_inventory_updated_at=?,wifi_inventory_status=?,wifi_metadata_json=NULL,wifi_metadata_updated_at=?,wifi_metadata_status='unsupported',rpc_state='idle',rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL,rpc_profile='igd',rpc_kind='device_info',rpc_host_count=0,rpc_host_interface_index=1,rpc_host_interface_queue='[]',updated_at=? WHERE id=? AND rpc_state='awaiting_response' AND rpc_id=? AND rpc_kind='wifi' AND status IN ('pending','connected') AND expires_at>?").bind(wifiJson,completedAt,status,completedAt,completedAt,enrollment!.id,enrollment!.rpc_id,completedAt).run();
  if((completed.meta?.changes??0)!==1)return new Response("CWMP Wi-Fi response is no longer active.",{status:409,headers:{"cache-control":"no-store"}});
  return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 };
 const finishWifiMetadata=async(status:"available"|"unsupported"|"error",metadataJson:string|null=null):Promise<Response>=>{
  const completedAt=new Date().toISOString();
  const completed=await env.DB.prepare("UPDATE router_cwmp_enrollments SET wifi_metadata_json=?,wifi_metadata_updated_at=?,wifi_metadata_status=?,rpc_state='idle',rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL,rpc_profile='igd',rpc_kind='device_info',rpc_host_count=0,rpc_host_interface_index=1,rpc_host_interface_queue='[]',updated_at=? WHERE id=? AND rpc_state='awaiting_response' AND rpc_id=? AND rpc_kind='wifi_metadata' AND status IN ('pending','connected') AND expires_at>?").bind(metadataJson,completedAt,status,completedAt,enrollment!.id,enrollment!.rpc_id,completedAt).run();
  if((completed.meta?.changes??0)!==1)return new Response("CWMP Wi-Fi metadata response is no longer active.",{status:409,headers:{"cache-control":"no-store"}});
  return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 };
 const maxCwmpBodyBytes=65536;
 const declaredLength=Number(request.headers.get("content-length"));
 if(Number.isFinite(declaredLength)&&declaredLength>maxCwmpBodyBytes)return new Response("CWMP body too large",{status:413,headers:{"cache-control":"no-store"}});
 let xml="";
 if(request.body){
  const reader=request.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false});let totalBytes=0;
  try{
   while(true){
    const chunk=await reader.read();if(chunk.done)break;
    totalBytes+=chunk.value.byteLength;
    if(totalBytes>maxCwmpBodyBytes){await reader.cancel();return new Response("CWMP body too large",{status:413,headers:{"cache-control":"no-store"}});}
    xml+=decoder.decode(chunk.value,{stream:true});
   }
   xml+=decoder.decode();
  }catch{
   try{await reader.cancel();}catch{}
   return new Response("Invalid CWMP body",{status:400,headers:{"cache-control":"no-store"}});
  }
 }
 if(xml.trim()){
  const contentTypeHeader=request.headers.get("content-type")||"";
  const contentType=contentTypeHeader.split(";",1)[0].trim().toLowerCase();
  const contentTypeParameters=contentTypeHeader.split(";").slice(1).map(value=>value.trim());
  const charsetParameters=contentTypeParameters.filter(value=>/^charset\s*=/i.test(value));
  const validCharset=charsetParameters.length===0||(charsetParameters.length===1&&/^charset\s*=\s*(?:"utf-8"|'utf-8'|utf-8)$/i.test(charsetParameters[0]));
  const contentEncoding=(request.headers.get("content-encoding")||"identity").trim().toLowerCase();
  if(contentType!=="text/xml"&&contentType!=="application/xml")return new Response("Unsupported CWMP content type",{status:415,headers:{"cache-control":"no-store"}});
  if(!validCharset)return new Response("Unsupported CWMP character encoding",{status:415,headers:{"cache-control":"no-store"}});
  if(contentEncoding!=="identity")return new Response("Unsupported CWMP content encoding",{status:415,headers:{"cache-control":"no-store"}});
 }
 const rpcStartedAt=Date.parse(enrollment.rpc_started_at||"");
 const rpcExpired=enrollment.rpc_state!=="idle"&&(!Number.isFinite(rpcStartedAt)||rpcStartedAt>Date.now()||Date.now()-rpcStartedAt>5*60*1000);
 if(rpcExpired){
  const resetAt=new Date().toISOString();
  const reset=await env.DB.prepare("UPDATE router_cwmp_enrollments SET rpc_state='idle',rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL,rpc_profile='igd',connected_hosts_status=CASE WHEN rpc_kind IN ('hosts_count','hosts') THEN 'error' ELSE connected_hosts_status END,traffic_counters_status=CASE WHEN rpc_kind='traffic' THEN 'error' ELSE traffic_counters_status END,wifi_metadata_status=CASE WHEN rpc_kind='wifi_metadata' THEN 'error' ELSE wifi_metadata_status END,rpc_kind='device_info',rpc_host_count=0,updated_at=? WHERE id=? AND rpc_state=? AND rpc_id IS ? AND status IN ('pending','connected') AND expires_at>?").bind(resetAt,enrollment.id,enrollment.rpc_state,enrollment.rpc_id,resetAt).run();
  if((reset.meta?.changes??0)!==1)return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 }
 if(!xml.trim()){
  if(!rpcExpired&&enrollment.rpc_state==="queued"&&enrollment.rpc_id){
   const pollAt=new Date().toISOString();
   const claim=await env.DB.prepare("UPDATE router_cwmp_enrollments SET rpc_state='awaiting_response',updated_at=? WHERE id=? AND rpc_state='queued' AND rpc_id=? AND status IN ('pending','connected') AND expires_at>?").bind(pollAt,enrollment.id,enrollment.rpc_id,pollAt).run();
   if((claim.meta?.changes??0)!==1)return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
   let metadataPaths:string[]=[];if(enrollment.rpc_kind==="wifi_metadata"){try{const counts=JSON.parse(enrollment.wifi_inventory_json||"{}") as any;metadataPaths=enrollment.rpc_profile==="igd"?buildTr098WifiMetadataParameterPaths({"InternetGatewayDevice.LANDevice.1.WLANConfigurationNumberOfEntries":String(counts.wlanConfigurations?.reportedCount??"")}):buildTr181WifiMetadataParameterPaths({"Device.WiFi.RadioNumberOfEntries":String(counts.radios?.reportedCount??""),"Device.WiFi.SSIDNumberOfEntries":String(counts.ssids?.reportedCount??""),"Device.WiFi.AccessPointNumberOfEntries":String(counts.accessPoints?.reportedCount??"")});}catch{return new Response("Wi-Fi metadata inventory is unavailable.",{status:409,headers:{"cache-control":"no-store"}});}}return new Response(buildGetParameterValuesRequest(enrollment.rpc_id,enrollment.rpc_namespace || "urn:dslforum-org:cwmp-1-0",enrollment.rpc_profile,enrollment.rpc_kind,enrollment.rpc_host_count||64,enrollment.rpc_host_interface_index||1,metadataPaths),{status:200,headers:{"content-type":"text/xml; charset=utf-8","cache-control":"no-store"}});
  }
  return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 }
 let identity:ReturnType<typeof parseCwmpInform>;try{identity=parseCwmpInform(xml);}catch{return new Response("Invalid CWMP message",{status:400,headers:{"cache-control":"no-store"}});}
 if(identity){
  if(!matchesCwmpIdentity({manufacturer:enrollment.expected_manufacturer,productClass:enrollment.expected_product_class,serialNumber:enrollment.expected_serial_number},identity))return new Response("Router identity does not match this enrollment.",{status:403,headers:{"cache-control":"no-store"}});
  if(enrollment.observed_serial_number&&enrollment.observed_serial_number.toLowerCase()!==identity.serialNumber.toLowerCase())return new Response("A different router identity is already bound to this enrollment.",{status:403,headers:{"cache-control":"no-store"}});
  const now=new Date().toISOString(),rpcId="rg-"+crypto.randomUUID().replace(/-/g,"");
  const pollCooldownCutoff=new Date(Date.parse(now)-60_000).toISOString();
  const result=await env.DB.prepare("WITH poll_due AS (SELECT id,CASE WHEN rpc_state='idle' AND MAX(COALESCE(device_info_updated_at,''),COALESCE(connected_hosts_updated_at,''),COALESCE(traffic_counters_updated_at,''),COALESCE(wifi_metadata_updated_at,''))<=? THEN 1 ELSE 0 END AS due FROM router_cwmp_enrollments WHERE id=?) UPDATE router_cwmp_enrollments SET status='connected',observed_manufacturer=?,observed_oui=?,observed_product_class=?,observed_serial_number=COALESCE(observed_serial_number,?),last_inform_at=?,updated_at=?,inform_count=inform_count+1,rpc_state=CASE WHEN (SELECT due FROM poll_due)=1 THEN 'queued' ELSE rpc_state END,rpc_id=CASE WHEN (SELECT due FROM poll_due)=1 THEN ? ELSE rpc_id END,rpc_namespace=CASE WHEN (SELECT due FROM poll_due)=1 THEN ? ELSE rpc_namespace END,rpc_started_at=CASE WHEN (SELECT due FROM poll_due)=1 THEN ? ELSE rpc_started_at END,rpc_profile=CASE WHEN (SELECT due FROM poll_due)=1 THEN 'igd' ELSE rpc_profile END,rpc_kind=CASE WHEN (SELECT due FROM poll_due)=1 THEN 'device_info' ELSE rpc_kind END,rpc_host_count=CASE WHEN (SELECT due FROM poll_due)=1 THEN 0 ELSE rpc_host_count END,rpc_host_interface_index=CASE WHEN (SELECT due FROM poll_due)=1 THEN 1 ELSE rpc_host_interface_index END,rpc_host_interface_queue=CASE WHEN (SELECT due FROM poll_due)=1 THEN '[]' ELSE rpc_host_interface_queue END WHERE id=? AND status IN ('pending','connected') AND expires_at>? AND (observed_serial_number IS NULL OR lower(observed_serial_number)=lower(?))").bind(pollCooldownCutoff,enrollment.id,identity.manufacturer,identity.oui,identity.productClass,identity.serialNumber,now,now,rpcId,identity.cwmpNamespace,now,enrollment.id,now,identity.serialNumber).run();
  if((result.meta?.changes??0)!==1)return new Response("Router identity changed; re-enrollment is required.",{status:409,headers:{"cache-control":"no-store"}});
  return new Response(buildInformResponse(identity.cwmpId,identity.cwmpNamespace),{status:200,headers:{"content-type":"text/xml; charset=utf-8","cache-control":"no-store"}});
 }
 if(/<(?:[A-Za-z0-9_.-]+:)?Fault(?:\s|>)/i.test(xml)){
  if(enrollment.rpc_state!=="awaiting_response"||!enrollment.rpc_id)return new Response("Unexpected CWMP fault.",{status:409,headers:{"cache-control":"no-store"}});
  try{if(readCwmpHeaderId(xml)!==enrollment.rpc_id)throw new Error("id mismatch");parseCwmpFaultResponse(xml);}catch{return new Response("Mismatched or invalid CWMP fault response.",{status:400,headers:{"cache-control":"no-store"}});}
  if(enrollment.rpc_kind==="traffic")return await finishTrafficInventory("unsupported");
  if(enrollment.rpc_kind==="wifi_metadata")return await finishWifiMetadata("unsupported");
  if(enrollment.rpc_kind==="wifi"&&enrollment.rpc_profile==="device2")return await queueWifiIgdFallback();
  if(enrollment.rpc_kind==="wifi")return await finishWifiInventory("unsupported");
  if(enrollment.rpc_kind==="device_info"&&enrollment.rpc_profile==="igd")return await queueDevice2Fallback();
  if(enrollment.rpc_kind==="device_info")return await queueHostsCount();
  if((enrollment.rpc_kind==="hosts_count"||enrollment.rpc_kind==="hosts")&&enrollment.rpc_profile==="igd")return await queueDevice2HostsFallback();
  return await finishHostInventory("unsupported");
 }
 if(/<(?:[A-Za-z0-9_.-]+:)?GetParameterValuesResponse(?:\s|>)/i.test(xml)){
  if(enrollment.rpc_state!=="awaiting_response"||!enrollment.rpc_id)return new Response("Unexpected CWMP RPC response.",{status:409,headers:{"cache-control":"no-store"}});
  let values:Record<string,string>;
  try{
   if(readCwmpHeaderId(xml)!==enrollment.rpc_id)throw new Error("id mismatch");
   const mode=enrollment.rpc_kind==="traffic"?"traffic":(enrollment.rpc_kind==="wifi"||enrollment.rpc_kind==="wifi_metadata")?"wifi":enrollment.rpc_kind==="hosts"?"hosts":enrollment.rpc_kind==="hosts_count"?"hosts_count":"device_info";
   values=parseCwmpParameterValuesResponse(xml,mode);
  }catch{return new Response("Invalid or mismatched CWMP RPC response.",{status:400,headers:{"cache-control":"no-store"}});}
  if(enrollment.rpc_kind==="traffic"){
   try{
    const inventory=normalizeTr181TrafficCounters(values,16);
    const status=inventory.reportedCount===0?"empty":inventory.returnedCount>0?"available":"unsupported";
    return await finishTrafficInventory(status,status==="available"||status==="empty"?JSON.stringify(inventory):null);
   }catch{return await finishTrafficInventory("unsupported");}
  }
  if(enrollment.rpc_kind==="wifi"){
   try{
    const inventory=enrollment.rpc_profile==="igd"?normalizeTr098WifiInventoryCounts(values):normalizeTr181WifiInventoryCounts(values);
    return await finishWifiInventory("available",JSON.stringify(inventory));
   }catch{return enrollment.rpc_profile==="device2"?await queueWifiIgdFallback():await finishWifiInventory("unsupported");}
  }
  if(enrollment.rpc_kind==="wifi_metadata"){
   try{return await finishWifiMetadata("available",JSON.stringify(normalizeWifiMetadata(values,enrollment.rpc_profile)));}
   catch{return await finishWifiMetadata("unsupported");}
  }

  if(enrollment.rpc_kind==="hosts_count"){
   if(enrollment.rpc_profile==="igd"){
    const interfaces=Array.from({length:4},(_,index)=>({index:index+1,value:values["InternetGatewayDevice.LANDevice."+(index+1)+".Hosts.HostNumberOfEntries"]}))
     .filter(item=>typeof item.value==="string"&&/^\d{1,5}$/.test(item.value)&&Number(item.value)>0&&Number(item.value)<=65535)
     .map(item=>({index:item.index,count:Number(item.value)}));
    if(!interfaces.length)return await queueDevice2HostsFallback();
    const reportedCount=interfaces.reduce((total,item)=>total+item.count,0);
    const aggregate={reportedCount,returnedCount:0,truncated:reportedCount>64,hosts:[],interfaceIndex:interfaces[0].index,interfaceIndexes:[interfaces[0].index]};
    const first=interfaces[0];
    return await queueHosts(Math.min(first.count,64),first.index,interfaces.slice(1),JSON.stringify(aggregate));
   }
   const rawCount=values["Device.Hosts.HostNumberOfEntries"];
   if(typeof rawCount!=="string"||!/^\d{1,5}$/.test(rawCount)||Number(rawCount)>65535)return await finishHostInventory("unsupported");
   const count=Number(rawCount);
   if(count===0)return await finishHostInventory("empty",JSON.stringify({reportedCount:0,returnedCount:0,truncated:false,hosts:[]}));
   return await queueHosts(count,1,[],null);
  }
  if(enrollment.rpc_kind==="hosts"){
   try{
    const inventory=normalizeTr181HostInventory(values,Math.max(1,Math.min(64,enrollment.rpc_host_count||64)),enrollment.rpc_profile,enrollment.rpc_host_interface_index||1);
    if(enrollment.rpc_profile==="igd"){
     let aggregate:{reportedCount:number;returnedCount:number;truncated:boolean;hosts:Array<{macAddress:string;ipAddress:string;hostName:string;active:boolean|null;interfaceType:string}>;interfaceIndex:number;interfaceIndexes:number[]};
     try{
      const parsed=JSON.parse(enrollment.connected_hosts_json||"null");
      if(!parsed||!Array.isArray(parsed.hosts)||!Array.isArray(parsed.interfaceIndexes))throw new Error("missing aggregate");
      aggregate=parsed;
     }catch{
      aggregate={reportedCount:inventory.reportedCount,returnedCount:0,truncated:inventory.truncated,hosts:[],interfaceIndex:enrollment.rpc_host_interface_index||1,interfaceIndexes:[enrollment.rpc_host_interface_index||1]};
     }
     const seen=new Set(aggregate.hosts.map(host=>host.macAddress));
     for(const host of inventory.hosts){
      if(aggregate.hosts.length>=64)break;
      if(!seen.has(host.macAddress)){seen.add(host.macAddress);aggregate.hosts.push(host);}
     }
     aggregate.returnedCount=aggregate.hosts.length;
     aggregate.truncated=aggregate.truncated||inventory.truncated||aggregate.returnedCount<aggregate.reportedCount;
     let remaining:Array<{index:number;count:number}>=[];
     try{
      const parsed=JSON.parse(enrollment.rpc_host_interface_queue||"[]");
      if(Array.isArray(parsed))remaining=parsed.filter((item:any)=>item&&Number.isInteger(item.index)&&item.index>=1&&item.index<=4&&Number.isInteger(item.count)&&item.count>0&&item.count<=65535);
     }catch{}
     const next=remaining[0];
     if(next&&aggregate.hosts.length<64){
      aggregate.interfaceIndexes.push(next.index);
      return await queueHosts(Math.min(next.count,64-aggregate.hosts.length),next.index,remaining.slice(1),JSON.stringify(aggregate));
     }
     if(aggregate.returnedCount===0)return await queueDevice2HostsFallback();
     return await finishHostInventory("available",JSON.stringify(aggregate));
    }
    if(inventory.returnedCount===0)return await finishHostInventory("unsupported");
    return await finishHostInventory("available",JSON.stringify(inventory));
   }catch{return enrollment.rpc_profile==="igd"?await queueDevice2HostsFallback():await finishHostInventory("unsupported");}
  }
  const requiredIdentityFields=["manufacturer","model","hardwareVersion","softwareVersion"];
  const completeIdentity=requiredIdentityFields.every(field=>typeof values[field]==="string"&&values[field].trim().length>0);
  if(!completeIdentity&&enrollment.rpc_profile==="igd")return await queueDevice2Fallback();
  const completedAt=new Date().toISOString();
  const nextId="rg-"+crypto.randomUUID().replace(/-/g,"");
  const completed=await env.DB.prepare("UPDATE router_cwmp_enrollments SET device_info_json=?,device_info_updated_at=?,rpc_state='queued',rpc_id=?,rpc_started_at=?,rpc_profile=?,rpc_kind='hosts_count',rpc_host_count=0,connected_hosts_status='pending',updated_at=? WHERE id=? AND rpc_state='awaiting_response' AND rpc_id=? AND rpc_kind='device_info' AND status IN ('pending','connected') AND expires_at>?").bind(JSON.stringify(values),completedAt,nextId,completedAt,enrollment.rpc_profile,completedAt,enrollment.id,enrollment.rpc_id,completedAt).run();
  if((completed.meta?.changes??0)!==1)return new Response("CWMP response is no longer active.",{status:409,headers:{"cache-control":"no-store"}});
  return new Response(null,{status:204,headers:{"cache-control":"no-store"}});
 }
 return new Response("Unsupported CWMP RPC message.",{status:400,headers:{"cache-control":"no-store"}});
}

    const auth = createAuth(env, ctx);

    if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "GET") {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session?.user || !session.user.emailVerified) return json({ error: "Verified account session required." }, 401, origin ?? undefined);
      if (session.user.twoFactorEnabled !== true) return json({ error: "Enable authenticator-based two-factor authentication to view remote router-management details." }, 403, origin ?? undefined);
      const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1").bind(session.user.id).first<{ status: string }>();
      if (access?.status === "disabled") return json({ error: "This account is currently disabled." }, 403, origin ?? undefined);
      try {
        const snapshotNow = new Date().toISOString();
        const snapshotCutoff = new Date(Date.parse(snapshotNow) - 10 * 60 * 1000).toISOString();
        const deviceInfoCutoff = new Date(Date.parse(snapshotNow) - 5 * 60 * 1000).toISOString();
        const rows = await env.DB.prepare(
          "SELECT id,router_profile_id AS routerProfileId,expected_manufacturer AS manufacturer,expected_product_class AS productClass,expected_serial_number AS expectedSerialNumber,observed_manufacturer AS observedManufacturer,observed_product_class AS observedProductClass,observed_serial_number AS serialNumber,status,created_at AS createdAt,last_inform_at AS lastInformAt,inform_count AS informCount,expires_at AS expiresAt,CASE WHEN status IN ('pending','connected') AND expires_at>? AND device_info_updated_at>=? AND device_info_updated_at<=? THEN device_info_json ELSE NULL END AS deviceInfoJson,CASE WHEN status IN ('pending','connected') AND expires_at>? AND device_info_updated_at>=? AND device_info_updated_at<=? THEN device_info_updated_at ELSE NULL END AS deviceInfoUpdatedAt,CASE WHEN status IN ('pending','connected') AND connected_hosts_status IN ('available','empty') AND expires_at>? AND connected_hosts_updated_at>=? AND connected_hosts_updated_at<=? THEN connected_hosts_json ELSE NULL END AS connectedHostsJson,CASE WHEN status IN ('pending','connected') AND expires_at>? AND connected_hosts_updated_at>=? AND connected_hosts_updated_at<=? THEN connected_hosts_updated_at ELSE NULL END AS connectedHostsUpdatedAt,connected_hosts_status AS connectedHostsStatus,CASE WHEN status IN ('pending','connected') AND traffic_counters_status IN ('available','empty') AND expires_at>? AND traffic_counters_updated_at>=? AND traffic_counters_updated_at<=? THEN traffic_counters_json ELSE NULL END AS trafficCountersJson,CASE WHEN status IN ('pending','connected') AND expires_at>? AND traffic_counters_updated_at>=? AND traffic_counters_updated_at<=? THEN traffic_counters_updated_at ELSE NULL END AS trafficCountersUpdatedAt,traffic_counters_status AS trafficCountersStatus,CASE WHEN status IN ('pending','connected') AND wifi_inventory_status='available' AND expires_at>? AND wifi_inventory_updated_at>=? AND wifi_inventory_updated_at<=? THEN wifi_inventory_json ELSE NULL END AS wifiInventoryJson,CASE WHEN status IN ('pending','connected') AND expires_at>? AND wifi_inventory_updated_at>=? AND wifi_inventory_updated_at<=? THEN wifi_inventory_updated_at ELSE NULL END AS wifiInventoryUpdatedAt,wifi_inventory_status AS wifiInventoryStatus,CASE WHEN status IN ('pending','connected') AND wifi_metadata_status='available' AND expires_at>? AND wifi_metadata_updated_at>=? AND wifi_metadata_updated_at<=? THEN wifi_metadata_json ELSE NULL END AS wifiMetadataJson,CASE WHEN status IN ('pending','connected') AND expires_at>? AND wifi_metadata_updated_at>=? AND wifi_metadata_updated_at<=? THEN wifi_metadata_updated_at ELSE NULL END AS wifiMetadataUpdatedAt,wifi_metadata_status AS wifiMetadataStatus,rpc_state AS rpcState,rpc_profile AS rpcProfile,rpc_kind AS rpcKind,rpc_started_at AS rpcStartedAt FROM router_cwmp_enrollments WHERE account_id=? ORDER BY created_at DESC LIMIT 20"
        ).bind(
          snapshotNow, deviceInfoCutoff, snapshotNow, snapshotNow, deviceInfoCutoff, snapshotNow,
          snapshotNow, snapshotCutoff, snapshotNow, new Date().toISOString(), snapshotCutoff, snapshotNow,
          new Date().toISOString(), snapshotCutoff, snapshotNow, new Date().toISOString(), snapshotCutoff, snapshotNow,
          new Date().toISOString(), snapshotCutoff, snapshotNow, new Date().toISOString(), snapshotCutoff, snapshotNow,
          snapshotNow, snapshotCutoff, snapshotNow, snapshotNow, snapshotCutoff, snapshotNow,
          session.user.id
        ).all();
        return json({ enrollments: (rows.results ?? []).map((row) => ({ ...row, evidence: assessCwmpEnrollmentEvidence(row) })) }, 200, origin ?? undefined);
      } catch {
        return json({ error: "CWMP enrollment is not enabled until the reviewed database migration is applied." }, 503, origin ?? undefined);
      }
    }

    if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST") {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session?.user || !session.user.emailVerified) return json({ error: "Verified account session required." }, 401, origin ?? undefined);
      if (session.user.twoFactorEnabled !== true) return json({ error: "Enable authenticator-based two-factor authentication before creating a remote router-management credential." }, 403, origin ?? undefined);
      const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1").bind(session.user.id).first<{ status: string }>();
      if (access?.status === "disabled") return json({ error: "This account is currently disabled." }, 403, origin ?? undefined);
      let body: { routerProfileId?: unknown; integrationId?: unknown; manufacturer?: unknown; model?: unknown; serialNumber?: unknown; ownerConfirmed?: unknown; acsEditableConfirmed?: unknown };
      try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body." }, 400, origin ?? undefined); }
      if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "A JSON object is required." }, 400, origin ?? undefined);
      const routerProfileId = typeof body.routerProfileId === "string" ? body.routerProfileId : "";
      const integrationId = typeof body.integrationId === "string" ? body.integrationId : "";
      const manufacturer = typeof body.manufacturer === "string" ? body.manufacturer.trim() : "";
      const model = typeof body.model === "string" ? body.model.trim() : "";
      const serialNumber = typeof body.serialNumber === "string" ? body.serialNumber.trim() : "";
      if (body.ownerConfirmed !== true) return json({ error: "Explicit router-administrator authorization is required." }, 403, origin ?? undefined);
      if (body.acsEditableConfirmed !== true) return json({ error: "Confirm that the ACS URL field is editable and owner-controlled before creating credentials." }, 403, origin ?? undefined);
      if (!/^[a-zA-Z0-9_-]{8,100}$/.test(routerProfileId) || manufacturer.length < 2 || manufacturer.length > 120 || model.length < 2 || model.length > 120 || serialNumber.length < 1 || serialNumber.length > 160) {
        return json({ error: "Valid router profile, manufacturer, model and exact router serial number are required." }, 400, origin ?? undefined);
      }
      const integration = ROUTER_INTEGRATIONS.find((item) => item.id === integrationId);
      const channel = integration?.managementChannels?.find((item) => item.protocol === "cwmp_tr069" && item.mode === "device_initiated" && item.state !== "unsupported");
      if (!integration || !channel || integration.manufacturer.toLowerCase() !== manufacturer.toLowerCase() ||
          !integration.models.some((value) => value === "*" || value.toLowerCase() === model.toLowerCase())) {
        return json({ error: "This exact router model does not have a registered TR-069 onboarding candidate. No credentials were created." }, 409, origin ?? undefined);
      }
      if (integration.requiresConnectionRequestCallback === true) {
        return json({ error: "This router's observed firmware requires ACS-to-CPE Connection Request credentials, which RouterGuard does not support yet. Enrollment is paused; no credentials were created." }, 409, origin ?? undefined);
      }
      let maxRouters = 1;
      const entitlement = await env.DB.prepare(
        "SELECT k.max_routers AS maxRouters FROM activation_key_activations a JOIN activation_keys k ON k.id=a.key_id WHERE a.account_id=? AND a.deactivated_at IS NULL AND k.status='active' AND k.expires_at>? ORDER BY CASE k.plan WHEN 'pro' THEN 2 WHEN 'advanced' THEN 1 ELSE 0 END DESC, k.expires_at DESC LIMIT 1"
      ).bind(session.user.id, new Date().toISOString()).first<{ maxRouters: number }>();
      if (entitlement?.maxRouters) maxRouters = Math.max(1, Math.min(100, entitlement.maxRouters));
      try {
        // Expired rows still match the partial unique index while their status remains pending/connected.
        // Retire this account's expired rows before checking profile uniqueness or inserting a replacement.
        const cleanupAt = new Date().toISOString();
        await env.DB.prepare(
          "UPDATE router_cwmp_enrollments SET status='revoked',revoked_at=COALESCE(revoked_at,?),rpc_state='idle',rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL,rpc_profile='igd',rpc_kind='device_info',rpc_host_count=0,device_info_json=NULL,device_info_updated_at=NULL,connected_hosts_json=NULL,connected_hosts_updated_at=NULL,connected_hosts_status='not_requested',traffic_counters_json=NULL,traffic_counters_updated_at=NULL,traffic_counters_status='not_requested',wifi_inventory_json=NULL,wifi_inventory_updated_at=NULL,wifi_inventory_status='not_requested',wifi_metadata_json=NULL,wifi_metadata_updated_at=NULL,wifi_metadata_status='not_requested',updated_at=? WHERE account_id=? AND status IN ('pending','connected') AND expires_at<=?"
        ).bind(cleanupAt, cleanupAt, session.user.id, cleanupAt).run();
        const existing = await env.DB.prepare(
          "SELECT id FROM router_cwmp_enrollments WHERE account_id=? AND router_profile_id=? AND status IN ('pending','connected') AND expires_at>? LIMIT 1"
        ).bind(session.user.id, routerProfileId, new Date().toISOString()).first<{ id: string }>();
        if (existing) return json({ error: "This router profile already has a pending or active CWMP enrollment. Check its status or revoke it before creating another." }, 409, origin ?? undefined);
        const enrollmentNow = new Date().toISOString();
        const duplicateSerial = await env.DB.prepare(
          "SELECT id FROM router_cwmp_enrollments WHERE account_id=? AND lower(expected_manufacturer)=lower(?) AND lower(expected_product_class)=lower(?) AND lower(expected_serial_number)=lower(?) AND status IN ('pending','connected') AND expires_at>? LIMIT 1"
        ).bind(session.user.id, manufacturer, model, serialNumber, enrollmentNow).first<{ id: string }>();
        if (duplicateSerial) return json({ error: "This router serial number already has an active or pending CWMP enrollment on this account.", code: "router_already_enrolled" }, 409, origin ?? undefined);
        const count = await env.DB.prepare(
          "SELECT COUNT(*) AS total FROM router_cwmp_enrollments WHERE account_id=? AND status IN ('pending','connected') AND expires_at>?"
        ).bind(session.user.id, enrollmentNow).first<{ total: number }>();
        if ((count?.total ?? 0) >= maxRouters) return json({ error: "The account has reached its active router limit.", code: "router_limit_reached", maxRouters }, 403, origin ?? undefined);
        const id = crypto.randomUUID();
        const username = "rgcwmp_" + crypto.randomUUID().replace(/-/g, "");
        const password = generateCwmpSecret();
        const secretHash = await hashCwmpSecret(password);
        const now = new Date().toISOString();
        const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
        // Re-check the active-router quota and profile uniqueness in the INSERT
        // itself. The earlier reads provide friendly errors, but are not safe
        // against two simultaneous enrollment requests racing each other.
        const inserted = await env.DB.prepare(
          "INSERT INTO router_cwmp_enrollments (id,account_id,router_profile_id,username,secret_hash,expected_manufacturer,expected_product_class,expected_serial_number,status,created_at,updated_at,expires_at) " +
          "SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE " +
          "(SELECT COUNT(*) FROM router_cwmp_enrollments WHERE account_id=? AND status IN ('pending','connected') AND expires_at>?) < ? " +
          "AND NOT EXISTS (SELECT 1 FROM router_cwmp_enrollments WHERE account_id=? AND router_profile_id=? AND status IN ('pending','connected') AND expires_at>?) " +
          "AND NOT EXISTS (SELECT 1 FROM router_cwmp_enrollments WHERE account_id=? AND lower(expected_manufacturer)=lower(?) AND lower(expected_product_class)=lower(?) AND lower(expected_serial_number)=lower(?) AND status IN ('pending','connected') AND expires_at>?)"
        ).bind(
          id, session.user.id, routerProfileId, username, secretHash, manufacturer, model, serialNumber || null,
          "pending", now, now, expiresAt,
          session.user.id, now, maxRouters,
          session.user.id, routerProfileId, now,
          session.user.id, manufacturer, model, serialNumber, now
        ).run();
        if ((inserted.meta?.changes ?? 0) !== 1) {
          const duplicate = await env.DB.prepare(
            "SELECT id FROM router_cwmp_enrollments WHERE account_id=? AND router_profile_id=? AND status IN ('pending','connected') AND expires_at>? LIMIT 1"
          ).bind(session.user.id, routerProfileId, now).first<{ id: string }>();
          if (duplicate) return json({ error: "This router profile already has a pending or active CWMP enrollment. Check its status or revoke it before creating another." }, 409, origin ?? undefined);
          const duplicateSerialRace = await env.DB.prepare(
            "SELECT id FROM router_cwmp_enrollments WHERE account_id=? AND lower(expected_manufacturer)=lower(?) AND lower(expected_product_class)=lower(?) AND lower(expected_serial_number)=lower(?) AND status IN ('pending','connected') AND expires_at>? LIMIT 1"
          ).bind(session.user.id, manufacturer, model, serialNumber, now).first<{ id: string }>();
          if (duplicateSerialRace) return json({ error: "This router serial number already has an active or pending CWMP enrollment on this account.", code: "router_already_enrolled" }, 409, origin ?? undefined);
          return json({ error: "The account has reached its active router limit. Another enrollment may have been created at the same time.", code: "router_limit_reached", maxRouters }, 403, origin ?? undefined);
        }
        const acsUrl = new URL("/api/router/cwmp/acs", env.BETTER_AUTH_URL).toString();
        return json({
          enrollment: { id, routerProfileId, status: "pending", manufacturer, productClass: model, expectedSerialNumber: serialNumber || null, expiresAt },
          connection: { acsUrl, username, password, authentication: "HTTP Basic over HTTPS", expiresAt },
          secretDisplay: "one_time_only",
          routerLimit: maxRouters,
          warning: "Only configure this ACS endpoint if you administer this router and its TR-069 settings are available to you. Do not overwrite an existing provider-managed ACS unless you are authorized and understand the service impact."
        }, 201, origin ?? undefined);
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message.includes("no such table")) return json({ error: "CWMP enrollment is not enabled until the reviewed database migration is applied." }, 503, origin ?? undefined);
        return json({ error: "Could not create a CWMP enrollment. No router credentials were stored." }, 500, origin ?? undefined);
      }
    }

    if (url.pathname === "/api/router/cwmp/enrollments/revoke" && request.method === "POST") {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session?.user || !session.user.emailVerified) return json({ error: "Verified account session required." }, 401, origin ?? undefined);
      if (session.user.twoFactorEnabled !== true) return json({ error: "Enable authenticator-based two-factor authentication to revoke remote router-management credentials." }, 403, origin ?? undefined);
      const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1").bind(session.user.id).first<{ status: string }>();
      if (access?.status === "disabled") return json({ error: "This account is currently disabled." }, 403, origin ?? undefined);
      let body: { enrollmentId?: unknown };
      try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body." }, 400, origin ?? undefined); }
      const enrollmentId = typeof body.enrollmentId === "string" ? body.enrollmentId : "";
      if (!/^[0-9a-f-]{36}$/i.test(enrollmentId)) return json({ error: "A valid enrollment ID is required." }, 400, origin ?? undefined);
      try {
        const result = await env.DB.prepare(
          "UPDATE router_cwmp_enrollments SET status='revoked',revoked_at=?,rpc_state='idle',rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL,rpc_profile='igd',rpc_kind='device_info',rpc_host_count=0,device_info_json=NULL,device_info_updated_at=NULL,connected_hosts_json=NULL,connected_hosts_updated_at=NULL,connected_hosts_status='not_requested',traffic_counters_json=NULL,traffic_counters_updated_at=NULL,traffic_counters_status='not_requested',wifi_inventory_json=NULL,wifi_inventory_updated_at=NULL,wifi_inventory_status='not_requested',wifi_metadata_json=NULL,wifi_metadata_updated_at=NULL,wifi_metadata_status='not_requested',updated_at=? WHERE id=? AND account_id=? AND status IN ('pending','connected') AND expires_at>?"
        ).bind(new Date().toISOString(), new Date().toISOString(), enrollmentId, session.user.id, new Date().toISOString()).run();
        if ((result.meta?.changes ?? 0) !== 1) return json({ error: "Active enrollment not found." }, 404, origin ?? undefined);
        return json({ revoked: true, enrollmentId }, 200, origin ?? undefined);
      } catch {
        return json({ error: "CWMP enrollment is not enabled until the reviewed database migration is applied." }, 503, origin ?? undefined);
      }
    }

    if (url.pathname === "/api/router/profiles/attest" && request.method === "POST") {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session?.user || !session.user.emailVerified) {
        return json({ error: "Verified account session required." }, 401, origin ?? undefined);
      }
      const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1")
        .bind(session.user.id).first<{ status: string }>();
      if (access?.status === "disabled") return json({ error: "This account is currently disabled." }, 403, origin ?? undefined);
      let body: { routerProfileId?: unknown; gateway?: unknown; integrationId?: unknown; manufacturer?: unknown; model?: unknown };
      try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body." }, 400, origin ?? undefined); }      if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "A JSON object is required." }, 400, origin ?? undefined);
      const allowedProfileFields = ["routerProfileId", "gateway", "integrationId", "manufacturer", "model"];
      const suppliedProfileFields = Object.keys(body).sort();
      if (suppliedProfileFields.length !== allowedProfileFields.length || suppliedProfileFields.some((field, index) => field !== [...allowedProfileFields].sort()[index])) {
        return json({ error: "Only routerProfileId, gateway, integrationId, manufacturer and model are accepted." }, 400, origin ?? undefined);
      }
      const profileId = typeof body.routerProfileId === "string" ? body.routerProfileId : "";
      const gateway = typeof body.gateway === "string" ? body.gateway.trim() : "";
      const integrationId = typeof body.integrationId === "string" ? body.integrationId : "";
      const manufacturer = typeof body.manufacturer === "string" ? body.manufacturer.trim() : "";
      const model = typeof body.model === "string" ? body.model.trim() : "";
      const validPrivateGateway = isPrivateRouterGateway(gateway);
      if (!/^[a-zA-Z0-9_-]{8,100}$/.test(profileId) || !validPrivateGateway || manufacturer.length < 2 || manufacturer.length > 80 || model.length < 2 || model.length > 100) {
        return json({ error: "A valid local profile ID, RFC1918 IPv4 or ULA IPv6 gateway, manufacturer and model are required." }, 400, origin ?? undefined);
      }
      const integration = ROUTER_INTEGRATIONS.find((item) => item.id === integrationId);
      if (!integration || integration.manufacturer.toLowerCase() !== manufacturer.toLowerCase() || !integration.models.some((value) => value === "*" || value.toLowerCase() === model.toLowerCase())) {
        return json({ error: "The declared router identity does not match a registered integration. No router request was made." }, 409, origin ?? undefined);
      }
      let profileAttestation: string;
      try {
        profileAttestation = await issueRouterProfileAttestation({
          uid: session.user.id, pid: profileId, gateway, integrationId
        }, env.BETTER_AUTH_SECRET);
      } catch {
        return json({ error: "The router profile details could not be safely attested. Check the private gateway and profile fields, then retry." }, 400, origin ?? undefined);
      }
      return json({ profileAttestation, expiresIn: 900, storage: "browser_local_signed_attestation", attestationScope: "account_profile_binding", routerIdentity: "not_verified", routerOwnership: "not_verified", routerControl: "not_authorized" }, 200, origin ?? undefined);
    }

    if (url.pathname === "/api/router/commands/authorize" && request.method === "POST") {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session?.user || !session.user.emailVerified) {
        return json({ error: "Verified account session required." }, 401, origin ?? undefined);
      }
      const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1")
        .bind(session.user.id).first<{ status: string }>();
      if (access?.status === "disabled") {
        return json({ error: "This account is currently disabled. Contact support." }, 403, origin ?? undefined);
      }

      let body: {
        routerProfileId?: unknown;
        gateway?: unknown;
        integrationId?: unknown;
        action?: unknown;
        ownerConfirmed?: unknown;
        profileAttestation?: unknown;
      };
      try {
        body = await request.json() as typeof body;
      } catch {
        return json({ error: "Invalid JSON body." }, 400, origin ?? undefined);
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "A JSON object is required." }, 400, origin ?? undefined);

      const attestation = await verifyRouterProfileAttestation(
        typeof body.profileAttestation === "string" ? body.profileAttestation : "",
        env.BETTER_AUTH_SECRET,
        {
          uid: session.user.id,
          pid: typeof body.routerProfileId === "string" ? body.routerProfileId : "",
          gateway: typeof body.gateway === "string" ? body.gateway.trim() : "",
          integrationId: typeof body.integrationId === "string" ? body.integrationId : ""
        }
      );
      if (!attestation.valid) {
        return json({ allowed: false, code: "profile_attestation_required", reason: "A current signed router profile attestation belonging to this signed-in account is required. Refresh the profile authorization first; no router request was made." }, 403, origin ?? undefined);
      }

      const now = new Date().toISOString();
      const entitlement = await env.DB.prepare(
        "SELECT k.plan FROM activation_key_activations a JOIN activation_keys k ON k.id=a.key_id WHERE a.account_id=? AND a.deactivated_at IS NULL AND k.status='active' AND k.expires_at>? ORDER BY CASE k.plan WHEN 'pro' THEN 2 WHEN 'advanced' THEN 1 ELSE 0 END DESC, k.expires_at DESC LIMIT 1"
      ).bind(session.user.id, now).first<{ plan: string }>();
      const integration = ROUTER_INTEGRATIONS.find((item) => item.id === body.integrationId);
      if (!integration) {
        return json({ allowed: false, code: "unknown_integration", reason: "This router integration is not registered. No router request was made." }, 404, origin ?? undefined);
      }

      const featureByAction: Record<string, string> = {
        read_status: "router_status",
        read_clients: "connected_devices",
        read_counters: "traffic_counters",
        read_dns: "dns_insights",
        block_device: "device_restrictions",
        unblock_device: "device_restrictions",
        set_dns: "dns_insights",
        set_qos: "qos",
        reboot: "router_reboot",
        restore_config: "config_restore"
      };
      const featureId = typeof body.action === "string" ? featureByAction[body.action] : undefined;
      const feature = featureId ? integration.features.find((item) => item.id === featureId) : undefined;
      const routerEvidence = await env.DB.prepare(
        "SELECT expected_serial_number AS expectedSerialNumber,observed_manufacturer AS observedManufacturer,observed_product_class AS observedProductClass,observed_serial_number AS observedSerialNumber,last_inform_at AS lastInformAt,device_info_json AS deviceInfoJson,device_info_updated_at AS deviceInfoUpdatedAt FROM router_cwmp_enrollments WHERE account_id=? AND router_profile_id=? AND status='connected' AND expires_at>? ORDER BY last_inform_at DESC LIMIT 1"
      ).bind(session.user.id, body.routerProfileId, now).first<{
        observedManufacturer: string | null;
        observedProductClass: string | null;
        expectedSerialNumber: string | null;
        observedSerialNumber: string | null;
        lastInformAt: string | null;
        deviceInfoJson: string | null;
        deviceInfoUpdatedAt: string | null;
      }>();
      let deviceInfo: Record<string, unknown> | null = null;
      try {
        const parsed = routerEvidence?.deviceInfoJson ? JSON.parse(routerEvidence.deviceInfoJson) : null;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) deviceInfo = parsed as Record<string, unknown>;
      } catch { deviceInfo = null; }
      const informTime = Date.parse(routerEvidence?.lastInformAt ?? "");
      const deviceInfoTime = Date.parse(routerEvidence?.deviceInfoUpdatedAt ?? "");
      const freshAuthenticatedInform = Number.isFinite(informTime) && informTime <= Date.now() && Date.now() - informTime <= 5 * 60 * 1000;
      const freshDeviceInfo = Number.isFinite(deviceInfoTime) && deviceInfoTime <= Date.now() && Date.now() - deviceInfoTime <= 5 * 60 * 1000;
      const reportedModel = routerEvidence?.observedProductClass ?? null;
      const reportedFirmware = typeof deviceInfo?.softwareVersion === "string" ? deviceInfo.softwareVersion : null;
      const reportedHardwareRevision = typeof deviceInfo?.hardwareVersion === "string" ? deviceInfo.hardwareVersion : null;
      const exactSerialIdentity = Boolean(routerEvidence?.expectedSerialNumber && routerEvidence?.observedSerialNumber && routerEvidence.expectedSerialNumber.trim().toLowerCase() === routerEvidence.observedSerialNumber.trim().toLowerCase());
      const deviceInfoMatchesInformManufacturer = deviceInfoManufacturerMatches(routerEvidence?.observedManufacturer, deviceInfo?.manufacturer);
      const exactModelIdentity = Boolean(
        routerManufacturerMatches(integration.manufacturer, routerEvidence?.observedManufacturer) &&
        reportedModel && integration.models.some((model) => model !== "*" && model.toLowerCase() === reportedModel.toLowerCase()) &&
        exactSerialIdentity && deviceInfoMatchesInformManufacturer
      );
      const routerIdentityVerified = Boolean(exactModelIdentity && freshAuthenticatedInform && freshDeviceInfo);
      const capabilityAssessment = assessRouterCapability(integration, reportedModel, featureId, reportedFirmware, reportedHardwareRevision);
      if (!exactSerialIdentity) capabilityAssessment.reasons.unshift("The authenticated router serial must exactly match the serial enrolled for this account profile.");
      if (!deviceInfoMatchesInformManufacturer) capabilityAssessment.reasons.unshift("Read-only DeviceInfo manufacturer must match the authenticated Inform manufacturer.");
      if (!routerIdentityVerified) capabilityAssessment.reasons.unshift("A fresh authenticated CWMP Inform and DeviceInfo snapshot for this exact account profile is required.");
      const adapterVerified = capabilityAssessment.adapterVerified && integration.firmware.status === "verified";
      const capabilityVerified = routerIdentityVerified && capabilityAssessment.capabilityVerified;
      const decision = authorizeRouterCommand({
        routerProfileId: body.routerProfileId,
        gateway: body.gateway,
        integrationId: body.integrationId,
        action: body.action,
        ownerConfirmed: body.ownerConfirmed
      }, {
        plan: entitlement?.plan === "advanced" || entitlement?.plan === "pro" ? entitlement.plan : "basic",
        integrationId: integration.id,
        adapterVerified,
        capabilityVerified,
        routerIdentityVerified,
        routerSideAuthorizationVerified: false,
        recoveryPrepared: false
      });

      if (!decision.allowed) {
        return json({
          ...decision,
          integration: integration.id,
          adapterStatus: integration.verificationStatus,
          firmwareStatus: integration.firmware.status,
          featureStatus: feature?.state ?? "unknown",
          capabilityAssessment,
          nextStep: "Complete exact-model and firmware adapter verification before RouterGuard can authorize a browser-side router operation. No router request was made."
        }, decision.code === "plan_required" ? 403 : 409, origin ?? undefined);
      }

      return json({
        ...decision,
        execution: "browser_only",
        nextStep: "Backend policy passed. The portal must still request router-side authorization and execute the local request directly in the user's browser."
      }, 200, origin ?? undefined);
    }

    if (url.pathname === "/api/security/events") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, origin ?? undefined);
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session?.user || !session.user.emailVerified) return json({ error: "Verified account session required" }, 401, origin ?? undefined);
      const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1").bind(session.user.id).first<{status:string}>();
      if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403, origin ?? undefined);
      const requestedLimit = Number(url.searchParams.get("limit") || "50");
      const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(100, Math.floor(requestedLimit))) : 50;
      const rows = await env.DB.prepare(
        "SELECT id,event_type AS eventType,severity,title,detail,created_at AS createdAt FROM account_security_events WHERE account_id=? ORDER BY created_at DESC,id DESC LIMIT ?"
      ).bind(session.user.id, limit).all<{id:string;eventType:string;severity:string;title:string;detail:string;createdAt:string}>();
      return json({ events: rows.results ?? [], count: rows.results?.length ?? 0 }, 200, origin ?? undefined);
    }
    if (url.pathname === "/api/account/set-password" && request.method === "POST") {
      try {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session || !session.user.emailVerified) return json({ error: "Verified account session required" }, 401, origin ?? undefined);
        let body: { newPassword?: unknown };
        try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
        const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1").bind(session.user.id).first<{status:string}>();
        if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403, origin ?? undefined);
        const credential = await env.DB.prepare("SELECT id FROM account WHERE userId=? AND providerId='credential' LIMIT 1").bind(session.user.id).first<{id:string}>();
        if (credential) return json({ error: "A password already exists for this account. Use the change-password option instead." }, 409, origin ?? undefined);
        const password = typeof body.newPassword === "string" ? body.newPassword : "";
        if (password.length < 12 || password.length > 128 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) return json({ error: "Password must be 12–128 characters and include uppercase, lowercase, a number, and a special character." }, 400, origin ?? undefined);
        await auth.api.setPassword({ body: { newPassword: password }, headers: request.headers });
        try {
          const cf = (request as Request & { cf?: { city?: string; region?: string; country?: string } }).cf;
          const location = [cf?.city, cf?.region, cf?.country].filter(Boolean).join(", ") || request.headers.get("cf-ipcountry") || "Approximate location unavailable";
          // Do not include raw client IPs in security emails or persisted event details.
          await notifySecurity(env, [session.user.email, ...adminSecurityRecipients(env)], "RouterGuard password created", "Account password created", "A first sign-in password was created for RouterGuard account " + session.user.email + ". Approximate location: " + location + ". Device/browser: " + (request.headers.get("user-agent") || "Unavailable") + ". Time: " + new Date().toISOString() + ". Location may be inaccurate.");
        } catch (error) {
          console.error("Initial password notification delivery failed.", error instanceof Error ? error.message : "unknown error");
        }
        return json({ status: "password-set" }, 200, origin ?? undefined);
      } catch (error) {
        console.error("Initial password setup failed.", error instanceof Error ? error.message : "unknown error");
        return json({ error: "Password setup could not be completed. Please retry. If the problem continues, sign in again and contact support." }, 500, origin ?? undefined);
      }
    }

    if (url.pathname.startsWith("/api/auth/")) {
      // RouterGuard registration is OTP-first. Do not expose Better Auth's
      // direct email/password signup endpoint, even when public signup is enabled:
      // that route bypasses the public OTP-first account creation experience.
      if (request.method === "POST" && url.pathname === "/api/auth/sign-up/email") {
        return json({ error: "Password-based registration is unavailable. Create your account with the email verification code." }, 403, origin ?? undefined);
      }
      // Keep OTP account creation closed until the owner explicitly disables
      // registration through the deployment setting.
      const signupPaths = new Set([
        "/api/auth/sign-up/email",
        "/api/auth/email-otp/send-verification-otp",
        // OTP verification can create and sign in a new account after a code
        // was issued. Keep this completion route closed when public signup is off.
        "/api/auth/sign-in/email-otp"
      ]);
      if (request.method === "POST" && signupPaths.has(url.pathname) && env.ALLOW_PUBLIC_SIGNUP !== "true") {
        return json({ error: "New account registration is temporarily unavailable." }, 403, origin ?? undefined);
      }
      // The email-OTP endpoint is used only to finish a new public signup.
      // Existing accounts must use password sign-in (and their MFA challenge,
      // when enabled); otherwise this endpoint would silently become a
      // passwordless login path for every non-MFA account.
      if (request.method === "POST" &&
          (url.pathname === "/api/auth/email-otp/send-verification-otp" ||
           url.pathname === "/api/auth/sign-in/email-otp")) {
        let otpEmail = "";
        let otpType = "";
        try {
          const body = await request.clone().json() as { email?: unknown; type?: unknown };
          otpEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
          otpType = typeof body.type === "string" ? body.type : "";
        } catch {
          // Let Better Auth return its standard validation response.
        }
        if (otpEmail && (url.pathname.endsWith("/sign-in/email-otp") || otpType === "sign-in")) {
          const existingAccount = await env.DB.prepare(
            'SELECT id FROM "user" WHERE lower(email)=? LIMIT 1'
          ).bind(otpEmail).first<{ id: string }>();
          if (existingAccount) {
            return json({ error: "This email already has a RouterGuard account. Sign in with your password instead." }, 409, origin ?? undefined);
          }
        }
      }
      // New-user signup still works because the user row is created only after
      // a valid signup OTP is submitted. Existing accounts never get a
      // passwordless session from this endpoint.
      if (request.method === "POST" && url.pathname === "/api/auth/sign-in/email-otp") {
        let otpEmail = "";
        try {
          const body = await request.clone().json() as { email?: unknown };
          otpEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        } catch {
          // Let Better Auth return the standard validation response for malformed JSON.
        }
        if (otpEmail) {
          const protectedAccount = await env.DB.prepare(
            'SELECT role, "twoFactorEnabled" AS twoFactorEnabled FROM "user" WHERE lower(email)=? LIMIT 1'
          ).bind(otpEmail).first<{ role?: string; twoFactorEnabled?: number | boolean }>();
          if (protectedAccount?.role === "admin" || protectedAccount?.twoFactorEnabled === true || protectedAccount?.twoFactorEnabled === 1) {
            return json({ error: "This account must sign in with its password and complete authenticator verification. Email-code sign-in is not available for MFA-protected accounts." }, 403, origin ?? undefined);
          }
        }
      }
      const securityPath = url.pathname === "/api/auth/two-factor/verify-totp" || url.pathname === "/api/auth/two-factor/disable";
      const passwordChangePath = url.pathname === "/api/auth/change-password";
      const profileUpdatePath = url.pathname === "/api/auth/update-user";
      const emailChangePath = url.pathname === "/api/auth/email-otp/change-email";
      const emailChangeSession = emailChangePath ? await auth.api.getSession({ headers: request.headers }) : null;
      let requestedNewEmail = "";
      if (emailChangePath && request.method === "POST") {
        try { const body = await request.clone().json() as { newEmail?: unknown }; requestedNewEmail = typeof body.newEmail === "string" ? body.newEmail.trim().toLowerCase() : ""; }
        catch { /* Better Auth validates malformed payloads. */ }
      }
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
        const access = await env.DB.prepare("SELECT c.status FROM account_access_controls c JOIN user u ON u.id=c.account_id WHERE lower(u.email)=? LIMIT 1").bind(loginAccountEmail).first<{status:string}>();
        if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403, origin ?? undefined);
      } else if (url.pathname !== "/api/auth/sign-out") {        const current = await auth.api.getSession({ headers: request.headers });
        if (current?.user) {
          const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1").bind(current.user.id).first<{status:string}>();
          if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403, origin ?? undefined);
        }
      }
      const requestCf = (request as Request & { cf?: { city?: string; region?: string; country?: string; timezone?: string } }).cf;
      const approximateLocation = [requestCf?.city, requestCf?.region, requestCf?.country].filter(Boolean).join(", ") || request.headers.get("cf-ipcountry") || "Approximate location unavailable";
      const userAgent = request.headers.get("user-agent") || "Unavailable";
      // Raw client IPs are deliberately excluded from sign-in/security notifications and event details.
      const signInContext = "Approximate location: " + approximateLocation + ". Device/browser: " + userAgent + ". Time: " + new Date().toISOString() + ". Location is inferred from network IP and may be inaccurate, especially with VPNs or mobile networks.";

      const passwordChangeSession = passwordChangePath ? await auth.api.getSession({ headers: request.headers }) : null;
      const profileChangeSession = profileUpdatePath ? await auth.api.getSession({ headers: request.headers }) : null;
      let requestedProfile: { name?: unknown; image?: unknown } = {};
      if (profileUpdatePath && request.method === "POST") {
        try { requestedProfile = await request.clone().json() as typeof requestedProfile; } catch { /* Better Auth validates the request payload. */ }
      }
      const beforeSession = securityPath ? await auth.api.getSession({ headers: request.headers }) : null;
      const beforeEnabled = Boolean(beforeSession?.user && (beforeSession.user as typeof beforeSession.user & { twoFactorEnabled?: boolean }).twoFactorEnabled);
      if (profileUpdatePath && request.method === "POST") {
        if (requestedProfile.name !== undefined &&
            (typeof requestedProfile.name !== "string" || !requestedProfile.name.trim() || requestedProfile.name.trim().length > 80)) {
          return json({ error: "Display name must be between 1 and 80 characters." }, 400, origin ?? undefined);
        }
        if (typeof requestedProfile.image === "string" && requestedProfile.image.startsWith("data:")) {
          const imageMatch = requestedProfile.image.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i);
          if (!imageMatch) return json({ error: "Profile image must be a valid PNG, JPEG or WebP image." }, 400, origin ?? undefined);
          const encoded = imageMatch[2];
          if (encoded.length % 4 !== 0) return json({ error: "Profile image data is invalid." }, 400, origin ?? undefined);
          const decodedBytes = Math.floor(encoded.length * 3 / 4) - (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
          if (decodedBytes > 300 * 1024) return json({ error: "Profile images must be 300 KB or smaller." }, 413, origin ?? undefined);
          let imageBytes: string;
          try { imageBytes = atob(encoded); } catch { return json({ error: "Profile image data is invalid." }, 400, origin ?? undefined); }
          const isPng = imageBytes.length >= 8 && imageBytes.slice(0, 8) === "\x89PNG\r\n\x1a\n";
          const isJpeg = imageBytes.length >= 3 && imageBytes.charCodeAt(0) === 0xff && imageBytes.charCodeAt(1) === 0xd8 && imageBytes.charCodeAt(2) === 0xff;
          const isWebp = imageBytes.length >= 12 && imageBytes.slice(0, 4) === "RIFF" && imageBytes.slice(8, 12) === "WEBP";
          const matchesDeclaredType = imageMatch[1].toLowerCase() === "png" ? isPng :
            imageMatch[1].toLowerCase() === "jpeg" ? isJpeg : isWebp;
          if (!matchesDeclaredType) return json({ error: "Profile image content does not match its declared PNG, JPEG or WebP format." }, 400, origin ?? undefined);
        }
      }
      const response = await auth.handler(request);
      if (response.ok && loginPath && loginAccountEmail) {
        try {
          const authResult = await response.clone().json().catch(() => ({})) as { twoFactorRedirect?: boolean };
          const detail = signInContext + (authResult.twoFactorRedirect ? " Additional authenticator verification was requested; this alert records the accepted password step, not proof that the MFA challenge was completed." : "");
                    scheduleSecurityNotification(ctx, env, [loginAccountEmail], "RouterGuard sign-in activity", authResult.twoFactorRedirect ? "Sign-in verification started" : "New sign-in to your RouterGuard account", detail);
        } catch (error) {
          console.error("Sign-in security notification delivery failed.", error instanceof Error ? error.message : "unknown error");
        }
      }
      if (response.ok && mfaVerifyPath && isMfaChallenge) {
        try {
          const signedIn = await auth.api.getSession({ headers: request.headers });
          if (signedIn?.user?.email) {
            const account = signedIn.user as typeof signedIn.user & { role?: string };
            const recipients = account.role === "admin" ? [signedIn.user.email, ...adminSecurityRecipients(env)] : [signedIn.user.email];
                        scheduleSecurityNotification(ctx, env, recipients, "RouterGuard MFA sign-in completed", "Authenticator verification completed", signInContext);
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
                        scheduleSecurityNotification(ctx, env, [beforeSession.user.email, ...adminSecurityRecipients(env)],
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
                        scheduleSecurityNotification(ctx, env, [profileChangeSession.user.email, ...adminSecurityRecipients(env)],
              "RouterGuard profile updated", "Account profile updated",
              "The " + changes.join(" and ") + " for RouterGuard account " + profileChangeSession.user.email + " was updated. " + signInContext);
          }
        } catch (error) {
          console.error("Profile-change security notification delivery failed.", error instanceof Error ? error.message : "unknown error");
        }
      }
      if (response.ok && emailChangeSession?.user?.email && emailChangePath && requestedNewEmail) {
        scheduleSecurityNotification(ctx, env,
          [emailChangeSession.user.email, requestedNewEmail, ...adminSecurityRecipients(env)],
          "RouterGuard account email changed", "Account email address changed",
          "The RouterGuard account email address was changed from " + emailChangeSession.user.email +
            " to " + requestedNewEmail + ". The new address was verified with a one-time code. " + signInContext);
      }
      if (response.ok && passwordChangeSession?.user?.email && passwordChangePath) {
        try {
                    scheduleSecurityNotification(ctx, env, [passwordChangeSession.user.email, ...adminSecurityRecipients(env)], "RouterGuard password changed", "Password successfully changed", "The sign-in password for RouterGuard account " + passwordChangeSession.user.email + " was changed. Other active sessions were requested to be revoked. " + signInContext);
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
    const adminAuditRoute = url.pathname === "/api/admin/audit-events";
    const adminAccountRoute = url.pathname === "/api/admin/users" || url.pathname.startsWith("/api/admin/users/");
    const adminEmailTestRoute = url.pathname === "/api/admin/email/test";
    const adminCampaignRoute = url.pathname === "/api/admin/email/campaign/generate" || url.pathname === "/api/admin/email/campaign/preview" || url.pathname === "/api/admin/email/campaign/send" || url.pathname === "/api/admin/email/campaign/status" || url.pathname === "/api/admin/email/campaign/history";
    const userKeyRoute = url.pathname === "/api/activation-keys/redeem" || url.pathname === "/api/activation-keys/deactivate" || url.pathname === "/api/account/entitlement";
    const supportRequestRoute = url.pathname === "/api/support/requests";
    if (adminKeyRoute || adminAccountRoute || adminEmailTestRoute || adminCampaignRoute || adminAuditRoute || userKeyRoute || supportRequestRoute) {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session) return json({ error: "Authentication required" }, 401, origin ?? undefined);
      const account = session.user as typeof session.user & { role?: string; twoFactorEnabled?: boolean };
      if ((adminKeyRoute || adminAccountRoute || adminEmailTestRoute || adminCampaignRoute || adminAuditRoute) && (!account.emailVerified || account.role !== "admin" || !account.twoFactorEnabled)) {
        return json({ error: "Admin role and authenticator MFA are required" }, 403, origin ?? undefined);
      }
      const now = new Date().toISOString();
      if (adminAuditRoute && request.method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT e.id,e.action,e.target_id AS targetId,e.reason,e.created_at AS createdAt,u.email AS adminEmail FROM admin_audit_events e LEFT JOIN user u ON u.id=e.admin_account_id ORDER BY e.created_at DESC,e.id DESC LIMIT 100"
        ).all();
        return json({ events: rows.results ?? [] }, 200, origin ?? undefined);
      }

      if (supportRequestRoute && request.method === "POST") {
        if (!account.emailVerified || !session.user.email) return json({ error: "A verified account email is required." }, 403, origin ?? undefined);
        const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1").bind(session.user.id).first<{status:string}>();
        if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403, origin ?? undefined);
        let body: { kind?: unknown; subject?: unknown; reason?: unknown };
        try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
        const kind = body.kind === "plan" || body.kind === "report" ? body.kind : body.kind === "contact" ? "contact" : "";
        const subject = typeof body.subject === "string" ? body.subject.trim() : "";
        const reason = typeof body.reason === "string" ? body.reason.trim() : "";
        if (!kind) return json({ error: "Choose a valid request type." }, 400, origin ?? undefined);
        if (subject.length < 3 || subject.length > 120 || /[\\r\\n]/.test(subject)) return json({ error: "Subject must be 3–120 characters." }, 400, origin ?? undefined);
        if (reason.length < 10 || reason.length > 5000) return json({ error: "Reason must be 10–5,000 characters." }, 400, origin ?? undefined);
        const requestId = crypto.randomUUID();
        const reservation = await env.DB.prepare("INSERT INTO support_requests (id, account_id, kind) SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM support_requests WHERE account_id=? AND created_at > datetime('now','-1 minute'))")
          .bind(requestId, session.user.id, kind, session.user.id).run();
        if (!reservation.meta.changes) return json({ error: "Please wait one minute before sending another support request." }, 429, origin ?? undefined);
        try {
          await sendSupportRequest(env, {
            to: "cypherxsamii@gmail.com",
            replyTo: session.user.email,
            subject,
            kind,
            reason,
            requestId
          });
          return json({ status: "accepted", requestId }, 201, origin ?? undefined);
        } catch (error) {
          console.error("RouterGuard support request email delivery failed.", error instanceof Error ? error.message : "unknown error");
          return json({ error: "Your request was saved but email delivery failed. Please try again later." }, 502, origin ?? undefined);
        }
      }
      if (supportRequestRoute) return json({ error: "Method not allowed" }, 405, origin ?? undefined);
      if (adminEmailTestRoute && request.method === "POST") {
        if (!account.emailVerified) return json({ error: "Verified administrator email required" }, 403, origin ?? undefined);
        try {
          await sendSecurityAlert(env, {
            to: session.user.email,
            subject: "RouterGuard Gmail delivery test",
            heading: "Gmail delivery test successful",
            detail: "This test message confirms that the RouterGuard Worker authenticated with Google and Gmail accepted a message for this administrator account.",
            eventTime: new Date().toISOString()
          });
          await recordAdminAudit(env, session.user.id, "admin_email_test_sent", null, null, { status: "accepted", recipientCount: 1 });
          return json({ status: "accepted", recipient: session.user.email }, 200, origin ?? undefined);
        } catch (error) {
          console.error("Administrator Gmail delivery test failed.", error instanceof Error ? error.message : "unknown error");
          return json({ error: "Gmail test failed. Check the Worker logs for the safe OAuth or Gmail provider diagnostic." }, 502, origin ?? undefined);
        }
      }
      if (adminEmailTestRoute) return json({ error: "Method not allowed" }, 405, origin ?? undefined);
      if (adminCampaignRoute && request.method === "GET" && url.pathname.endsWith("/history")) {
        const rows = await env.DB.prepare(
          "SELECT c.id AS requestId,c.created_at AS createdAt,COUNT(r.email) AS recipientCount," +
          "COALESCE(SUM(CASE WHEN r.status='sent' THEN 1 ELSE 0 END),0) AS sent," +
          "COALESCE(SUM(CASE WHEN r.status='failed' THEN 1 ELSE 0 END),0) AS failed," +
          "COALESCE(SUM(CASE WHEN r.status='pending' THEN 1 ELSE 0 END),0) AS pending," +
          "COALESCE(SUM(CASE WHEN r.status='sending' AND (julianday(r.updated_at) IS NULL OR julianday(r.updated_at)>julianday('now') OR julianday(r.updated_at)<=julianday('now','-2 minutes')) THEN 1 ELSE 0 END),0) AS unknown," +
          "COALESCE(SUM(CASE WHEN r.status='sending' AND julianday(r.updated_at) IS NOT NULL AND julianday(r.updated_at)<=julianday('now') AND julianday(r.updated_at)>julianday('now','-2 minutes') THEN 1 ELSE 0 END),0) AS sending " +
          "FROM campaign_sends c LEFT JOIN campaign_send_recipients r ON r.request_id=c.id " +
          "WHERE c.admin_account_id=? GROUP BY c.id ORDER BY c.created_at DESC LIMIT 20"
        ).bind(session.user.id).all<{requestId:string;createdAt:string;recipientCount:number;sent:number;failed:number;pending:number;unknown:number;sending:number}>();
        return json({ campaigns: rows.results ?? [] },200,origin ?? undefined);
      }
      if (adminCampaignRoute && request.method === "POST") {
        let body: { concept?: unknown; message?: unknown; html?: unknown; subject?: unknown; activationKey?: unknown; design?: unknown; recipients?: unknown; requestId?: unknown; allVerifiedUsers?: unknown };
        try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
        if (url.pathname.endsWith("/status")) {
          if (typeof body.requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(body.requestId)) return json({ error: "A valid campaign request ID is required." }, 400, origin ?? undefined);
          const campaign = await env.DB.prepare("SELECT id FROM campaign_sends WHERE id=? AND admin_account_id=?").bind(body.requestId,session.user.id).first<{id:string}>();
          if (!campaign) return json({ error: "Campaign request not found." }, 404, origin ?? undefined);
          const rows = await env.DB.prepare("SELECT email,status,error,updated_at AS updatedAt FROM campaign_send_recipients WHERE request_id=? ORDER BY email").bind(body.requestId).all<{email:string;status:string;error:string|null;updatedAt:string}>();
          const nowMs = Date.now();
          const results = (rows.results ?? []).map((row) => {
            const updatedAtMs = Date.parse(row.updatedAt);
            const staleSending = row.status === "sending" && (!Number.isFinite(updatedAtMs) || updatedAtMs > nowMs || nowMs - updatedAtMs > 120000);
            return { email: row.email, status: staleSending ? "unknown" : row.status, error: row.error ?? undefined };
          });
          return json({ requestId:body.requestId,results,sent:results.filter(row=>row.status==="sent").length,failed:results.filter(row=>row.status==="failed").length,unknown:results.filter(row=>row.status==="unknown").length,pending:results.filter(row=>row.status==="pending").length,sending:results.filter(row=>row.status==="sending").length },200,origin ?? undefined);
        }
        if (url.pathname.endsWith("/generate")) {
          const concept = typeof body.concept === "string" ? body.concept.trim() : "";
          if (!concept || concept.length > 5000) return json({ error: "Describe the email in 1 to 5,000 characters." }, 400, origin ?? undefined);
          if (!env.AI) return json({ error: "AI email-code generation is unavailable. Use the manual HTML editor." }, 503, origin ?? undefined);
          try {
            const result = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
              temperature: 0.25, max_tokens: 1800,
              messages: [
                { role: "system", content: "Create a complete, responsive, email-client-compatible HTML email from the user's brief. Return ONLY valid JSON with exactly subject and html string properties. Include doctype, html, head, meta charset, viewport, optional embedded CSS in a style tag, and body. Use table-based layout and inline CSS for broad Gmail compatibility. Use only facts and URLs supplied by the user; never invent links, offers, dates, prices or claims. Preserve supplied image URLs exactly as https image src values. Keep design clean and readable. Do not add RouterGuard branding unless requested. Never include JavaScript, script tags, event handlers, forms, iframe, object, embed, or javascript: URLs. Keep all CSS inside style tags or inline styles. Do not use external CSS or fonts." },
                { role: "user", content: "Build the email HTML code from this brief. Preserve all facts and supplied image/link URLs:\n\n" + concept }
              ]
            });
            const raw = typeof result.response === "string" ? result.response : "";
            const match = raw.match(/\{[\s\S]*\}/);
            if (!match) throw new Error("AI did not return valid email code.");
            const parsed = JSON.parse(match[0]) as {subject?:unknown;html?:unknown};
            if (typeof parsed.subject !== "string" || typeof parsed.html !== "string") throw new Error("AI returned incomplete email code.");
            const draft = composeCustomCampaign(parsed.html, parsed.subject);
            return json({ subject: draft.subject, html: draft.html }, 200, origin ?? undefined);
          } catch (error) {
            console.error("RouterGuard AI email HTML generation failed.", error instanceof Error ? error.message : "unknown error");
            return json({ error: "AI could not produce valid safe email HTML. Try a clearer brief or use manual code." }, 502, origin ?? undefined);
          }
        }
        if (typeof body.html !== "string") return json({ error: "Paste or generate the email HTML code first." }, 400, origin ?? undefined);
        let draft;
        try { draft = composeCustomCampaign(body.html, typeof body.subject === "string" ? body.subject : undefined); }
        catch (error) { return json({ error: error instanceof Error ? error.message : "Could not validate email HTML." }, 400, origin ?? undefined); }
        if (url.pathname.endsWith("/preview")) return json({ subject: draft.subject, html: draft.html, text: draft.text }, 200, origin ?? undefined);
        if (typeof body.requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(body.requestId)) return json({ error: "A unique campaign request ID is required." }, 400, origin ?? undefined);
        const sendAll = body.allVerifiedUsers === true;
        if (!sendAll && (!Array.isArray(body.recipients) || body.recipients.length < 1 || body.recipients.length > 100 ||
            body.recipients.some((value) => typeof value !== "string" || value.length > 254))) {
          return json({ error: "Select between 1 and 100 registered recipients, or choose all verified users." }, 400, origin ?? undefined);
        }
        const campaignClaim = await env.DB.prepare("INSERT OR IGNORE INTO campaign_sends (id,admin_account_id) VALUES (?,?)").bind(body.requestId,session.user.id).run();
        if (!campaignClaim.meta.changes) return json({ error: "This campaign request was already processed. Create a new preview before sending again." }, 409, origin ?? undefined);
        const releaseCampaignClaim = async () => {
          await env.DB.batch([
            env.DB.prepare("DELETE FROM campaign_send_recipients WHERE request_id=?").bind(body.requestId),
            env.DB.prepare("DELETE FROM campaign_sends WHERE id=? AND admin_account_id=?").bind(body.requestId,session.user.id)
          ]);
        };
        let recipients: string[];
        try {
          if (sendAll) {
            const rows = await env.DB.prepare("SELECT lower(u.email) AS email FROM user u LEFT JOIN account_access_controls c ON c.account_id=u.id WHERE u.emailVerified=1 AND COALESCE(u.role,'user') <> 'admin' AND COALESCE(c.status,'active') <> 'disabled' ORDER BY u.createdAt LIMIT 101").all<{email:string}>();
            recipients = [...new Set((rows.results ?? []).map((row) => row.email))];
            if (recipients.length > 100) {
              await releaseCampaignClaim();
              return json({ error: "This campaign exceeds the 100-recipient safety limit. Select up to 100 verified accounts and send separate reviewed batches." }, 413, origin ?? undefined);
            }
          } else {
            recipients = [...new Set((body.recipients as string[]).map((value) => value.trim().toLowerCase()))];
            const placeholders = recipients.map(() => "?").join(",");
            const rows = await env.DB.prepare("SELECT lower(u.email) AS email FROM user u LEFT JOIN account_access_controls c ON c.account_id=u.id WHERE u.emailVerified=1 AND COALESCE(u.role,'user') <> 'admin' AND COALESCE(c.status,'active') <> 'disabled' AND lower(u.email) IN (" + placeholders + ")").bind(...recipients).all<{email:string}>();
            const allowed = new Set((rows.results ?? []).map((row) => row.email));
            if (allowed.size !== recipients.length) {
              await releaseCampaignClaim();
              return json({ error: "One or more recipients are not verified registered user accounts." }, 400, origin ?? undefined);
            }
          }
          if (!recipients.length) {
            await releaseCampaignClaim();
            return json({ error: "No verified user accounts are available." }, 400, origin ?? undefined);
          }
          for (const email of recipients) await env.DB.prepare("INSERT INTO campaign_send_recipients (request_id,email,status,updated_at) VALUES (?,?,'pending',?)").bind(body.requestId,email,now).run();
        } catch (error) {
          try { await releaseCampaignClaim(); }
          catch (cleanupError) { console.error("Campaign initialization cleanup failed.", cleanupError instanceof Error ? cleanupError.message : "unknown error"); }
          console.error("Campaign delivery initialization failed before SMTP.", error instanceof Error ? error.message : "unknown error");
          return json({ error: "Campaign delivery could not be initialized. No email was sent." }, 500, origin ?? undefined);
        }
        const results: Array<{email:string;status:"sent"|"failed"|"unknown";error?:string}> = [];
        for (let offset = 0; offset < recipients.length; offset += 3) {
          const batchEmails = recipients.slice(offset, offset + 3);
          await env.DB.batch(batchEmails.map(email => env.DB.prepare("UPDATE campaign_send_recipients SET status='sending',error=NULL,updated_at=? WHERE request_id=? AND email=? AND status='pending'").bind(new Date().toISOString(),body.requestId,email)));
          const batch = await Promise.allSettled(batchEmails.map(async (to) => {
            await sendCampaignGmail(env, to, draft);
            return to;
          }));
          for (let index = 0; index < batch.length; index++) {
            const result = batch[index];
            const email = batchEmails[index];
            const outcome = result.status === "fulfilled" ? { email, status: "sent" as const } :
              result.reason instanceof SmtpDeliveryOutcomeUnknownError
                ? { email, status: "unknown" as const, error: "SMTP accepted DATA but no final acknowledgement was observed. Do not retry automatically." }
                : { email, status: "failed" as const, error: result.reason instanceof Error ? result.reason.message.slice(0, 180) : "Delivery failed." };
            results.push(outcome);
            // The existing schema intentionally stores ambiguous attempts as
            // 'sending'; status/history expose stale sending rows as 'unknown'.
            // This keeps them outside the confirmed-failed retry selection.
            if (outcome.status !== "unknown") {
              await env.DB.prepare("UPDATE campaign_send_recipients SET status=?,error=?,updated_at=? WHERE request_id=? AND email=?")
                .bind(outcome.status,outcome.error ?? null,new Date().toISOString(),body.requestId,email).run();
            }
          }
        }
        const sent = results.filter((result) => result.status === "sent").length;
        const failed = results.filter((result) => result.status === "failed").length;
        const unknown = results.filter((result) => result.status === "unknown").length;
        if (failed || unknown) console.error("Admin campaign delivery needs review.", { sent, failed, unknown });
        // Legacy contract: sent, failed, recipientCount: results.length, deliveryStatus: failed ? "partial" : "accepted"
        await recordAdminAudit(env, session.user.id, "campaign_delivery_attempted", body.requestId, null, {
          sent, failed, unknown, recipientCount: results.length, deliveryStatus: unknown ? "outcome_unknown" : failed ? "partial" : "accepted"
        });
        // Bound D1 storage while preserving unresolved delivery attempts for recovery.
        try {
          await env.DB.prepare(
            "DELETE FROM campaign_sends WHERE admin_account_id=? AND id IN (" +
            "SELECT c.id FROM campaign_sends c WHERE c.admin_account_id=? " +
            "AND NOT EXISTS (SELECT 1 FROM campaign_send_recipients r WHERE r.request_id=c.id AND r.status IN ('pending','sending')) " +
            "ORDER BY c.created_at DESC,c.id DESC LIMIT -1 OFFSET 100)"
          ).bind(session.user.id, session.user.id).run();
        } catch (error) {
          console.error("Campaign history retention cleanup failed.", error instanceof Error ? error.message : "unknown error");
        }
        // Legacy contract: return json({ status: failed ? "partial" : "accepted"
        return json({ status: unknown ? "unknown" : failed ? "partial" : "accepted", sent, failed, unknown, results }, 200, origin ?? undefined);
      }
      if (adminCampaignRoute) return json({ error: "Method not allowed" }, 405, origin ?? undefined);
      if (userKeyRoute) {
        const access = await env.DB.prepare("SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1").bind(session.user.id).first<{status:string}>();
        if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403, origin ?? undefined);
      }
      if (userKeyRoute && !account.emailVerified) {
        return json({ error: "Verify your email before using activation keys" }, 403, origin ?? undefined);
      }
      if (adminAccountRoute && url.pathname === "/api/admin/users" && request.method === "GET") {
        const rawOffset = url.searchParams.get("offset");
        const parsedOffset = rawOffset === null ? 0 : Number(rawOffset);
        if (!Number.isSafeInteger(parsedOffset) || parsedOffset < 0 || parsedOffset > 1000000) {
          return json({ error: "Invalid user-list offset." }, 400, origin ?? undefined);
        }
        const [rows, counts] = await Promise.all([
          env.DB.prepare(
            "SELECT u.id, u.name, u.email, u.emailVerified, u.createdAt, COALESCE(c.status,'active') AS status, c.reason FROM user u LEFT JOIN account_access_controls c ON c.account_id=u.id WHERE COALESCE(u.role,'user') <> 'admin' ORDER BY u.createdAt DESC, u.id DESC LIMIT 201 OFFSET ?"
          ).bind(parsedOffset).all(),
          env.DB.prepare(
            "SELECT COUNT(*) AS totalAccounts, SUM(CASE WHEN u.emailVerified=1 AND COALESCE(c.status,'active') <> 'disabled' THEN 1 ELSE 0 END) AS totalVerifiedAccounts FROM user u LEFT JOIN account_access_controls c ON c.account_id=u.id WHERE COALESCE(u.role,'user') <> 'admin'"
          ).first()
        ]);
        const page = rows.results ?? [];
        return json({
          users: page.slice(0, 200),
          hasMore: page.length > 200,
          totalAccounts: Number(counts?.totalAccounts ?? 0),
          totalVerifiedAccounts: Number(counts?.totalVerifiedAccounts ?? 0)
        }, 200, origin ?? undefined);
      }
      const accountAccessParts = url.pathname.split("/");
      const accountAccessMatch = accountAccessParts.length === 6 && ["disable", "enable"].includes(accountAccessParts[5]) ? { id: accountAccessParts[4], action: accountAccessParts[5] } : null;
      if (adminAccountRoute && accountAccessMatch && request.method === "POST") {
        const targetId = decodeURIComponent(accountAccessMatch.id);
        const action = accountAccessMatch.action;
        const target = await env.DB.prepare("SELECT id, role, email FROM user WHERE id=? LIMIT 1").bind(targetId).first<{id:string;role?:string;email:string}>();
        if (!target) return json({ error: "Account not found." }, 404, origin ?? undefined);
        if (target.role === "admin" || target.id === session.user.id) return json({ error: "Administrator accounts cannot be changed here." }, 403, origin ?? undefined);
        let reason: string | null = null;
        if (action === "disable") {
          let body: {reason?:unknown};
          try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
          reason = typeof body.reason === "string" ? body.reason.trim().slice(0,240) : "";
          if (!reason) return json({ error: "A reason is required to disable an account." }, 400, origin ?? undefined);
        }
        await env.DB.prepare(
          "INSERT INTO account_access_controls (account_id,status,reason,updated_by,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET status=excluded.status, reason=excluded.reason, updated_by=excluded.updated_by, updated_at=excluded.updated_at"
        ).bind(targetId, action === "disable" ? "disabled" : "active", reason, session.user.id, now).run();
        await recordAdminAudit(env, session.user.id, action === "disable" ? "account_disabled" : "account_enabled", targetId, reason, { status: action === "disable" ? "disabled" : "active" });
        if (action === "disable") {
          await env.DB.prepare("DELETE FROM session WHERE userId=?").bind(targetId).run();
        }
        const actionLabel = action === "disable" ? "disabled" : "re-enabled";
        const cf = (request as Request & { cf?: { city?: string; region?: string; country?: string } }).cf;
        const location = [cf?.city, cf?.region, cf?.country].filter(Boolean).join(", ") || request.headers.get("cf-ipcountry") || "Approximate location unavailable";
        const context = "An administrator " + actionLabel + " your RouterGuard account. Reason: " + (reason || "Not provided") +
          ". Approximate location: " + location +
          ". Time: " + now + ". If you did not expect this change, contact RouterGuard support.";
        await notifySecurity(env, [target.email], "RouterGuard account access " + actionLabel, "Account access " + actionLabel, context);
        return json({ status: action === "disable" ? "disabled" : "active" }, 200, origin ?? undefined);
      }
      if (url.pathname === "/api/admin/activation-keys" && request.method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT id, plan, status, expires_at AS expiresAt, max_activations AS maxActivations, activation_count AS activationCount, max_routers AS maxRouters, created_at AS createdAt, revoked_at AS revokedAt, revoke_reason AS revokeReason FROM activation_keys ORDER BY created_at DESC LIMIT 100"
        ).all();
        return json({ keys: rows.results ?? [] }, 200, origin ?? undefined);
      }

      if (url.pathname === "/api/admin/activation-keys" && request.method === "POST") {
        let body: { plan?: unknown; days?: unknown; maxActivations?: unknown; maxRouters?: unknown };
        try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
        const plan = body.plan;
        const days = Number(body.days);
        const maxActivations = Number(body.maxActivations);
        const maxRouters = Number(body.maxRouters ?? 1);
        if (!["advanced", "pro"].includes(String(plan)) || !Number.isInteger(days) || days < 1 || days > 3650 ||
            !Number.isInteger(maxActivations) || maxActivations < 1 || maxActivations > 1000 ||
            !Number.isInteger(maxRouters) || maxRouters < 1 || maxRouters > 100) {
          return json({ error: "Choose Advanced or Pro, 1–3650 days, 1–1000 activations, and 1–100 routers." }, 400, origin ?? undefined);
        }
        const random = new Uint8Array(24);
        crypto.getRandomValues(random);
        const rawKey = "RG-" + Array.from(random, byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawKey));
        const keyHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
        const id = crypto.randomUUID();
        const expiresAt = new Date(Date.now() + days * 86400000).toISOString();
        await env.DB.prepare("INSERT INTO activation_keys (id,key_hash,plan,status,expires_at,max_activations,max_routers,created_by) VALUES (?,?,?,'active',?,?,?,?)")
          .bind(id,keyHash,plan,expiresAt,maxActivations,maxRouters,session.user.id).run();
        await recordAdminAudit(env, session.user.id, "activation_key_created", id, null, { plan: String(plan), expiresAt, maxActivations, maxRouters });
        return json({ key: rawKey, id, plan, expiresAt, maxActivations, maxRouters, warning: "Copy this key now. It cannot be displayed again." }, 201, origin ?? undefined);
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
        await recordAdminAudit(env, session.user.id, "activation_key_revoked", keyId, reason, {});
        const affected = await env.DB.prepare("SELECT DISTINCT u.id AS accountId,u.email FROM activation_key_activations a JOIN user u ON u.id=a.account_id WHERE a.key_id=? AND a.deactivated_at IS NULL").bind(keyId).all<{accountId:string;email:string}>();
        for (const row of affected.results ?? []) await retireCwmpEnrollmentsOverEntitlement(env, now, row.accountId);
        const mailResults = await Promise.allSettled((affected.results ?? []).map((row) => sendSecurityAlert(env, {
          to: row.email, subject: "RouterGuard plan key revoked", heading: "Your activation key was revoked",
          detail: "An administrator revoked the activation key associated with your RouterGuard plan. Reason: " + reason,
          eventTime: now
        })));
        const notified = mailResults.filter((result) => result.status === "fulfilled").length;
        return json({ status: "revoked", notified, notificationFailed: mailResults.length - notified }, 200, origin ?? undefined);
      }
      const reopenMatch = url.pathname.match(/^\/api\/admin\/activation-keys\/([a-f0-9-]+)\/reopen$/i);
      if (reopenMatch && request.method === "POST") {
        const keyId = reopenMatch[1];
        const key = await env.DB.prepare("SELECT expires_at AS expiresAt, activation_count AS activationCount, max_activations AS maxActivations FROM activation_keys WHERE id=? AND status='revoked'").bind(keyId).first<{expiresAt:string;activationCount:number;maxActivations:number}>();
        if (!key) return json({ error: "Revoked key not found." }, 404, origin ?? undefined);
        if (key.expiresAt <= now) return json({ error: "Expired keys cannot be reopened. Create a new key instead." }, 400, origin ?? undefined);
        await env.DB.prepare("UPDATE activation_keys SET status='active', revoked_at=NULL, revoke_reason=NULL WHERE id=? AND status='revoked'").bind(keyId).run();
        await recordAdminAudit(env, session.user.id, "activation_key_reopened", keyId, null, { expiresAt: key.expiresAt, activationCount: key.activationCount, maxActivations: key.maxActivations });
        const affected = await env.DB.prepare("SELECT DISTINCT u.email FROM activation_key_activations a JOIN user u ON u.id=a.account_id WHERE a.key_id=?").bind(keyId).all<{email:string}>();
        const mailResults = await Promise.allSettled((affected.results ?? []).map((row) => sendSecurityAlert(env, {
          to: row.email, subject: "RouterGuard plan key restored", heading: "Your activation key has been reopened",
          detail: "An administrator reopened the activation key associated with your RouterGuard plan. Your original expiry date and activation limit remain unchanged.",
          eventTime: now
        })));
        const notified = mailResults.filter((result) => result.status === "fulfilled").length;
        return json({ status: "active", notified, notificationFailed: mailResults.length - notified }, 200, origin ?? undefined);
      }

      if (url.pathname === "/api/activation-keys/redeem" && request.method === "POST") {
        let body: { key?: unknown };
        try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
        const rawKey = typeof body.key === "string" ? body.key.trim().toUpperCase() : "";
        if (!/^RG-[A-F0-9]{48}$/.test(rawKey)) return json({ error: "Invalid activation key." }, 400, origin ?? undefined);
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawKey));
        const keyHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
        const key = await env.DB.prepare("SELECT id, plan, max_routers AS maxRouters, expires_at AS expiresAt, status, activation_count AS activationCount, max_activations AS maxActivations FROM activation_keys WHERE key_hash=?")
          .bind(keyHash).first<{id:string;plan:string;maxRouters:number;expiresAt:string;status:string;activationCount:number;maxActivations:number}>();
        if (!key) return json({ error: "Key is invalid, expired, revoked or fully used." }, 400, origin ?? undefined);
        // A client may retry after the server committed activation but its response was lost.
        // Return the existing active activation before checking the exhausted key counter.
        const existing = await env.DB.prepare("SELECT a.id AS activationId FROM activation_key_activations a JOIN activation_keys k ON k.id=a.key_id WHERE a.key_id=? AND a.account_id=? AND a.deactivated_at IS NULL AND k.status='active' AND k.expires_at>? LIMIT 1")
          .bind(key.id,session.user.id,now).first<{activationId:string}>();
        if (existing) return json({ status:"activated",activationId:existing.activationId,plan:key.plan,maxRouters:key.maxRouters,expiresAt:key.expiresAt },200,origin ?? undefined);
        if (key.status !== "active" || key.expiresAt <= now || key.activationCount >= key.maxActivations) {
          return json({ error: "Key is invalid, expired, revoked or fully used." }, 400, origin ?? undefined);
        }
        const reservation = await env.DB.prepare("UPDATE activation_keys SET activation_count=activation_count+1 WHERE id=? AND status='active' AND expires_at>? AND activation_count<max_activations")
          .bind(key.id,now).run();
        if (!reservation.meta.changes) return json({ error: "Key is no longer available." }, 409, origin ?? undefined);
        const activationId = crypto.randomUUID();
        try {
          await env.DB.prepare("INSERT INTO activation_key_activations (id,key_id,account_id) VALUES (?,?,?)")
            .bind(activationId,key.id,session.user.id).run();
        } catch {
          await env.DB.prepare("UPDATE activation_keys SET activation_count=MAX(0,activation_count-1) WHERE id=?").bind(key.id).run();
          return json({ error: "This key could not be activated for this account." }, 409, origin ?? undefined);
        }
        return json({ status:"activated",activationId,plan:key.plan,maxRouters:key.maxRouters,expiresAt:key.expiresAt },201,origin ?? undefined);
      }

      if (url.pathname === "/api/activation-keys/deactivate" && request.method === "POST") {
        let body: { activationId?: unknown };
        try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON body" }, 400, origin ?? undefined); }
        const activationId = typeof body.activationId === "string" ? body.activationId : "";
        if (!activationId || activationId.length > 64) return json({ error: "A valid activation is required." }, 400, origin ?? undefined);
        const changed = await env.DB.prepare("UPDATE activation_key_activations SET deactivated_at=? WHERE id=? AND account_id=? AND deactivated_at IS NULL")
          .bind(now, activationId, session.user.id).run();
        if (!changed.meta.changes) return json({ error: "Activation not found or already removed." }, 404, origin ?? undefined);
        await retireCwmpEnrollmentsOverEntitlement(env, now, session.user.id);
        return json({ status: "deactivated" }, 200, origin ?? undefined);
      }

      if (url.pathname === "/api/account/entitlement" && request.method === "GET") {
        await retireCwmpEnrollmentsOverEntitlement(env, now, session.user.id);
        const entitlement = await env.DB.prepare(
          "SELECT a.id AS activationId, k.plan, k.max_routers AS maxRouters, k.expires_at AS expiresAt FROM activation_key_activations a JOIN activation_keys k ON k.id=a.key_id WHERE a.account_id=? AND a.deactivated_at IS NULL AND k.status='active' AND k.expires_at>? ORDER BY CASE k.plan WHEN 'pro' THEN 2 WHEN 'advanced' THEN 1 ELSE 0 END DESC, k.expires_at DESC LIMIT 1"
        ).bind(session.user.id,now).first<{activationId:string;plan:string;maxRouters:number;expiresAt:string}>();
        return json({ plan: entitlement?.plan ?? "basic", maxRouters: entitlement?.maxRouters ?? 1, expiresAt: entitlement?.expiresAt ?? null, activationId: entitlement?.activationId ?? null },200,origin ?? undefined);
      }
    }

    if (url.pathname === "/api/admin/status" && request.method === "GET") {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session) return json({ error: "Authentication required" }, 401, origin ?? undefined);
      const user = session.user as typeof session.user & {
        role?: string;
        twoFactorEnabled?: boolean;
      };
      if (!user.emailVerified || user.role !== "admin") return json({ error: "Verified administrator access required" }, 403, origin ?? undefined);
      if (!user.twoFactorEnabled) {
        return json({ error: "Admin account must enroll in authenticator-based 2FA first." }, 403, origin ?? undefined);
      }
      return json({ status: "ok", role: "admin", mfaRequired: true }, 200, origin ?? undefined);
    }

    return json({ error: "Not found" }, 404, origin ?? undefined);
  }
};