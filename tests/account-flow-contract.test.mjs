import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequest } from '../functions/_middleware.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const account = read('../src/AccountSecurity.tsx');
const portal = read('../src/PortalEntry.tsx');
const admin = read('../src/AdminPortal.tsx');
const worker = read('../worker/src/index.ts');
const emailTemplates = read('../worker/src/email/templates.ts');
const middlewareSource = read('../functions/_middleware.js');
function middlewareAllowsLoginRoute(){return middlewareSource.includes('"/login"');}
const workerConfig = read('../worker/wrangler.toml');

test('user signup uses OTP verification then first-password setup', () => {
  assert.ok(portal.includes("path==='/signin'||path==='/signup'"));
  assert.ok(account.includes("authRequest('email-otp/send-verification-otp'"));
  assert.ok(account.includes("authRequest('sign-in/email-otp'"));
  assert.ok(account.includes("accountRequest('account/set-password'"));
  assert.ok(account.includes("fetch(`${API_BASE}/api/${path}`"), 'initial password setup must call the Worker /api/account route, not /api/auth');
  assert.ok(account.includes("setPhase('password-setup')"));
});

test('direct email/password signup is closed so public registration stays OTP-first', () => {
  const directSignupGuard = worker.indexOf('url.pathname === "/api/auth/sign-up/email")');
  const signupGuardBlock = worker.indexOf('const signupPaths = new Set([');
  assert.ok(directSignupGuard >= 0, 'the direct Better Auth password-signup route must be explicitly denied');
  assert.ok(directSignupGuard < signupGuardBlock, 'the direct signup route must be blocked before Better Auth handles it');
  assert.ok(worker.includes('Password-based registration is unavailable. Create your account with the email verification code.'));
  assert.ok(worker.includes('url.pathname === "/api/auth/email-otp/send-verification-otp"'), 'OTP signup remains the supported public registration path');
});

test('password recovery exposes request and token-based reset with strong-password rules', () => {
  assert.ok(account.includes("authRequest('request-password-reset'"));
  assert.ok(account.includes("authRequest('reset-password'"));
  assert.ok(account.includes("window.location.origin+'/reset-password'"));
  assert.ok(account.includes('resetToken'));
  assert.ok(portal.includes("path==='/signin'||path==='/signup'||path==='/reset-password'"));
  assert.ok(worker.includes('revokeSessionsOnPasswordReset: true'));
  assert.ok(worker.includes('resetPasswordTokenExpiresIn: 1800'));
  assert.ok(worker.includes('ctx.waitUntil((async () =>'));
  assert.ok(worker.includes('Do not make the public reset-request response wait for email delivery.'));
});

test('user sign-in and authenticated workspace require a verified session', () => {
  assert.ok(account.includes("authRequest('sign-in/email'"));
  assert.ok(account.includes("authRequest('get-session')"));
  assert.ok(portal.includes("path==='/app'"));
  assert.ok(portal.includes("fetch(API_BASE+'/api/auth/get-session',{credentials:'include',cache:'no-store'})"));
  assert.ok(portal.includes("session.expiresAt"), 'workspace must reject missing or expired sessions');
  assert.ok(portal.includes("typeof user.id==='string'"), 'workspace must require a real server user identity');
  assert.ok(portal.includes('user.emailVerified===true'), 'workspace must require a server-verified email before rendering');
  assert.ok(account.includes('account.emailVerified!==true'), 'account security must reject unverified sessions');
  assert.ok(account.includes("function authenticatedUser(value:ApiResult):SessionUser|null"), 'account screens must use the same strict session contract');
  assert.ok(account.includes("expiresAt<=Date.now()"), 'account screens must reject expired sessions');
});

test('workspace header shows the verified signup profile and profile updates propagate', () => {
  const app = read('../src/App.tsx');
  assert.ok(app.includes('accountUser?.image'), 'profile image should replace the avatar initials when available');
  assert.ok(app.includes('profileInitials(accountUser?.name,accountUser?.email)'), 'avatar fallback should use the account name or email initials');
  assert.ok(app.includes("onUserUpdated={onAccountUserChange}"), 'profile changes should update the header identity');
  assert.ok(account.includes('onUserUpdated?.(updated)'), 'saved profile changes should be propagated to the workspace header');
});

test('signup OTP cannot become passwordless sign-in for an existing account', () => {
  const sendGuard = worker.indexOf('url.pathname === "/api/auth/email-otp/send-verification-otp" ||');
  const verifyGuard = worker.indexOf('url.pathname === "/api/auth/sign-in/email-otp") {', sendGuard);
  assert.ok(sendGuard >= 0, 'signup OTP requests must be checked before Better Auth sends a code');
  assert.ok(verifyGuard > sendGuard, 'OTP completion must also be checked before Better Auth creates a session');
  assert.ok(worker.includes('otpType === "sign-in"'), 'only signup-purpose OTP requests should be restricted');
  assert.ok(worker.includes('SELECT id FROM "user" WHERE lower(email)=? LIMIT 1'), 'existing accounts must be looked up case-insensitively');
  assert.ok(worker.includes('This email already has a RouterGuard account. Sign in with your password instead.'));
});

test('passwordless email OTP cannot bypass MFA for existing protected accounts', () => {
  const guard = worker.indexOf('url.pathname === "/api/auth/sign-in/email-otp"');
  const adminGuard = worker.indexOf('protectedAccount?.role === "admin"', guard);
  const mfaGuard = worker.indexOf('protectedAccount?.twoFactorEnabled === true', guard);
  assert.ok(guard >= 0, 'email OTP sign-in route must be explicitly guarded');
  assert.ok(adminGuard > guard, 'admin accounts must not use passwordless email OTP sign-in');
  assert.ok(mfaGuard > guard, 'MFA-enabled accounts must not use passwordless email OTP sign-in');
  assert.ok(worker.includes('SELECT role, "twoFactorEnabled" AS twoFactorEnabled FROM "user"'));
});

test('admin portal requires the server admin check and MFA challenge', () => {
  assert.ok(admin.includes("api('/api/admin/status')"));
  assert.ok(admin.includes("'/api/auth/two-factor/verify-totp'"));
  assert.ok(admin.includes("'/api/auth/two-factor/verify-backup-code'"));
  assert.ok(!admin.includes("navigate('/signup')"));
  assert.ok(worker.includes('role: {\n          type: "string",\n          required: false,\n          defaultValue: "user",\n          input: false'));
  assert.ok(worker.includes('if (!user.emailVerified || user.role !== "admin")'));
  assert.ok(worker.includes('if (!user.twoFactorEnabled)'));
});

test('email changes require current and new mailbox OTP verification and notify both addresses', () => {
  assert.ok(worker.includes('changeEmail: { enabled: true, verifyCurrentEmail: true }'));
  assert.ok(worker.includes('emailChangePath = url.pathname === "/api/auth/email-otp/change-email"'));
  assert.ok(worker.includes('emailChangeSession?.user?.email'));
  assert.ok(worker.includes('[emailChangeSession.user.email, requestedNewEmail, ...adminSecurityRecipients(env)]'));
  assert.ok(account.includes("email-otp/send-verification-otp"));
  assert.ok(account.includes("type:'email-verification'"));
  assert.ok(account.includes("email-otp/request-email-change"));
  assert.ok(account.includes("email-otp/change-email"));
  assert.ok(account.includes('Verify current email and send new code'));
  assert.ok(account.includes('Confirm new email'));
});
test('account security notifications run in the Worker background without delaying auth responses', () => {
  assert.ok(worker.includes('function scheduleSecurityNotification(ctx: WorkerExecutionContext'));
  assert.ok(worker.includes('ctx.waitUntil(notifySecurity(env, recipients, subject, heading, detail)'));
  assert.ok(worker.includes('scheduleSecurityNotification(ctx, env, [loginAccountEmail]'));
  assert.ok(worker.includes('scheduleSecurityNotification(ctx, env, [profileChangeSession.user.email'));
  assert.ok(worker.includes('scheduleSecurityNotification(ctx, env, [passwordChangeSession.user.email'));
  assert.ok(worker.includes('scheduleSecurityNotification(ctx, env, [user.email, ...adminSecurityRecipients(env)]'));
});

test('security alert emails preserve event summaries without exposing raw client IP addresses', () => {
  const gmail = read('../worker/src/email/gmail.ts');
  assert.ok(gmail.includes('const summary = input.detail.split('), 'the account action or admin reason must remain visible in the email');
  assert.ok(gmail.includes('summaryBlock +'), 'event summary must be rendered alongside structured metadata');
  assert.ok(gmail.includes('extract("(?:Admin action )?Public IP"'), 'legacy event formatting remains readable without requiring new raw IP collection');
  assert.ok(gmail.includes('Approximate location|Device/browser|Time'), 'location parsing must stop before the next metadata field');
  assert.ok(!worker.includes('Admin action public IP: '), 'admin account access alerts must not expose the acting admin public IP');
  assert.ok(worker.includes('Approximate location: '), 'account security events must include approximate location when Cloudflare supplies it');
  assert.ok(!worker.includes('Public IP: '), 'account security events must not include the connecting public IP');
  assert.ok(worker.includes('Raw client IPs are deliberately excluded'));
});

test('email OTP and account action templates include branded HTML and text fallbacks', () => {
  assert.ok(emailTemplates.includes('export function createEmailOtp('));
  assert.ok(emailTemplates.includes('export function createVerificationEmail('));
  assert.ok(emailTemplates.includes('export function createPasswordResetEmail('));
  assert.ok(emailTemplates.includes('inlineLogoContentId: "routerguard-logo"'));
  assert.ok(emailTemplates.includes('Your one-time verification code is:'));
  assert.ok(emailTemplates.includes('This code expires in'));
});

test('signup configuration is enabled without enabling public admin registration', () => {
  assert.ok(workerConfig.includes('ALLOW_PUBLIC_SIGNUP = "true"'));
  assert.ok(worker.includes('input: false'));
  assert.ok(worker.includes('Verified administrator access required'));
});

test('Gmail sender uses the configured SMTP App Password transport', () => {
  const gmail = read('../worker/src/email/gmail.ts');
  assert.ok(gmail.includes('smtp.gmail.com'));
  assert.ok(gmail.includes('GOOGLE_APP_PASSWORD'));
  assert.ok(gmail.includes('AUTH LOGIN'));
  assert.ok(!gmail.includes('oauth2.googleapis.com'));
  assert.ok(!gmail.includes('gmail.googleapis.com/gmail/v1'));
});

test('readiness checks the SMTP App Password and sender configuration', () => {
  assert.ok(worker.includes('emailDeliveryConfigured: emailReady'));
  assert.ok(worker.includes('GOOGLE_APP_PASSWORD?.trim()'));
  assert.ok(worker.includes('ROUTERGUARD_FROM_EMAIL?.trim()'));
});

test('readiness verifies auth and MFA schema columns, not only table names', () => {
  assert.ok(worker.includes('const requiredColumns: Record<string, string[]>'));
  assert.ok(worker.includes('PRAGMA table_info'));
  assert.ok(worker.includes('"twoFactorEnabled"'));
  assert.ok(worker.includes('"failedVerificationCount"'));
  assert.ok(worker.includes('if (!required.every((column) => available.has(column)))'));
});


test('public routes stay valid, successful authentication opens the session-verified workspace, and unknown routes are 404', async () => {
  const validPaths = ['/', '/signin', '/signin/', '/login', '/login/', '/signup', '/reset-password', '/demo', '/app'];
  for (const path of validPaths) {
    let nextCalled = false;
    const response = await onRequest({
      request: new Request(`https://router-guard.pages.dev${path}?source=test`),
      next: () => { nextCalled = true; return new Response('ok'); },
    });
    assert.equal(nextCalled, true, `${path} should reach the app router`);
    assert.equal(response.status, 200, `${path} should remain valid`);
  }

  for (const path of ['/abc', '/xyz', '/abc%20xyz', '/admin', '/admin/users', '/signin/extra']) {
    let nextCalled = false;
    const response = await onRequest({
      request: new Request(`https://router-guard.pages.dev${path}`),
      next: () => { nextCalled = true; return new Response('unexpected'); },
    });
    assert.equal(nextCalled, false, `${path} must not reach the app router`);
    assert.equal(response.status, 404, `${path} must return 404`);
  }

  const adminHostResponse = await onRequest({
    request: new Request('https://router-guard-admin.pages.dev/signin'),
    next: () => new Response('unexpected'),
  });
  assert.equal(adminHostResponse.status, 404);

  assert.ok(portal.includes("onAuthenticated={()=>navigate('/app')}"), 'successful signup and sign-in must open the authenticated workspace');
  assert.ok(portal.includes("window.location.assign(normalized)"), 'auth and workspace routes must use a real browser navigation rather than relying only on in-memory route state');
  assert.ok(portal.includes("fetch(API_BASE+'/api/auth/get-session',{credentials:'include',cache:'no-store'})"), 'workspace must verify the backend session before rendering the account');
  assert.ok(account.includes("onNavigate('/signin')"), 'signup back-link must use the valid sign-in route');
});

test('user and admin logout only show success after the server confirms session revocation', () => {
  assert.ok(account.includes("await authRequest('sign-out',{})"));
  assert.ok(account.includes("Sign-out could not be confirmed."));
  assert.ok(account.indexOf("await authRequest('sign-out',{})") < account.indexOf("setPhase('signed-out');setNotice('Signed out.')"), 'user UI must not claim logout before the server accepts it');
  assert.ok(admin.includes("await api('/api/auth/sign-out',{})"));
  assert.ok(admin.includes("Sign-out could not be confirmed."));
  assert.ok(admin.indexOf("await api('/api/auth/sign-out',{})") < admin.indexOf("setNotice('You have been signed out.')"), 'admin UI must not claim logout before the server accepts it');
});

test('same-origin auth proxy preserves each Better Auth session cookie', () => {
  const proxy = read('../functions/api/[[path]].ts');
  assert.ok(proxy.includes('getSetCookie'), 'proxy must read all upstream Set-Cookie values');
  assert.ok(proxy.includes('responseHeaders.append("set-cookie", cookie)'), 'proxy must forward each session cookie separately');
  assert.ok(proxy.includes('Browser Origin and Cookie headers are intentionally forwarded unchanged.'));
});


test('authenticator enrollment renders a private local QR and copyable manual key before TOTP verification', () => {
  assert.ok(account.includes("import {QRCodeSVG} from 'qrcode.react'"));
  assert.ok(account.includes('QRCodeSVG value={totpUri}'), 'QR must be generated locally from the Better Auth TOTP URI');
  assert.ok(account.includes('navigator.clipboard.writeText(secret)'), 'manual TOTP secret must have a copy action');
  assert.ok(account.includes("authRequest('two-factor/verify-totp',{code,trustDevice:false})"), 'enrollment must verify a live six-digit code before enabling MFA');
  assert.ok(account.includes('setTotpUri(uri)'), 'TOTP URI must be retained only for the pending setup screen');
});


test('initial admin promotion is an explicit verified-account-only D1 operation, never public signup', () => {
  const bootstrap = read('../worker/scripts/promote-initial-admin.sql');
  const migrationGuide = read('../worker/migrations/README.md');
  assert.ok(bootstrap.includes("lower(email) = lower('cypherxsamii@gmail.com')"));
  assert.ok(bootstrap.includes('"emailVerified" = 1'));
  assert.ok(bootstrap.includes("role = 'user' OR role IS NULL"));
  assert.ok(bootstrap.includes("SET role = 'admin'"));
  assert.ok(!worker.includes('promote-initial-admin'), 'role elevation must not be exposed as a Worker route');
  assert.ok(migrationGuide.replace(/[*_`#]/g, '').replace(/\s+/g, ' ').includes('not a public HTTP endpoint'), 'promotion instructions must state that bootstrap is not a public endpoint');
  assert.ok(worker.includes('account.role !== "admin" || !account.twoFactorEnabled'), 'admin APIs remain MFA gated');
});

test('activation grants drive the live plan display and can be removed by their owner', () => {
  const activationPanel = read('../src/ActivationKeyPanel.tsx');
  const planCenter = read('../src/PlanCenter.tsx');
  assert.ok(worker.includes('/api/activation-keys/deactivate'));
  assert.ok(worker.includes('WHERE id=? AND account_id=? AND deactivated_at IS NULL'), 'users may only deactivate their own active grant');
  assert.ok(worker.includes('activationId: entitlement?.activationId ?? null'));
  assert.ok(worker.includes('status:"activated",activationId'), 'redemption returns the grant reference for later removal');
  assert.ok(activationPanel.includes('Remove activation'));
  assert.ok(activationPanel.includes('Refresh plan'));
  assert.ok(planCenter.includes("fetch(API+'/api/account/entitlement'"));
  assert.ok(planCenter.includes("setCurrentPlan(effectivePlan)"), "plan UI must use the server-resolved effective entitlement");
  assert.ok(!planCenter.includes('Current plan: Basic · Free'), 'plan display must not be hard-coded to Basic');
  const admin = read('../src/AdminPanel.tsx');
  assert.ok(admin.includes('refreshKeys()'));
  assert.ok(admin.includes("Refreshing…"));
});

test('AI campaign mode generates editable user-directed email HTML without automatic branding', () => {
  const admin = read('../src/AdminPanel.tsx');
  assert.ok(worker.includes('/api/admin/email/campaign/generate'));
  assert.ok(worker.includes('env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast"'));
  assert.ok(worker.includes('composeCustomCampaign(parsed.html, parsed.subject)'));
  assert.ok(worker.includes('Return ONLY valid JSON with exactly subject and html string properties'));
  assert.ok(admin.includes("request('/api/admin/email/campaign/generate'"));
  assert.ok(admin.includes('Generate email code'));
  assert.ok(admin.includes('setCampaignHtml(data.html)'));
  assert.ok(admin.includes('Paste or edit complete HTML email code here'));
  assert.ok(workerConfig.includes('[ai]'));
});

test('admin Gmail campaigns are MFA-gated and preview/send exact custom HTML for verified recipients', () => {
  const admin = read('../src/AdminPanel.tsx');
  const campaign = read('../worker/src/email/campaign.ts');
  const gmail = read('../worker/src/email/gmail.ts');
  assert.ok(worker.includes('/api/admin/email/campaign/preview'));
  assert.ok(worker.includes('/api/admin/email/campaign/send'));
  assert.ok(worker.includes("u.emailVerified=1 AND COALESCE(u.role,'user') <> 'admin' AND COALESCE(c.status,'active') <> 'disabled'"));
  assert.ok(worker.includes('composeCustomCampaign(body.html'));
  assert.ok(admin.includes('Desktop email preview') && admin.includes('Mobile email preview'));
  assert.ok(admin.includes('Send campaign'));
  assert.ok(admin.includes('All verified users'));
  assert.ok(admin.includes('Selected users'));
  assert.ok(admin.includes('html:campaignHtml'));
  assert.ok(admin.includes('Write manually'));
  assert.ok(admin.includes('Paste code'));
  assert.ok(admin.includes('buildManualCampaign'));
  assert.ok(admin.includes('Convert message to HTML'));
  assert.ok(admin.includes("useState<'ai'|'write'|'code'>('ai')"));
  assert.ok(!admin.includes('badgeAngle'));
  assert.ok(!admin.includes('campaignDesign'));
  assert.ok(campaign.includes('Paste a complete HTML email document'));
  assert.ok(gmail.includes('export async function sendCampaignGmail'));
});

test('admin campaigns support all verified users, selected users, idempotent sends and per-recipient reports', () => {
  const admin = read('../src/AdminPanel.tsx');
  assert.ok(admin.includes("recipientMode==='all'"));
  assert.ok(admin.includes('All verified users'));
  assert.ok(admin.includes('Selected users'));
  assert.ok(admin.includes('crypto.randomUUID()'));
  assert.ok(admin.includes('Per-recipient delivery report'));
  assert.ok(worker.includes('campaign_sends'));
  assert.ok(worker.includes('This campaign request was already processed'));
  assert.ok(worker.includes('status: "failed"'));
  assert.ok(worker.includes('allVerifiedUsers'));
});

test('activation keys can be reopened and revoke or reopen events notify affected users', () => {
  assert.ok(worker.includes('/reopen'));
  assert.ok(worker.includes('Your activation key was revoked'));
  assert.ok(worker.includes('Your activation key has been reopened'));
  assert.ok(worker.includes('A short revocation reason is required.'));
});

test('daily scheduled plan reminders cover ten days, each of the final three days, and expiry', () => {
  assert.ok(worker.includes('async scheduled('));
  assert.ok(worker.includes('last3_'));
  assert.ok(worker.includes('"10_day"'));
  assert.ok(worker.includes('"expired"'));
  assert.ok(worker.includes('activation_expiry_notifications'));
});


test('admin panel refresh controls reload both keys and user accounts and prevent overlapping refreshes', () => {
  const admin = read('../src/AdminPanel.tsx');
  assert.ok(admin.includes('async function refreshAll()'));
  assert.ok(admin.includes('Promise.all([load(),loadUsers(),loadAudit()])'));
  assert.ok(admin.includes('onClick={()=>void refreshAll()}'));
  assert.ok(admin.includes('disabled={busy||refreshing||usersRefreshing}'));
  assert.ok(admin.includes("request('/api/admin/activation-keys')"));
  assert.ok(admin.includes("request('/api/admin/users?offset='+offset)"));
});
test('revoked key reopen route uses a valid URL path regular expression', () => {
  assert.ok(worker.includes('reopen$/i)'));
});

test('profile uploads verify actual image signatures after MIME and size checks', () => {
  assert.ok(worker.includes('imageBytes = atob(encoded)'), 'base64 image data must be decoded before acceptance');
  assert.ok(worker.includes('imageBytes.slice(0, 8) === "\\x89PNG\\r\\n\\x1a\\n"'), 'PNG uploads must have the PNG file signature');
  assert.ok(worker.includes('imageBytes.charCodeAt(0) === 0xff'), 'JPEG uploads must have the JPEG file signature');
  assert.ok(worker.includes('imageBytes.slice(0, 4) === "RIFF" && imageBytes.slice(8, 12) === "WEBP"'), 'WebP uploads must have the RIFF/WEBP signature');
  assert.ok(worker.includes('if (!matchesDeclaredType)'), 'declared MIME type must match the decoded file content');
});


test('production Worker deployment smoke-tests health, full readiness and router integration registry',()=>{
  const deploy=read('../.github/workflows/deploy-worker.yml');
  assert.ok(deploy.includes('Smoke-test deployed Worker health, readiness and integration registry'));
  assert.ok(deploy.includes('https://routerguard.noreplylumichatai.workers.dev'));
  assert.ok(deploy.includes('$WORKER_URL/health'));
  assert.ok(deploy.includes('$WORKER_URL/ready'));
  assert.ok(deploy.includes('$WORKER_URL/api/router-integrations'));
  assert.ok(deploy.includes('d.status!=="ready"'));
  assert.ok(deploy.includes('Object.values(d.checks).some(v=>v!==true)'));
  assert.ok(deploy.includes('--retry 10 --retry-all-errors'));
});


test('CI and release validation run admin browser tests against an isolated admin build',()=>{
  const ci=read('../.github/workflows/ci.yml');
  const release=read('../.github/workflows/release.yml');
  for(const workflow of [ci,release]){
    assert.ok(workflow.includes('Build isolated admin portal for browser tests')||workflow.includes('Build isolated administrator portal for browser tests'));
    assert.ok(workflow.includes('Run admin MFA and role-gate browser tests')||workflow.includes('Run administrator MFA and role-gate browser tests'));
    assert.ok(workflow.includes('--grep-invert "administrator portal requires MFA|non-admin account remains"'));
    assert.ok(workflow.includes('--grep "administrator portal requires MFA|non-admin account remains"'));
  }
});


test('manual-write campaign converts plain text safely without interpreting user markup', () => {
  const admin = read('../src/AdminPanel.tsx');
  const builderStart = admin.indexOf('function buildManualCampaign()');
  const builderEnd = admin.indexOf('async function generateCampaign()', builderStart);
  assert.ok(builderStart >= 0 && builderEnd > builderStart, 'manual-write conversion must remain a distinct function');
  const builder = admin.slice(builderStart, builderEnd);
  for (const entity of ['&amp;', '&lt;', '&gt;', '&quot;', '&#39;']) {
    assert.ok(builder.includes(entity), 'plain text must escape ' + entity);
  }
  assert.ok(builder.includes("split(/\\n\\s*\\n/)"), 'blank lines must split paragraphs');
  assert.ok(builder.includes(".replace(/\\n/g,'<br>')"), 'single newlines must remain visible as line breaks');
  assert.ok(builder.includes("'<p style="), 'manual writing should produce only simple paragraph markup');
  assert.ok(builder.includes('escapeHtml(part)'), 'message content must be escaped before insertion into HTML');
  assert.ok(builder.includes('escapeHtml(campaignSubject||\'Email\')'), 'the document title must be escaped');
  assert.ok(builder.includes('setCampaignHtml(html)'), 'the converted HTML must populate the editable source');
  assert.ok(builder.includes('invalidateCampaignPreview()'), 'converting a message must invalidate any earlier preview');
});

test('campaign editor modes keep code editable and invalidate stale previews on source edits', () => {
  const admin = read('../src/AdminPanel.tsx');
  assert.ok(admin.includes("useState<'ai'|'write'|'code'>('ai')"), 'AI, manual-write and raw-code modes must be explicit');
  assert.ok(admin.includes("setCampaignMode('ai')"));
  assert.ok(admin.includes("setCampaignMode('write')"));
  assert.ok(admin.includes("setCampaignMode('code')"));
  assert.ok(admin.includes('Paste or edit complete HTML email code here'));
  assert.ok(admin.includes('onChange={e=>{setCampaignHtml(e.target.value);invalidateCampaignPreview();}}'), 'editing source code must invalidate the reviewed preview');
  assert.ok(admin.includes('if(campaignDraftRevision.current===draftRevision)setCampaignPreview(data)'), 'a preview may be accepted only if the source has not changed');
  assert.ok(admin.includes('The draft changed while preview was generating. The stale preview was discarded'), 'stale preview results must be explicitly discarded');
});


test('campaign preview-to-send contract binds the exact draft and audience and guards duplicate clicks', () => {
  const panel = read('../src/AdminPanel.tsx');
  assert.ok(panel.includes('campaignPreviewFingerprint'), 'a preview fingerprint must be stored');
  assert.ok(panel.includes('campaignFingerprint(campaignHtml,campaignSubject,recipientMode,recipients)'), 'send must compare the exact draft and audience');
  assert.ok(panel.includes('campaignSendLock.current'), 'a synchronous lock must prevent rapid duplicate send clicks');
  assert.ok(panel.includes('setCampaignPreviewFingerprint(previewFingerprint)'), 'preview must store the fingerprint it reviewed');
  assert.ok(panel.includes('if(currentFingerprint!==campaignPreviewFingerprint)'), 'changed draft or recipients must block sending');
});

test('custom HTML email validation rejects active content and unsafe URL handlers', () => {
  const campaign = read('../worker/src/email/campaign.ts');
  const start = campaign.indexOf('export function composeCustomCampaign(');
  assert.ok(start >= 0, 'custom HTML composer must be present');
  const composer = campaign.slice(start);
  assert.ok(composer.includes('html.length > 100000'), 'custom HTML source must have a hard size limit');
  assert.ok(composer.includes('/<html[\\s>]/i') && composer.includes('/<body[\\s>]/i'), 'only complete HTML documents should be accepted');
  for (const tag of ['script', 'iframe', 'object', 'embed', 'form']) {
    assert.ok(composer.includes('<\\s*' + tag), 'active ' + tag + ' elements must be rejected');
  }
  assert.ok(composer.includes('on[a-z]+\\s*='), 'event-handler attributes with optional whitespace must be rejected');
  assert.ok(composer.includes('(?:javascript|vbscript|data|file|blob)\\s*:'), 'dangerous URL schemes must be rejected');
  assert.ok(composer.includes('expression\\s*\\('), 'legacy CSS execution expressions must be rejected');
  assert.ok(composer.includes('http-equiv'), 'meta refresh redirects must be rejected');
  assert.ok(composer.includes('Email clients block JavaScript'), 'the validation error must explain why active content is blocked');
});

test('custom HTML email preview derives bounded plain text and normalizes subject headers', () => {
  const campaign = read('../worker/src/email/campaign.ts');
  const start = campaign.indexOf('export function composeCustomCampaign(');
  const composer = campaign.slice(start);
  assert.ok(composer.includes('.replace(/[\\r\\n]+/g, " ")'), 'subject CR/LF characters must be flattened to prevent header injection');
  assert.ok(composer.includes('.slice(0,150)'), 'subject length must be bounded');
  assert.ok(campaign.includes('replace(/<style\\b[^>]*>[\\s\\S]*?<\\/style>/gi'), 'CSS must not leak into the plain-text fallback');
  assert.ok(campaign.includes('replace(/<script\\b[^>]*>[\\s\\S]*?<\\/script>/gi'), 'script contents must not leak into the plain-text fallback');
  assert.ok(composer.includes('text.slice(0,20000)'), 'plain-text fallback must be bounded');
  assert.ok(composer.includes('return { subject, html, text:'), 'preview and send must receive the validated HTML and its text fallback');
});


test('custom HTML email rejects entity-obfuscated JavaScript URL schemes', () => {
  const campaign = read('../worker/src/email/campaign.ts');
  const start = campaign.indexOf('function normalizeEmailSecurityMarkup(');
  const end = campaign.indexOf('/** Validates a user-authored email document', start);
  assert.ok(start >= 0 && end > start, 'security markup normalization must run before validation');
  const normalizer = campaign.slice(start, end);
  assert.ok(normalizer.includes('/&#(x[0-9a-f]+|[0-9]+);?/gi'), 'decimal and hexadecimal character references must be decoded');
  assert.ok(normalizer.includes('/&colon;/gi'), 'named colon entities must be decoded');
  assert.ok(normalizer.includes('/&tab;|&newline;/gi'), 'encoded whitespace entities must be normalized');
  const composerStart = campaign.indexOf('export function composeCustomCampaign(');
  const composer = campaign.slice(composerStart);
  assert.ok(composer.includes('normalizeEmailSecurityMarkup(html)'), 'the normalized markup must be validated');
  assert.ok(composer.includes('decodedSecurityMarkup.replace(/[\\u0000-\\u0020]+/g, "")'), 'control characters and whitespace must not split a blocked scheme');
  assert.ok(composer.includes('(?:javascript|vbscript|data|file|blob):/i.test(compactSecurityMarkup)'), 'obfuscated dangerous URL schemes must be rejected after normalization');
});


test("campaign SMTP ambiguous outcomes are never converted into retryable failures", async () => {
  const gmail = readFileSync(new URL("../worker/src/email/gmail.ts", import.meta.url), "utf8");
  const worker = readFileSync(new URL("../worker/src/index.ts", import.meta.url), "utf8");
  assert.match(gmail, /class SmtpDeliveryOutcomeUnknownError extends Error/);
  assert.match(gmail, /await smtp\.command\(message \+ "\\r\\n\.", \[250\]\)/);
  assert.match(gmail, /throw new SmtpDeliveryOutcomeUnknownError\(\)/);
  assert.match(gmail, /try \{ await smtp\.command\("QUIT", \[221\]\); \} catch/);
  assert.match(worker, /result\.reason instanceof SmtpDeliveryOutcomeUnknownError/);
  assert.match(worker, /outcome\.status !== "unknown"/);
  assert.match(worker, /const failed = results\.filter\(\(result\) => result\.status === "failed"\)\.length/);
  assert.match(worker, /unknown, results/);
});


test('campaign retry selection includes only confirmed failed recipients', () => {
  const admin = read('../src/AdminPanel.tsx');
  assert.ok(admin.includes("function getRetryableCampaignRecipients(results:Array<{email:string;status:string}>)"), 'retry selection must be isolated for regression coverage');
  assert.ok(admin.includes("results.filter(result=>result.status==='failed')"), 'only confirmed failed recipients may be retried');
  assert.ok(admin.includes("const failedRecipients=getRetryableCampaignRecipients(campaignResults)"), 'the retry flow must use the guarded recipient selector');
  assert.ok(admin.includes('Previously successful recipients will not be included.'), 'the retry confirmation must explain successful recipients are excluded');
});

test('campaign report presents ambiguous and in-progress delivery states distinctly', () => {
  const admin = read('../src/AdminPanel.tsx');
  const styles = read('../src/styles.css');
  assert.ok(admin.includes('Outcome unknown — check mailbox before any manual retry'), 'unknown SMTP outcomes must not be labelled as ordinary failures');
  assert.ok(admin.includes('Sending — still in progress'), 'active delivery attempts must be distinguishable from stale unknown outcomes');
  assert.ok(admin.includes('campaign-delivery-status-unknown'), 'unknown outcomes must receive their own visual status');
  assert.ok(admin.includes('campaign-delivery-status-sending'), 'sending outcomes must receive their own visual status');
  assert.ok(admin.includes('SMTP acceptance could not be confirmed'), 'unknown outcomes must explain the reason for caution');
  assert.ok(styles.includes('.campaign-delivery-status-unknown') && styles.includes('.campaign-delivery-status-failed'), 'unknown and failed outcomes must have distinct styling');
});


test('campaign visual editor supports safe in-preview selection, drag and rotation before a fresh send preview', () => {
  const admin = read('../src/AdminPanel.tsx');
  const styles = read('../src/styles.css');
  assert.ok(admin.includes('function buildCampaignEditorDocument(html:string)'), 'visual editor document must be built separately from the delivered HTML');
  assert.ok(admin.includes("sandbox={campaignEditorEnabled?'allow-scripts':''}"), 'scripts are enabled only in the isolated visual editor iframe');
  assert.ok(!admin.includes("sandbox='allow-scripts allow-same-origin'"), 'the editor iframe must not combine scripts with same-origin access');
  assert.ok(admin.includes("event.source!==campaignEditorFrame.current?.contentWindow"), 'parent must accept editor messages only from its own iframe');
  assert.ok(admin.includes("event.origin!=='null'"), 'opaque sandbox origin must be checked');
  assert.ok(admin.includes("type:'rg-campaign-editor-set-angle'"), 'rotation controls must update the selected element');
  assert.ok(admin.includes("selected.dataset.rgX=String(moveX+event.clientX-startX)"), 'selected elements must be draggable');
  assert.ok(admin.includes("rotate('+angle+'deg)"), 'rotation must be written into the element transform');
  assert.ok(admin.includes("rg-campaign-editor-set-cursor"), 'the editor must support selectable authoring cursor styles');
  assert.ok(admin.includes("['crosshair','grab','pointer','move','default']"), 'cursor choices must be allowlisted');
  assert.ok(admin.includes('setCampaignPreview(null);setCampaignPreviewFingerprint(\'\')'), 'visual edits must invalidate the reviewed preview before sending');
  assert.ok(admin.includes('Visual edits saved to your HTML draft. Generate a fresh server preview before sending.'), 'the editor must tell the admin to regenerate a validated preview');
  assert.ok(styles.includes('.campaign-visual-tools'), 'visual editor controls must have responsive styling');
});
