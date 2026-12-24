export interface Tr181ConnectedHost {
  macAddress: string;
  ipAddress: string;
  hostName: string;
  active: boolean | null;
  interfaceType: string;
}
export interface Tr181HostInventory {
  reportedCount: number;
  returnedCount: number;
  truncated: boolean;
  interfaceIndex?: number;
  hosts: Tr181ConnectedHost[];
}
export function buildTr181HostParameterPaths(hostCount: number, limit?: number, profile?: "device2" | "igd", hostInterfaceIndex?: number): string[];
export function normalizeTr181HostInventory(values: Record<string, string>, limit?: number, profile?: "device2" | "igd", hostInterfaceIndex?: number): Tr181HostInventory;
