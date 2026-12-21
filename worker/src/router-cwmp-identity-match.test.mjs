import test from "node:test";
import assert from "node:assert/strict";
import { matchesCwmpIdentity } from "./router-cwmp.mjs";

const expected = {
  manufacturer: "Huawei Technologies",
  productClass: "HG8546M",
  serialNumber: "ABC-12345"
};

test("matches manufacturer and product class despite case and punctuation differences", () => {
  assert.equal(matchesCwmpIdentity(expected, {
    manufacturer: "HUAWEI Technologies",
    productClass: "hg 8546m",
    serialNumber: "ABC-12345"
  }), true);
});

test("rejects a different product class", () => {
  assert.equal(matchesCwmpIdentity(expected, {
    manufacturer: "Huawei Technologies",
    productClass: "HG8546",
    serialNumber: "ABC-12345"
  }), false);
});

test("rejects a different serial number when one is enrolled", () => {
  assert.equal(matchesCwmpIdentity(expected, {
    manufacturer: "Huawei Technologies",
    productClass: "HG8546M",
    serialNumber: "OTHER-999"
  }), false);
});

test("allows serial number omission only when enrollment has no expected serial", () => {
  assert.equal(matchesCwmpIdentity({
    manufacturer: "Huawei",
    productClass: "HG8546M"
  }, {
    manufacturer: "Huawei",
    productClass: "HG8546M",
    serialNumber: "DEVICE-1"
  }), true);
});

test("rejects missing manufacturer or product class", () => {
  assert.equal(matchesCwmpIdentity(expected, {
    productClass: "HG8546M",
    serialNumber: "ABC-12345"
  }), false);
  assert.equal(matchesCwmpIdentity(expected, {
    manufacturer: "Huawei Technologies",
    serialNumber: "ABC-12345"
  }), false);
});
