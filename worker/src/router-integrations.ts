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
        state: "requires_setup",
        notes: "A safe read-only local interface must be identified and tested."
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
        minimumPlan: "advanced",
        state: "unknown",
        notes: "A supported local API or read-only counter source must be confirmed."
      },
      {
        id: "dns_insights",
        label: "DNS insights",
        minimumPlan: "advanced",
        state: "requires_setup",
        notes: "Requires a verified DNS log or local resolver integration."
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
  }
];
