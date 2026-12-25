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


test("does not derive rates for malformed or duplicate current interface indexes", () => {
  const previous = snapshot("100", "200");
  const duplicate = snapshot("300", "400");
  duplicate.interfaces.push({ ...duplicate.interfaces[0], bytesReceived: "500", bytesSent: "600" });
  const duplicateResult = calculateTr181TrafficRates(duplicate, previous, 1000);
  assert.equal(duplicateResult.interfaces[0].rateStatus, "incomplete");
  assert.equal(duplicateResult.interfaces[1].rateStatus, "incomplete");
  assert.equal(duplicateResult.interfaces[0].rxBytesPerSecond, null);
  assert.equal(duplicateResult.interfaces[1].rxBytesPerSecond, null);
  assert.equal(duplicateResult.interfaces[0].txBytesPerSecond, null);
  assert.equal(duplicateResult.interfaces[1].txBytesPerSecond, null);

  const malformed = { interfaces: [null, { name: "missing-index", bytesReceived: "300", bytesSent: "400" }] };
  const malformedResult = calculateTr181TrafficRates(malformed, previous, 1000);
  assert.equal(malformedResult.interfaces[0].rateStatus, "incomplete");
  assert.equal(malformedResult.interfaces[1].rateStatus, "incomplete");
});

test("does not derive rates when the previous snapshot has duplicate or malformed interface rows", () => {
  const current = snapshot("300", "500");
  const previous = snapshot("100", "200");
  previous.interfaces.push({ ...previous.interfaces[0], bytesReceived: "250", bytesSent: "350" });
  const duplicateResult = calculateTr181TrafficRates(current, previous, 1000);
  assert.equal(duplicateResult.interfaces[0].rateStatus, "incomplete");
  assert.equal(duplicateResult.interfaces[0].rxBytesPerSecond, null);
  assert.equal(duplicateResult.interfaces[0].txBytesPerSecond, null);

  const malformedPrevious = { interfaces: [null, [], { index: 1, bytesReceived: "100", bytesSent: "200" }] };
  const malformedResult = calculateTr181TrafficRates(current, malformedPrevious, 1000);
  assert.equal(malformedResult.interfaces[0].rateStatus, "incomplete");
  assert.equal(malformedResult.interfaces[0].rxBytesPerSecond, null);
  assert.equal(malformedResult.interfaces[0].txBytesPerSecond, null);
});


test("does not attribute rates when interface names are duplicated in either snapshot", () => {
  const currentDuplicate = snapshot("300", "500");
  currentDuplicate.interfaces.push({ ...currentDuplicate.interfaces[0], index: 2, bytesReceived: "400", bytesSent: "600" });
  const previous = snapshot("100", "200");
  const currentResult = calculateTr181TrafficRates(currentDuplicate, previous, 1000);
  assert.deepEqual(currentResult.interfaces.map(item => item.rateStatus), ["incomplete", "incomplete"]);
  assert.deepEqual(currentResult.interfaces.map(item => item.rxBytesPerSecond), [null, null]);
  assert.deepEqual(currentResult.interfaces.map(item => item.txBytesPerSecond), [null, null]);

  const current = snapshot("300", "500");
  const previousDuplicate = snapshot("100", "200");
  previousDuplicate.interfaces.push({ ...previousDuplicate.interfaces[0], index: 2, bytesReceived: "150", bytesSent: "250" });
  const previousResult = calculateTr181TrafficRates(current, previousDuplicate, 1000);
  assert.equal(previousResult.interfaces[0].rateStatus, "incomplete");
  assert.equal(previousResult.interfaces[0].rxBytesPerSecond, null);
  assert.equal(previousResult.interfaces[0].txBytesPerSecond, null);
});

test("does not attribute rates when either snapshot lacks a stable interface name", () => {
  const currentMissing = snapshot("300", "500");
  currentMissing.interfaces[0].name = "";
  const previousNamed = snapshot("100", "200");
  const currentMissingResult = calculateTr181TrafficRates(currentMissing, previousNamed, 1000);
  assert.equal(currentMissingResult.interfaces[0].rateStatus, "incomplete");
  assert.equal(currentMissingResult.interfaces[0].rxBytesPerSecond, null);
  assert.equal(currentMissingResult.interfaces[0].txBytesPerSecond, null);

  const currentNamed = snapshot("300", "500");
  const previousMissing = snapshot("100", "200");
  previousMissing.interfaces[0].name = "";
  const previousMissingResult = calculateTr181TrafficRates(currentNamed, previousMissing, 1000);
  assert.equal(previousMissingResult.interfaces[0].rateStatus, "incomplete");
  assert.equal(previousMissingResult.interfaces[0].rxBytesPerSecond, null);
  assert.equal(previousMissingResult.interfaces[0].txBytesPerSecond, null);

  const currentWhitespace = snapshot("300", "500");
  currentWhitespace.interfaces[0].name = "   ";
  const whitespaceCurrentResult = calculateTr181TrafficRates(currentWhitespace, currentNamed, 1000);
  assert.equal(whitespaceCurrentResult.interfaces[0].rateStatus, "incomplete");
  assert.equal(whitespaceCurrentResult.interfaces[0].rxBytesPerSecond, null);
  assert.equal(whitespaceCurrentResult.interfaces[0].txBytesPerSecond, null);

  const previousWhitespace = snapshot("100", "200");
  previousWhitespace.interfaces[0].name = "  ";
  const whitespacePreviousResult = calculateTr181TrafficRates(currentNamed, previousWhitespace, 1000);
  assert.equal(whitespacePreviousResult.interfaces[0].rateStatus, "incomplete");
  assert.equal(whitespacePreviousResult.interfaces[0].rxBytesPerSecond, null);
  assert.equal(whitespacePreviousResult.interfaces[0].txBytesPerSecond, null);

  const paddedPrevious = snapshot("100", "200");
  paddedPrevious.interfaces[0].name = " wan ";
  const trimmedMatchResult = calculateTr181TrafficRates(currentNamed, paddedPrevious, 1000);
  assert.equal(trimmedMatchResult.interfaces[0].rateStatus, "available");
});


test("accepts the maximum uint64 counter without losing exact rate arithmetic", () => {
  const result = calculateTr181TrafficRates(
    snapshot("18446744073709551615", "18446744073709551615"),
    snapshot("18446744073709550615", "18446744073709550615"),
    1000
  );
  assert.equal(result.interfaces[0].rxBytesPerSecond, "1000");
  assert.equal(result.interfaces[0].txBytesPerSecond, "1000");
  assert.equal(result.interfaces[0].rateStatus, "available");
});

test("rejects counters above uint64 and malformed decimal counter strings", () => {
  for (const invalid of [
    "18446744073709551616",
    "99999999999999999999",
    "-1",
    "1.5",
    " 100",
    "100 "
  ]) {
    const result = calculateTr181TrafficRates(
      snapshot(invalid, "200"),
      snapshot("100", "100"),
      1000
    );
    assert.equal(result.interfaces[0].rateStatus, "incomplete", invalid);
    assert.equal(result.interfaces[0].rxBytesPerSecond, null, invalid);
    assert.equal(result.interfaces[0].txBytesPerSecond, null, invalid);
  }
});

test("accepts exact minimum and maximum rate intervals and rejects fractional intervals", () => {
  const current = snapshot("2000", "3000");
  const previous = snapshot("1000", "1000");
  assert.equal(calculateTr181TrafficRates(current, previous, 1000).interfaces[0].rateStatus, "available");
  assert.equal(calculateTr181TrafficRates(current, previous, 3600000).interfaces[0].rateStatus, "available");
  const fractional = calculateTr181TrafficRates(current, previous, 1000.5);
  assert.equal(fractional.sampleIntervalMs, null);
  assert.equal(fractional.interfaces[0].rateStatus, "baseline");
  assert.equal(fractional.interfaces[0].rxBytesPerSecond, null);
});
