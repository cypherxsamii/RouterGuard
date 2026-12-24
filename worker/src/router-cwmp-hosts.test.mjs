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
    "Device.Hosts.Host.2.IPAddress": "2001:4860::2",
    "Device.Hosts.Host.2.Active": "0",
    "Device.Hosts.Host.2.HostName": "phone"
  });
  assert.deepEqual(result, {
    reportedCount: 2,
    returnedCount: 2,
    truncated: false,
    hosts: [
      { macAddress: "aa:bb:cc:dd:ee:01", ipAddress: "192.168.1.10", hostName: "laptop", active: true, interfaceType: "WiFi" },
      { macAddress: "aa:bb:cc:dd:ee:02", ipAddress: "2001:4860::2", hostName: "phone", active: false, interfaceType: "" }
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
  // The first valid MAC is retained even though its IP is invalid; the
  // duplicate MAC row is then discarded rather than replacing that identity.
  assert.equal(result.hosts[0].macAddress, "aa:bb:cc:dd:ee:ff");
  assert.equal(result.hosts[0].ipAddress, "");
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


test("TR-098 IGD inventory uses only LANDevice.1 and normalizes bounded host fields", () => {
  const paths = buildTr181HostParameterPaths(1, 64, "igd");
  assert.deepEqual(paths, [
    "InternetGatewayDevice.LANDevice.1.Hosts.HostNumberOfEntries",
    "InternetGatewayDevice.LANDevice.1.Hosts.Host.1.HostName",
    "InternetGatewayDevice.LANDevice.1.Hosts.Host.1.IPAddress",
    "InternetGatewayDevice.LANDevice.1.Hosts.Host.1.MACAddress",
    "InternetGatewayDevice.LANDevice.1.Hosts.Host.1.Active",
    "InternetGatewayDevice.LANDevice.1.Hosts.Host.1.InterfaceType"
  ]);
  const result = normalizeTr181HostInventory({
    "InternetGatewayDevice.LANDevice.1.Hosts.HostNumberOfEntries": "1",
    "InternetGatewayDevice.LANDevice.1.Hosts.Host.1.HostName": "ONT client",
    "InternetGatewayDevice.LANDevice.1.Hosts.Host.1.IPAddress": "192.168.1.20",
    "InternetGatewayDevice.LANDevice.1.Hosts.Host.1.MACAddress": "aa:bb:cc:dd:ee:20",
    "InternetGatewayDevice.LANDevice.1.Hosts.Host.1.Active": "1"
  }, 64, "igd");
  assert.equal(result.returnedCount, 1);
  assert.equal(result.hosts[0].hostName, "ONT client");
  assert.throws(() => buildTr181HostParameterPaths(1, 64, "unknown"), /invalid_cwmp_host_count/);
});


test("inventory rejects multicast MAC identities but preserves locally administered unicast devices", () => {
  const result = normalizeTr181HostInventory({
    "Device.Hosts.HostNumberOfEntries": "2",
    "Device.Hosts.Host.1.MACAddress": "01:00:5e:00:00:01",
    "Device.Hosts.Host.1.IPAddress": "192.168.1.30",
    "Device.Hosts.Host.2.MACAddress": "02:aa:bb:cc:dd:ee",
    "Device.Hosts.Host.2.IPAddress": "192.168.1.31"
  });
  assert.equal(result.reportedCount, 2);
  assert.equal(result.returnedCount, 1);
  assert.deepEqual(result.hosts[0], {
    macAddress: "02:aa:bb:cc:dd:ee",
    ipAddress: "192.168.1.31",
    hostName: "",
    active: null,
    interfaceType: ""
  });
});


test("inventory accepts only usable unicast IPv4 and IPv6 host addresses", () => {
  const values = { "Device.Hosts.HostNumberOfEntries": "6" };
  const addresses = ["224.0.0.1", "0.0.0.0", "127.0.0.1", "ff02::1", "0:0:0:0:0:0:0:0", "fd00::10"];
  addresses.forEach((address, index) => {
    const prefix = `Device.Hosts.Host.${index + 1}.`;
    values[prefix + "MACAddress"] = `02:aa:bb:cc:dd:${String(index + 1).padStart(2, "0")}`;
    values[prefix + "IPAddress"] = address;
  });
  const result = normalizeTr181HostInventory(values);
  assert.equal(result.reportedCount, 6);
  assert.equal(result.returnedCount, 6);
  assert.deepEqual(result.hosts.map((host) => host.ipAddress), ["", "", "", "", "", "fd00::10"]);
});


test("inventory rejects IPv4 special-use and documentation-only ranges", () => {
  const addresses = [
    "192.0.0.8", "192.0.2.10", "192.88.99.1", "198.18.0.1",
    "198.19.255.254", "198.51.100.7", "203.0.113.9",
    "192.0.0.9", "192.0.0.10", "192.168.1.40", "169.254.1.2"
  ];
  const values = { "Device.Hosts.HostNumberOfEntries": String(addresses.length) };
  addresses.forEach((address, index) => {
    const prefix = `Device.Hosts.Host.${index + 1}.`;
    values[prefix + "MACAddress"] = `02:bb:cc:dd:ee:${String(index + 1).padStart(2, "0")}`;
    values[prefix + "IPAddress"] = address;
  });
  const result = normalizeTr181HostInventory(values);
  assert.deepEqual(result.hosts.map((host) => host.ipAddress), [
    "", "", "", "", "", "", "", "192.0.0.9", "192.0.0.10", "192.168.1.40", "169.254.1.2"
  ]);
});

test("inventory rejects IPv6 documentation prefix but accepts global and unique-local unicast", () => {
  const addresses = ["2001:db8::1", "2001:4860::1", "fd00::20"];
  const values = { "Device.Hosts.HostNumberOfEntries": "3" };
  addresses.forEach((address, index) => {
    const prefix = `Device.Hosts.Host.${index + 1}.`;
    values[prefix + "MACAddress"] = `02:cc:dd:ee:ff:${String(index + 1).padStart(2, "0")}`;
    values[prefix + "IPAddress"] = address;
  });
  const result = normalizeTr181HostInventory(values);
  assert.deepEqual(result.hosts.map((host) => host.ipAddress), ["", "2001:4860::1", "fd00::20"]);
});


test("inventory retains valid MAC-only devices when the router has no usable IP address", () => {
  const result = normalizeTr181HostInventory({
    "Device.Hosts.HostNumberOfEntries": "2",
    "Device.Hosts.Host.1.MACAddress": "02:aa:bb:cc:dd:41",
    "Device.Hosts.Host.1.HostName": "sleeping phone",
    "Device.Hosts.Host.1.Active": "0",
    "Device.Hosts.Host.2.MACAddress": "02:aa:bb:cc:dd:42",
    "Device.Hosts.Host.2.IPAddress": "not-an-ip",
    "Device.Hosts.Host.2.HostName": "unknown address"
  });
  assert.equal(result.reportedCount, 2);
  assert.equal(result.returnedCount, 2);
  assert.deepEqual(result.hosts.map((host) => host.ipAddress), ["", ""]);
  assert.deepEqual(result.hosts.map((host) => host.macAddress), [
    "02:aa:bb:cc:dd:41", "02:aa:bb:cc:dd:42"
  ]);
  assert.equal(result.hosts[0].active, false);
});

test("TR-098 normalizer reads host rows from the selected LAN interface",()=>{
 const result=normalizeTr181HostInventory({
  "InternetGatewayDevice.LANDevice.3.Hosts.HostNumberOfEntries":"1",
  "InternetGatewayDevice.LANDevice.3.Hosts.Host.1.MACAddress":"02:11:22:33:44:55",
  "InternetGatewayDevice.LANDevice.3.Hosts.Host.1.IPAddress":"192.168.3.20",
  "InternetGatewayDevice.LANDevice.1.Hosts.Host.1.MACAddress":"02:aa:bb:cc:dd:ee"
 },64,"igd",3);
 assert.equal(result.returnedCount,1);
 assert.equal(result.hosts[0].ipAddress,"192.168.3.20");
 assert.throws(()=>normalizeTr181HostInventory({},64,"igd",5),/invalid_cwmp_host_values/);
});
