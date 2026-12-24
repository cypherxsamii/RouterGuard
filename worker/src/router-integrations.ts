export type RouterPlan = "basic" | "advanced" | "pro";
export type IntegrationState = "available" | "unknown" | "requires_setup" | "unsupported";

export interface RouterIntegrationFeature {
  id: string;
  label: string;
  minimumPlan: RouterPlan;
  state: IntegrationState;
  notes: string;
}

export interface RouterIntegrationDefinition {
  id: string;
  manufacturer: string;
  models: string[];
  adapterVersion: string;
  verificationStatus: "not_verified" | "verified" | "disabled";
  hardwareRevisionsReported: string[];
  firmware: {
    status: "unknown" | "partially_verified" | "verified";
    ownerReportedVersions: string[];
    testedVersions: string[];
    supportedRanges: string[];
  };
  managementChannels: {
    protocol: "cwmp_tr069" | "usp_tr369" | "vendor_api";
    state: "candidate" | "verified" | "unsupported";
    mode: "device_initiated" | "local_browser" | "local_gateway";
    notes: string;
  }[];
  localAccess: {
    mode: "not_confirmed";
    automaticDetection: "not_implemented";
    protocol: "not_confirmed";
    requiresOwnerAuthorization: true;
    credentials: "router_origin_only";
  };
  features: RouterIntegrationFeature[];
  limitations: string[];
}


function unverifiedVendorIntegration(id: string, manufacturer: string): RouterIntegrationDefinition {
  const feature = (featureId: string, label: string, minimumPlan: RouterPlan): RouterIntegrationFeature => ({
    id: featureId, label, minimumPlan, state: "unknown",
    notes: "This manufacturer family is recognized, but no exact model/firmware or owner-authorized management channel has been verified."
  });
  return {
    id, manufacturer, models: ["*"], adapterVersion: "0.1.0",
    verificationStatus: "not_verified",
    hardwareRevisionsReported: [],
    firmware: { status: "unknown", ownerReportedVersions: [], testedVersions: [], supportedRanges: [] },
    managementChannels: [],
    localAccess: {
      mode: "not_confirmed", automaticDetection: "not_implemented", protocol: "not_confirmed",
      requiresOwnerAuthorization: true, credentials: "router_origin_only"
    },
    features: [
      feature("router_status", "Router status", "basic"),
      feature("connected_devices", "Connected devices", "basic"),
      feature("traffic_counters", "Traffic counters", "basic"),
      feature("dns_insights", "DNS insights", "advanced"),
      feature("device_restrictions", "Device restrictions", "advanced"),
      feature("packet_capture", "Packet capture", "pro")
    ],
    limitations: [
      "Manufacturer-family recognition is not proof of exact router identity or live connectivity.",
      "Wildcard model registration is for conservative metadata matching only; no firmware or model is verified.",
      "No management channel, router command, device inventory or traffic collection is enabled.",
      "Exact model, hardware revision, firmware, owner authorization and protocol tests are required before any feature can become available."
    ]
  };
}

export const ROUTER_INTEGRATIONS: RouterIntegrationDefinition[] = [
  {
    id: "huawei-hg8546m",
    manufacturer: "Huawei",
    models: ["HG8546M"],
    adapterVersion: "0.1.0",
    verificationStatus: "not_verified",
    hardwareRevisionsReported: ["180F.A"],
    firmware: {
      status: "unknown",
      ownerReportedVersions: ["V5R020C00S255"],
      testedVersions: [],
      supportedRanges: []
    },
    managementChannels: [
      {
        protocol: "cwmp_tr069",
        state: "candidate",
        mode: "device_initiated",
        notes: "TR-069 support is reported for this ONT family, but exact owner firmware, editable ACS settings, HTTPS Basic authentication and data model are not verified. Do not replace an existing provider-managed ACS without authorization."
      }
    ],
    localAccess: {
      mode: "not_confirmed",
      automaticDetection: "not_implemented",
      protocol: "not_confirmed",
      requiresOwnerAuthorization: true,
      credentials: "router_origin_only"
    },
    features: [
      {
        id: "router_status",
        label: "Router status",
        minimumPlan: "basic",
        state: "unknown",
        notes: "No verified read-only setup path or exact firmware-specific integration is available yet."
      },
      {
        id: "connected_devices",
        label: "Connected devices",
        minimumPlan: "basic",
        state: "unknown",
        notes: "Not verified on the exact hardware revision and firmware."
      },
      {
        id: "traffic_counters",
        label: "Traffic counters",
        minimumPlan: "basic",
        state: "unknown",
        notes: "A supported local API or read-only counter source must be confirmed."
      },
      {
        id: "dns_insights",
        label: "DNS insights",
        minimumPlan: "advanced",
        state: "unknown",
        notes: "No verified DNS log or local resolver setup path is available for this exact firmware."
      },
      {
        id: "device_restrictions",
        label: "Device restrictions",
        minimumPlan: "advanced",
        state: "unknown",
        notes: "No write action is enabled until a safe firmware-specific API is verified."
      },
      {
        id: "packet_capture",
        label: "Packet capture",
        minimumPlan: "pro",
        state: "unsupported",
        notes: "The router web interface alone is not a verified packet-capture source."
      }
    ],
    limitations: [
      "Manual model entry is not proof of a live router connection.",
      "Hardware revision 180F.A and firmware V5R020C00S255 were owner-reported but have not been independently verified or tested.",
      "No router credentials, cookies, device inventory or traffic history are stored by this registry.",
      "No router action is implemented or authorized by this metadata endpoint."
    ]
  },

  {
    id: "generic-cwmp-tr069",
    manufacturer: "Generic TR-069/CWMP",
    models: ["*"],
    adapterVersion: "0.1.0",
    verificationStatus: "not_verified",
    hardwareRevisionsReported: [],
    firmware: { status: "unknown", ownerReportedVersions: [], testedVersions: [], supportedRanges: [] },
    managementChannels: [{
      protocol: "cwmp_tr069",
      state: "candidate",
      mode: "device_initiated",
      notes: "Protocol-level onboarding candidate only. The owner must independently confirm that this exact router model/firmware exposes editable TR-069/CWMP ACS settings and supports HTTPS Basic authentication. The authenticated Inform must match the exact owner-entered manufacturer, product class and serial before any read-only identity evidence is accepted."
    }],
    localAccess: {
      mode: "not_confirmed",
      automaticDetection: "not_implemented",
      protocol: "not_confirmed",
      requiresOwnerAuthorization: true,
      credentials: "router_origin_only"
    },
    features: [
      { id: "router_status", label: "Router status", minimumPlan: "basic", state: "unknown", notes: "Generic CWMP DeviceInfo polling is not certified for this exact model or firmware." },
      { id: "connected_devices", label: "Connected devices", minimumPlan: "basic", state: "unknown", notes: "TR-098/TR-181 host inventory is best-effort and requires exact-model validation." },
      { id: "traffic_counters", label: "Traffic counters", minimumPlan: "basic", state: "unknown", notes: "No traffic counters are enabled by generic CWMP enrollment." },
      { id: "dns_insights", label: "DNS insights", minimumPlan: "advanced", state: "unknown", notes: "No DNS logs or resolver controls are enabled by generic CWMP enrollment." },
      { id: "device_restrictions", label: "Device restrictions", minimumPlan: "advanced", state: "unknown", notes: "No write operations are exposed by this read-only candidate." },
      { id: "packet_capture", label: "Packet capture", minimumPlan: "pro", state: "unsupported", notes: "CWMP enrollment is not an inline packet or flow capture source." }
    ],
    limitations: [
      "This is a generic protocol onboarding candidate, not a verified adapter for every manufacturer, model or firmware.",
      "The owner must confirm exact-model TR-069/CWMP support, editable ACS settings, HTTPS Basic authentication and authority to replace or add the ACS endpoint.",
      "Do not replace a provider-managed ACS or locked ISP configuration.",
      "The ACS accepts only authenticated device-initiated Inform requests whose manufacturer, product class and serial match the exact enrollment values.",
      "Only bounded read-only TR-098/TR-181 DeviceInfo and best-effort host inventory requests are implemented; traffic inspection and write controls remain unavailable."
    ]
  },

  ...[
    ["huawei-family", "Huawei"], ["openwrt", "OpenWrt"], ["mikrotik-routeros", "MikroTik"], ["opnsense", "OPNsense"],
    ["tp-link", "TP-Link"], ["zte", "ZTE"], ["asus", "ASUS"], ["netgear", "NETGEAR"],
    ["d-link", "D-Link"], ["tenda", "Tenda"], ["mercusys", "Mercusys"],
    ["nokia", "Nokia"], ["fiberhome", "FiberHome"], ["zyxel", "Zyxel"],
    ["linksys", "Linksys"], ["xiaomi", "Xiaomi"], ["ubiquiti", "Ubiquiti"],
    ["cisco", "Cisco"], ["aruba", "Aruba"], ["juniper", "Juniper"],
    ["draytek", "DrayTek"], ["ruijie", "Ruijie"], ["cudy", "Cudy"],
    ["gl-inet", "GL.iNet"], ["keenetic", "Keenetic"], ["avm-fritz", "AVM"],
    ["arris", "ARRIS"], ["technicolor", "Technicolor"], ["sagemcom", "Sagemcom"],
    ["sercomm", "Sercomm"], ["arcadyan", "Arcadyan"], ["totolink", "TOTOLINK"],
    ["synology", "Synology"], ["calix", "Calix"], ["adtran", "Adtran"],
    ["google-nest", "Google Nest Wifi"], ["eero", "eero"], ["belkin", "Belkin"], ["buffalo", "Buffalo"],
    ["fortinet", "Fortinet"], ["sophos", "Sophos"], ["sonicwall", "SonicWall"], ["palo-alto", "Palo Alto Networks"],
    ["netgate-pfsense", "Netgate / pfSense"], ["firewalla", "Firewalla"], ["ruckus", "Ruckus"], ["cambium", "Cambium Networks"],
    ["extreme-networks", "Extreme Networks"], ["comtrend", "Comtrend"], ["mitrastar", "MitraStar"], ["vantiva", "Vantiva"],
    ["engenius", "EnGenius"], ["peplink", "Peplink"], ["watchguard", "WatchGuard"]
  ].map(([id, manufacturer]) => unverifiedVendorIntegration(id, manufacturer))

];
