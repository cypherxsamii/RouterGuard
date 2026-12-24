import test from "node:test";
import assert from "node:assert/strict";
import { buildTr181HostParameterPaths, normalizeTr181HostInventory } from "./router-cwmp-hosts.mjs";

test("TR-181 host query is bounded and requests only read-only host fields", () => {
  assert.deepEqual(buildTr181HostParameterPaths(0), ["Device.Hosts.HostNumberOfEntries"]);
  const paths = buildTr181HostParameterPaths(2);
  assert.equal(paths.length, 11);
  assert.ok(paths.includes("Device.Hosts.Host.1.MACAddress"));
  assert.ok(paths.includes("Device.Hosts.Host.2.Active"));
  assert.ok(paths.every((path) => !/Password|Key|Secret|Enable|Control|Config/i.test(path)));
  assert.equal(buildTr181HostParameterPaths(1000).length, 321);
  assert.throws(() => buildTr181HostParameterPaths(-1), /invalid_cwmp_host_count/);
  assert.throws(() => buildTr181HostParameterPaths(1, 65), /invalid_cwmp_host_count/);
});

test("TR-181 inventory normalizes addresses and minimizes device fields", () => {
  const result = normalizeTr181HostInventory({
    "Device.Hosts.HostNumberOfEntries": "2",
    "Device.Hosts.Host.1.MACAddress": "AA-BB-CC-DD-EE-01",
    "Device.Hosts.Host.1.IPAddress": "192.168.1.10",
    "Device.Hosts.Host.1.HostName": " laptop ",
    "Device.Hosts.Host.1.Active": "1",
    "Device.Hosts.Host.1.InterfaceType": "WiFi",
    "Device.Hosts.Host.2.MACAddress": "aa:bb:cc:dd:ee:02",
    "Device.Hosts.Host.2.IPAddress": "2001:db8::2",
    "Device.Hosts.Host.2.Active": "0",
    "Device.Hosts.Host.2.HostName": "phone"
  });
  assert.deepEqual(result, {
    reportedCount: 2,
    returnedCount: 2,
    truncated: false,
    hosts: [
      { macAddress: "aa:bb:cc:dd:ee:01", ipAddress: "192.168.1.10", hostName: "laptop", active: true, interfaceType: "WiFi" },
      { macAddress: "aa:bb:cc:dd:ee:02", ipAddress: "2001:db8::2", hostName: "phone", active: false, interfaceType: "" }
    ]
  });
});

test("invalid, duplicate and incomplete host rows are omitted", () => {
  const result = normalizeTr181HostInventory({
    "Device.Hosts.HostNumberOfEntries": "3",
    "Device.Hosts.Host.1.MACAddress": "00:00:00:00:00:00",
    "Device.Hosts.Host.1.IPAddress": "192.168.1.1",
    "Device.Hosts.Host.2.MACAddress": "aa:bb:cc:dd:ee:ff",
    "Device.Hosts.Host.2.IPAddress": "999.1.1.1",
    "Device.Hosts.Host.3.MACAddress": "aa:bb:cc:dd:ee:ff",
    "Device.Hosts.Host.3.IPAddress": "10.0.0.2"
  });
  assert.equal(result.returnedCount, 1);
  assert.equal(result.hosts[0].ipAddress, "10.0.0.2");
});

test("inventory caps rows and rejects malformed counts", () => {
  const values = { "Device.Hosts.HostNumberOfEntries": "70" };
  const result = normalizeTr181HostInventory(values, 2);
  assert.equal(result.reportedCount, 70);
  assert.equal(result.truncated, true);
  assert.equal(result.returnedCount, 0);
  assert.throws(() => normalizeTr181HostInventory({}), /cwmp_host_count_missing/);
  assert.throws(() => normalizeTr181HostInventory({ "Device.Hosts.HostNumberOfEntries": "999999" }), /cwmp_host_count_missing|cwmp_host_count_invalid/);
});
