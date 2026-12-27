export interface Tr181WifiCount {
  reportedCount: number;
  boundedCount: number;
  truncated: boolean;
}
export interface Tr181WifiInventoryCounts {
  dataModel: "TR-181 Device.WiFi" | "TR-098 InternetGatewayDevice";
  radios: Tr181WifiCount | null;
  ssids: Tr181WifiCount | null;
  accessPoints: Tr181WifiCount | null;
  wlanConfigurations?: Tr181WifiCount | null;
  partial: boolean;
}
export function buildTr181WifiMetadataParameterPaths(values: Record<string, string>): string[];
export function buildTr098WifiMetadataParameterPaths(values: Record<string, string>): string[];
export function normalizeTr181WifiInventoryCounts(values: Record<string, string>): Tr181WifiInventoryCounts;

export function normalizeTr098WifiInventoryCounts(values: Record<string, string>): Tr181WifiInventoryCounts;

export interface WifiRadioMetadata { index:number; enable?:boolean|null; status?:string|null; channel?:number|null; frequencyBand?:string|null }
export interface WifiObjectMetadata { index:number; enable?:boolean|null; status?:string|null; channel?:number|null }
export function normalizeWifiMetadata(values: Record<string,string>, profile?: "device2"|"igd"): { dataModel:string; radios:WifiRadioMetadata[]; ssids:WifiObjectMetadata[]; accessPoints:WifiObjectMetadata[]; wlanConfigurations:WifiObjectMetadata[] };
