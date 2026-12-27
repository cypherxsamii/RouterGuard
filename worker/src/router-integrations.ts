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
  testedHardwareRevisions: string[];
  firmware: {
    status: "unknown" | "partially_verified" | "verified";
    ownerReportedVersions: string[];
    testedVersions: string[];
    supportedRanges: string[];
  };
  requiresConnectionRequestCallback?: boolean;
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
    testedHardwareRevisions: [],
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


function unverifiedReportedModelIntegration(id: string, manufacturer: string, model: string, hardwareRevision: string, firmwareVersion: string): RouterIntegrationDefinition {
  const base = unverifiedVendorIntegration(id, manufacturer);
  return {
    ...base,
    models: [model],
    hardwareRevisionsReported: [hardwareRevision],
    firmware: {
      status: "unknown",
      ownerReportedVersions: [firmwareVersion],
      testedVersions: [],
      supportedRanges: []
    },
    limitations: [
      "Model, hardware revision and firmware were supplied by the owner and have not been independently verified.",
      "No local management protocol, API, authenticated read-only data source or control operation has been verified for this exact firmware.",
      "No router credentials, cookies, MAC address, device inventory or traffic history are stored in this registry.",
      "Do not change ISP-managed ACS/TR-069 settings or execute router write actions as part of identification."
    ]
  };
}

export const ROUTER_INTEGRATIONS: RouterIntegrationDefinition[] = [
  {
    ...unverifiedReportedModelIntegration("huawei-hs8145c5", "Huawei", "HS8145C5", "180F.A", "V5R019C20S142"),
    requiresConnectionRequestCallback: true,
    managementChannels: [
      {
        protocol: "cwmp_tr069",
        state: "candidate",
        mode: "device_initiated",
        notes: "Owner-provided live TR-069 screenshot shows ACS Management and Periodic Inform enabled, interval 43200 seconds, a blank ACS URL and username, and both Connection Request username/password fields marked required. A separate saved XML backup had CWMP disabled; the live UI is the newer observation, but neither proves a successful ACS Inform. RouterGuard currently supports device-initiated HTTPS Inform and read-only polling only; ACS-to-router Connection Request callback is not implemented. Do not apply partial settings, reuse ACS credentials in Connection Request fields, or change ISP-managed provisioning without authorization."
      }
    ],
    limitations: [
      "Model, hardware revision and firmware are owner-reported and have not been independently authenticated.",
      "The owner reports Periodic Inform enabled but the ACS URL field blank; this does not establish a live ACS connection or prove that the field is editable.",
      "A device-initiated CWMP enrollment is only a candidate setup path. ISP authorization, safe ACS configuration, authenticated Inform, exact DeviceInfo and supported data-model objects must be verified before any monitoring feature is enabled.",
      "The owner-provided live HS8145C5 TR-069 form marks both Connection Request fields as required. RouterGuard does not yet implement ACS-to-CPE callback delivery, so credential issuance is paused for this observed model/firmware candidate until callback support is implemented and tested or the ISP confirms those fields are optional.",
      "No local management protocol, API, router control operation, device inventory or traffic collection is verified.",
      "Do not overwrite provider-managed ACS settings or alter WAN/remote-management provisioning."
    ]
  },
  {
    id: "huawei-hg8546m",
    manufacturer: "Huawei",
    models: ["HG8546M"],
    adapterVersion: "0.1.0",
    verificationStatus: "not_verified",
    hardwareRevisionsReported: ["180F.A"],
    testedHardwareRevisions: [],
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
