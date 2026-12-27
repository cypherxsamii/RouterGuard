import { test, expect } from '@playwright/test';

const profile = {
  id: 'huawei-profile-12345678',
  gateway: '192.168.100.1',
  manufacturer: 'Huawei',
  model: 'HG8546M',
  firmware: 'V5R020C00S255',
};
const secondProfile = { ...profile, id: 'huawei-profile-87654321', gateway: '192.168.100.2' };

async function prepareWorkspace(page: import('@playwright/test').Page, twoFactorEnabled: boolean, integrations = [{ id: 'huawei-hg8546m', manufacturer: 'Huawei', models: ['HG8546M'], managementChannels: [{ protocol: 'cwmp_tr069', mode: 'device_initiated', state: 'candidate' }] }]) {
  await page.addInitScript((savedProfiles) => {
    localStorage.setItem('routerguard-router-profiles', JSON.stringify(savedProfiles));
  }, [profile, secondProfile]);
  await page.route('**/mock-api/api/auth/get-session', async route => {
    await route.fulfill({
      status: 200,
      json: {
        session: { id: 'cwmp-session', expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
        user: { id: 'cwmp-user', name: 'CWMP Test', email: 'cwmp@example.test', emailVerified: true, twoFactorEnabled },
      },
    });
  });
  await page.route('**/mock-api/api/router-integrations', async route => {
    await route.fulfill({ status: 200, json: { integrations } });
  });
  await page.route('**/mock-api/api/account/entitlement', async route => {
    await route.fulfill({ status: 200, json: { plan: 'basic', maxRouters: 1 } });
  });
  await page.route('**/mock-api/api/network/context', async route => {
    await route.fulfill({ status: 200, json: { publicIp: null, asn: null, asOrganization: null, city: null, region: null, country: null } });
  });
  
}

test('unverified wildcard vendor placeholders do not expose CWMP enrollment', async ({ page }) => {
  await prepareWorkspace(page, true, [{
    id: 'huawei-family',
    manufacturer: 'Huawei',
    models: ['*'],
    managementChannels: [],
  }]);
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();
  await expect(page.getByText('Customer-side secure router connection (TR-069)')).toHaveCount(0);
});

test('Huawei HG8546M CWMP enrollment is available from the router overview and reveals one-time credentials', async ({ page }) => {
  let enrollmentBody: Record<string, unknown> | null = null;
  let activeEnrollment: Record<string, unknown> | null = null;
  let revokeRequests = 0;
  await prepareWorkspace(page, true);
  await page.route('**/mock-api/api/router/cwmp/enrollments', async route => {
    if (route.request().method() === 'POST') {
      enrollmentBody = route.request().postDataJSON() as Record<string, unknown>;
      activeEnrollment = { id: 'cwmp-enrollment-12345678', routerProfileId: profile.id, manufacturer: 'Huawei', productClass: 'HG8546M', expectedSerialNumber: 'HWTC12345678', observedManufacturer: null, observedProductClass: null, serialNumber: null, status: 'pending', lastInformAt: null, informCount: 0, expiresAt: '2027-03-24T00:00:00.000Z', deviceInfoJson: null, deviceInfoUpdatedAt: null, rpcState: 'queued', rpcProfile: 'igd', rpcStartedAt: new Date().toISOString() };
      await route.fulfill({
        status: 201,
        json: {
          enrollment: { id: 'cwmp-enrollment-12345678', expiresAt: '2027-03-24T00:00:00.000Z' },
          connection: {
            acsUrl: 'https://routerguard.example.test/api/router/cwmp/acs',
            username: 'rgcwmp_test12345678901234567890',
            password: 'one-time-secret-test-value',
            expiresAt: '2027-03-24T00:00:00.000Z',
          },
        },
      });
      return;
    }
    await route.fulfill({ status: 200, json: { enrollments: activeEnrollment ? [activeEnrollment] : [] } });
  });
  await page.route('**/mock-api/api/router/cwmp/enrollments/revoke', async route => {
    revokeRequests += 1;
    if (activeEnrollment) activeEnrollment.status = 'revoked';
    await route.fulfill({ status: 200, json: { revoked: true, enrollmentId: 'cwmp-enrollment-12345678' } });
  });
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();
  await expect(page.getByText('Customer-side secure router connection (TR-069)')).toBeVisible();

  await page.getByLabel('Router serial number (required for exact device binding)').fill('HWTC12345678');
  const generateCredentials = page.getByRole('button', { name: 'Generate RouterGuard ACS credentials' });
  await expect(generateCredentials).toBeDisabled();
  await page.getByRole('checkbox', { name: /I administer this router and am authorized/ }).check();
  await expect(generateCredentials).toBeDisabled();
  await page.getByRole('checkbox', { name: /the ACS URL field is editable and this section is under my control/ }).check();
  await expect(generateCredentials).toBeEnabled();
  await generateCredentials.click();
  await expect(page.getByText('Unique RouterGuard credentials — copy now')).toBeVisible();
  await expect(page.locator('input[readonly][value="one-time-secret-test-value"]')).toBeVisible();
  expect(enrollmentBody).toMatchObject({
    routerProfileId: profile.id,
    integrationId: 'huawei-hg8546m',
    manufacturer: 'Huawei',
    model: 'HG8546M',
    serialNumber: 'HWTC12345678',
    ownerConfirmed: true,
  });
  expect(await page.evaluate(() => localStorage.getItem('routerguard-router-profiles'))).not.toContain('one-time-secret-test-value');
  await page.getByLabel('Select saved router profile').selectOption(secondProfile.id);
  await expect(page.locator('input[readonly][value="one-time-secret-test-value"]')).toHaveCount(0);
  await expect(page.getByLabel('Router serial number (required for exact device binding)')).toHaveValue('');
  await page.getByLabel('Select saved router profile').selectOption(profile.id);
  await expect(page.getByText('Waiting for the router to contact RouterGuard')).toBeVisible();
  await expect(page.locator('input[readonly][value="one-time-secret-test-value"]')).toHaveCount(0);
  page.on('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Revoke' }).click();
  await expect(page.getByText('The selected RouterGuard ACS credential was revoked.')).toBeVisible();
  await expect(page.getByText('Unique RouterGuard credentials — copy now')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Generate RouterGuard ACS credentials' })).toBeVisible();
  expect(revokeRequests).toBe(1);
});

test('CWMP enrollment credentials are gated behind authenticator-based MFA', async ({ page }) => {
  let enrollmentRequests = 0;
  await prepareWorkspace(page, false);
  await page.route('**/mock-api/api/router/cwmp/enrollments', async route => {
    enrollmentRequests += 1;
    await route.fulfill({ status: 403, json: { error: 'MFA required' } });
  });
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();
  await expect(page.getByText('Customer-side secure router connection (TR-069)')).toBeVisible();
  await expect(page.getByText('Enable authenticator-based two-factor authentication in Settings before creating or viewing CWMP enrollment credentials.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate RouterGuard ACS credentials' })).toHaveCount(0);
  await expect(page.getByLabel('Router serial number (required for exact device binding)')).toHaveCount(0);
  expect(enrollmentRequests).toBe(0);
});

test('CWMP enrollment status API failures are visible to the user', async ({ page }) => {
  await prepareWorkspace(page, true);
  await page.route('**/mock-api/api/router/cwmp/enrollments', async route => {
    await route.fulfill({ status: 503, json: { error: 'CWMP enrollment is not enabled until the reviewed database migration is applied.' } });
  });
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();
  await expect(page.getByText('CWMP enrollment is not enabled until the reviewed database migration is applied.')).toBeVisible();
  await expect(page.getByText('Customer-side secure router connection (TR-069)')).toBeVisible();
});

test('router overview distinguishes fresh authenticated DeviceInfo from ownership and control authorization', async ({ page }) => {
  await prepareWorkspace(page, true);
  await page.route('**/mock-api/api/router/cwmp/enrollments', async route => {
    await route.fulfill({
      status: 200,
      json: {
        enrollments: [{
          id: 'cwmp-enrollment-evidence-1234',
          routerProfileId: profile.id,
          manufacturer: 'Huawei',
          productClass: 'HG8546M',
          expectedSerialNumber: 'HWTC12345678',
          observedManufacturer: 'Huawei',
          observedProductClass: 'HG8546M',
          serialNumber: 'HWTC12345678',
          status: 'connected',
          lastInformAt: '2026-12-24T16:00:00.000Z',
          informCount: 7,
          expiresAt: '2027-03-24T00:00:00.000Z',
          deviceInfoJson: JSON.stringify({
            manufacturer: 'Huawei',
            model: 'HG8546M',
            hardwareVersion: '180F.A',
            softwareVersion: 'V5R020C00S255',
            uptime: '86400',
          }),
          deviceInfoUpdatedAt: '2026-12-24T16:00:00.000Z',
          connectedHostsJson: JSON.stringify({
            reportedCount: 1,
            returnedCount: 1,
            truncated: false,
            hosts: [{ macAddress: '02:aa:bb:cc:dd:ee', ipAddress: '192.168.1.20', hostName: 'Test device', active: true, interfaceType: 'WiFi' }],
          }),
          connectedHostsUpdatedAt: '2026-12-24T16:00:00.000Z',
          connectedHostsStatus: 'available',
          rpcState: 'idle',
          rpcProfile: 'igd',
          rpcStartedAt: null,
          evidence: {
            channelStatus: 'authenticated_fresh',
            identityEvidence: 'router_reported_identity_authenticated',
            observedAt: '2026-12-24T16:00:00.000Z',
            deviceInfoComplete: true,
            reasons: [],
            routerOwnership: 'not_verified',
            routerControlAuthorized: false,
          },
        }],
      },
    });
  });
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();
  await expect(page.getByText('Fresh authenticated evidence')).toBeVisible();
  await expect(page.getByText('Identity evidence: Router-reported identity authenticated')).toBeVisible();
  await expect(page.getByText('Router ownership: Not verified', { exact: true })).toBeVisible();
  await expect(page.getByText('Router control: Not authorized')).toBeVisible();
  await expect(page.getByText('Read-only DeviceInfo complete: Yes')).toBeVisible();
  await expect(page.getByText('Authenticated contact count: 7')).toBeVisible();
  await expect(page.getByText('hardwareVersion: 180F.A')).toBeVisible();
  await expect(page.getByText('softwareVersion: V5R020C00S255')).toBeVisible();
  await expect(page.getByText(/Inventory is read-only and best-effort, capped at 64 entries/)).toBeVisible();
  await expect(page.getByText(/router-reported snapshot from the last authenticated CWMP response, not a live feed/i)).toBeVisible();
  await expect(page.getByText(/rates, packet inspection, traffic shaping and blocking controls are not enabled/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate RouterGuard ACS credentials' })).toHaveCount(0);
});

test('CWMP status warning clears after a later successful refresh', async ({ page }) => {
  let statusRequests = 0;
  await prepareWorkspace(page, true);
  await page.route('**/mock-api/api/router/cwmp/enrollments', async route => {
    statusRequests += 1;
    if (statusRequests === 1) {
      await route.fulfill({ status: 503, json: { error: 'Temporary CWMP status outage.' } });
      return;
    }
    await route.fulfill({ status: 200, json: { enrollments: [] } });
  });
  await page.goto('/app');
  await expect(page.getByRole('alert')).toHaveText('Temporary CWMP status outage.');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(statusRequests).toBe(2);
});
