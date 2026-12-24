export interface Tr181InterfaceTrafficCounters {
  index: number;
  name: string;
  status: string;
  bytesSent: string | null;
  bytesReceived: string | null;
  packetsSent: string | null;
  packetsReceived: string | null;
}
export interface Tr181TrafficInventory {
  reportedCount: number;
  returnedCount: number;
  truncated: boolean;
  interfaces: Tr181InterfaceTrafficCounters[];
}
export function buildTr181TrafficCounterPaths(interfaceCount: number, limit?: number): string[];
export function normalizeTr181TrafficCounters(values: Record<string, string>, limit?: number): Tr181TrafficInventory;
