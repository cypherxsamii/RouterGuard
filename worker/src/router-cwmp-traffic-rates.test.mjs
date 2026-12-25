import test from "node:test";
import assert from "node:assert/strict";
import { calculateTr181TrafficRates } from "./router-cwmp-traffic-rates.mjs";

const snapshot = (bytesReceived, bytesSent) => ({
  reportedCount: 1,
  returnedCount: 1,
  truncated: false,
  interfaces: [{
    index: 1, name: "wan", status: "Up",
    bytesReceived, bytesSent, packetsReceived: "10", packetsSent: "20"
  }]
});

test("derives exact integer byte-per-second rates from two cumulative snapshots", () => {
  const result = calculateTr181TrafficRates(snapshot("3000", "7000"), snapshot("1000", "3000"), 2000);
  assert.equal(result.interfaces[0].rxBytesPerSecond, "1000");
  assert.equal(result.interfaces[0].txBytesPerSecond, "2000");
  assert.equal(result.interfaces[0].rateStatus, "available");
  assert.equal(result.sampleIntervalMs, 2000);
});

test("does not infer a rate from a baseline, invalid interval, missing counter or reset", () => {
  assert.equal(calculateTr181TrafficRates(snapshot("100", "100"), null, 5000).interfaces[0].rateStatus, "baseline");
  assert.equal(calculateTr181TrafficRates(snapshot("100", "100"), snapshot("0", "0"), 500).interfaces[0].rateStatus, "baseline");
  assert.equal(calculateTr181TrafficRates(snapshot("100", "100"), snapshot("0", "0"), 5000000).interfaces[0].rateStatus, "baseline");
  assert.equal(calculateTr181TrafficRates(snapshot(null, "100"), snapshot("0", "0"), 5000).interfaces[0].rateStatus, "incomplete");
  assert.equal(calculateTr181TrafficRates(snapshot("10", "100"), snapshot("20", "50"), 5000).interfaces[0].rateStatus, "counter_reset");
  const renamed = snapshot("200", "200");
  renamed.interfaces[0].name = "wan-renumbered";
  assert.equal(calculateTr181TrafficRates(renamed, snapshot("100", "100"), 5000).interfaces[0].rateStatus, "baseline");
});

test("rate arithmetic preserves counters beyond JavaScript safe integer precision", () => {
  const result = calculateTr181TrafficRates(
    snapshot("9007199254741993", "9007199254741993"),
    snapshot("9007199254740993", "9007199254740993"),
    1000
  );
  assert.equal(result.interfaces[0].rxBytesPerSecond, "1000");
  assert.equal(result.interfaces[0].txBytesPerSecond, "1000");
});
