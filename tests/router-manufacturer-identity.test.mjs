import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRouterManufacturer,
  routerManufacturerMatches,
  deviceInfoManufacturerMatches
} from '../worker/src/router-manufacturer-identity.mjs';

test('normalizes punctuation and case without losing vendor identity', () => {
  assert.equal(normalizeRouterManufacturer('Huawei Technologies Co., Ltd.'), 'huaweitechnologiescoltd');
  assert.equal(routerManufacturerMatches('Huawei', 'Huawei Technologies Co., Ltd.'), true);
  assert.equal(routerManufacturerMatches('CISCO', 'Cisco Systems, Inc.'), true);
});

test('manufacturer aliases require a meaningful prefix and never match empty values', () => {
  assert.equal(routerManufacturerMatches('Hua', 'Huawei Technologies'), false);
  assert.equal(routerManufacturerMatches('', 'Huawei'), false);
  assert.equal(routerManufacturerMatches('Huawei', ''), false);
  assert.equal(routerManufacturerMatches('ZTE', 'Huawei Technologies'), false);
});

test('DeviceInfo manufacturer must agree with authenticated Inform identity', () => {
  assert.equal(deviceInfoManufacturerMatches('Huawei Technologies Co., Ltd.', 'HUAWEI TECHNOLOGIES CO LTD'), true);
  assert.equal(deviceInfoManufacturerMatches('Huawei', 'Huawei Technologies'), false);
  assert.equal(deviceInfoManufacturerMatches('Huawei', 'ZTE'), false);
  assert.equal(deviceInfoManufacturerMatches(null, 'Huawei'), false);
});
