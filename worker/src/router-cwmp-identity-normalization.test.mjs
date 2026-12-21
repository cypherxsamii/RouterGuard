import test from "node:test";
import assert from "node:assert/strict";
import { matchesCwmpIdentity } from "./router-cwmp.mjs";

test("accepts a sufficiently long manufacturer prefix reported by firmware", () => {
  assert.equal(matchesCwmpIdentity({
    manufacturer: "Huawei Technologies",
    productClass: "HG8546M"
  }, {
    manufacturer: "Huawei",
    productClass: "HG8546M"
  }), true);
});

test("does not accept an ambiguous short manufacturer prefix", () => {
  assert.equal(matchesCwmpIdentity({
    manufacturer: "Hua",
    productClass: "HG8546M"
  }, {
    manufacturer: "Huawei",
    productClass: "HG8546M"
  }), false);
});

test("normalizes case and punctuation in an enrolled serial number", () => {
  assert.equal(matchesCwmpIdentity({
    manufacturer: "Huawei",
    productClass: "HG8546M",
    serialNumber: "AB-C 123"
  }, {
    manufacturer: "Huawei",
    productClass: "HG8546M",
    serialNumber: "abc123"
  }), true);
});

test("rejects an empty or absent actual identity", () => {
  assert.equal(matchesCwmpIdentity({
    manufacturer: "Huawei",
    productClass: "HG8546M"
  }, null), false);
  assert.equal(matchesCwmpIdentity({
    manufacturer: "Huawei",
    productClass: "HG8546M"
  }, {}), false);
});
