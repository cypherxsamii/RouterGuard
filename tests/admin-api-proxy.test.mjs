import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/[[path]].ts';

test('Pages API proxy buffers and forwards authenticated campaign preview POST bodies', async () => {
  const originalFetch = globalThis.fetch;
  const payload = JSON.stringify({
    message: 'A polished RouterGuard offer.',
    subject: 'A special offer',
    design: { badgeAngle: -45, badgeSize: 12, badgePosition: 'right' }
  });
  let upstreamUrl = '';
  let upstreamBody = '';
  let forwardedCookie = '';
  let forwardedOrigin = '';

  globalThis.fetch = async (request, options) => {
    upstreamUrl = request.url;
    upstreamBody = await request.text();
    forwardedCookie = request.headers.get('cookie') ?? '';
    forwardedOrigin = request.headers.get('origin') ?? '';
    assert.equal(options?.cache, 'no-store');
    return Response.json({ subject: 'A special offer', html: '<html></html>', text: 'Preview' });
  };

  try {
    const request = new Request('https://router-guard-admin.pages.dev/api/admin/email/campaign/preview', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: 'session=admin-session',
        origin: 'https://router-guard-admin.pages.dev'
      },
      body: payload
    });
    const response = await onRequest({ request, waitUntil() {} });
    assert.equal(response.status, 200);
    assert.equal(upstreamUrl, 'https://routerguard.noreplylumichatai.workers.dev/api/admin/email/campaign/preview');
    assert.equal(upstreamBody, payload);
    assert.equal(forwardedCookie, 'session=admin-session');
    assert.equal(forwardedOrigin, 'https://router-guard-admin.pages.dev');
    assert.equal((await response.json()).subject, 'A special offer');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
