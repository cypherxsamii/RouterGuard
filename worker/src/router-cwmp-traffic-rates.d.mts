import type { Tr181TrafficInventory } from "./router-cwmp-traffic.mjs";
export interface Tr181TrafficRateInterface {
  index: number;
  name: string;
  status: string;
  bytesSent: string | null;
  bytesReceived: string | null;
  packetsSent: string | null;
  packetsReceived: string | null;
  txBytesPerSecond: string | null;
  rxBytesPerSecond: string | null;
  rateStatus: "baseline" | "available" | "counter_reset" | "incomplete";
}
export interface Tr181TrafficRateSnapshot extends Omit<Tr181TrafficInventory, "interfaces"> {
  sampleIntervalMs: number | null;
  interfaces: Tr181TrafficRateInterface[];
}
export function calculateTr181TrafficRates(
  current: Tr181TrafficInventory,
  previous: Tr181TrafficInventory | null,
  elapsedMs: number
): Tr181TrafficRateSnapshot;
