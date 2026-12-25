import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("./index.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../migrations/0011_router_cwmp_rpc_timeout.sql", import.meta.url), "utf8");
const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split("const auth = createAuth")[0] ?? "";

test("CWMP RPC state records its start time and expires stalled transactions", () => {
  assert.ok(migration.includes("ADD COLUMN rpc_started_at TEXT"));
  assert.ok(route.includes("rpc_started_at,rpc_profile,rpc_kind,rpc_host_count,rpc_host_interface_index,rpc_host_interface_queue,connected_hosts_json,traffic_counters_json,traffic_counters_updated_at,traffic_counters_status,wifi_inventory_json,wifi_inventory_updated_at,wifi_inventory_status FROM router_cwmp_enrollments"));
  assert.ok(route.includes("rpcStartedAt"));
  assert.ok(route.includes("Date.now()-rpcStartedAt>5*60*1000"));
  assert.ok(route.includes("rpc_state='idle',rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL"));
});

test("expired RPC transactions cannot accept late responses", () => {
  assert.ok(route.indexOf("if(rpcExpired)") < route.indexOf("readCwmpHeaderId(xml)"));
  assert.ok(route.includes("rpc_started_at=NULL"));
  assert.ok(route.includes("rpc_started_at=CASE WHEN (SELECT due FROM poll_due)=1 THEN ? ELSE rpc_started_at END"));
});

test("successful and faulted RPC completion clear the transaction start time", () => {
  const clearCount = (route.match(/rpc_started_at=NULL/g) ?? []).length;
  assert.ok(clearCount >= 2);
});

test("CWMP timeout recovery remains read-only", () => {
  assert.equal(route.includes("SetParameterValues"), false);
  assert.equal(route.includes("Reboot"), false);
});
