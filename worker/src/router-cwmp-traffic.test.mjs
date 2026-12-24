import test from "node:test";
import assert from "node:assert/strict";
import { buildTr181TrafficCounterPaths, normalizeTr181TrafficCounters } from "./router-cwmp-traffic.mjs";

test("TR-181 traffic query is bounded and contains only read-only interface statistics", () => {
  assert.deepEqual(buildTr181TrafficCounterPaths(0), ["Device.Ethernet.InterfaceNumberOfEntries"]);
  const paths = buildTr181TrafficCounterPaths(2);
  assert.equal(paths.length, 13);
  assert.ok(paths.includes("Device.Ethernet.Interface.1.Stats.BytesReceived"));
  assert.ok(paths.includes("Device.Ethernet.Interface.2.Stats.PacketsSent"));
  assert.ok(paths.every(path => !/Password|Secret|Enable|Control|Config|SetParameter/i.test(path)));
  assert.equal(buildTr181TrafficCounterPaths(1000).length, 97);
  assert.throws(() => buildTr181TrafficCounterPaths(-1), /invalid_cwmp_traffic_interface_count/);
  assert.throws(() => buildTr181TrafficCounterPaths(1, 17), /invalid_cwmp_traffic_interface_count/);
});

test("traffic normalization preserves exact 64-bit counters without unsafe Number conversion", () => {
  const result = normalizeTr181TrafficCounters({
    "Device.Ethernet.InterfaceNumberOfEntries": "2",
    "Device.Ethernet.Interface.1.Name": " eth0 ",
    "Device.Ethernet.Interface.1.Status": "Up",
    "Device.Ethernet.Interface.1.Stats.BytesSent": "18446744073709551615",
    "Device.Ethernet.Interface.1.Stats.BytesReceived": "9876543210123",
    "Device.Ethernet.Interface.1.Stats.PacketsSent": "123",
    "Device.Ethernet.Interface.1.Stats.PacketsReceived": "456",
    "Device.Ethernet.Interface.2.Name": "wan",
    "Device.Ethernet.Interface.2.Status": "Down",
    "Device.Ethernet.Interface.2.Stats.BytesSent": "not-a-counter"
  });
  assert.deepEqual(result, {
    reportedCount: 2,
    returnedCount: 2,
    truncated: false,
    interfaces: [
      { index: 1, name: "eth0", status: "Up", bytesSent: "18446744073709551615", bytesReceived: "9876543210123", packetsSent: "123", packetsReceived: "456" },
      { index: 2, name: "wan", status: "Down", bytesSent: null, bytesReceived: null, packetsSent: null, packetsReceived: null }
    ]
  });
});

test("invalid interface names and statuses are minimized and unsafe counters rejected", () => {
  const result = normalizeTr181TrafficCounters({
    "Device.Ethernet.InterfaceNumberOfEntries": "1",
    "Device.Ethernet.Interface.1.Name": "wan\nInjected",
    "Device.Ethernet.Interface.1.Status": "<script>",
    "Device.Ethernet.Interface.1.Stats.BytesSent": "18446744073709551616",
    "Device.Ethernet.Interface.1.Stats.BytesReceived": "-1",
    "Device.Ethernet.Interface.1.Stats.PacketsSent": "1.5",
    "Device.Ethernet.Interface.1.Stats.PacketsReceived": "0007"
  });
  assert.deepEqual(result.interfaces, [
    { index: 1, name: "", status: "Unknown", bytesSent: null, bytesReceived: null, packetsSent: null, packetsReceived: "7" }
  ]);
});

test("traffic normalization caps interfaces and rejects malformed counts", () => {
  const values = { "Device.Ethernet.InterfaceNumberOfEntries": "20" };
  const result = normalizeTr181TrafficCounters(values, 2);
  assert.equal(result.reportedCount, 20);
  assert.equal(result.truncated, true);
  assert.equal(result.returnedCount, 0);
  assert.throws(() => normalizeTr181TrafficCounters({}), /cwmp_traffic_interface_count_missing/);
  assert.throws(() => normalizeTr181TrafficCounters({ "Device.Ethernet.InterfaceNumberOfEntries": "999999" }), /cwmp_traffic_interface_count_missing/);
});
