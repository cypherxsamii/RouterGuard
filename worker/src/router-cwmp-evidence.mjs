function normalize(value) {
  return typeof value === "string" ? value.trim().toLowerCase().replace(/[^a-z0-9]/g, "") : "";
}

// CWMP vendors may append a recognized legal-entity suffix to the same
// manufacturer name. Strip only explicit suffixes; never treat arbitrary
// prefixes as equivalent manufacturer identities.
function normalizeManufacturer(value) {
  let normalized = normalize(value);
  const legalSuffixes = [
    "technologiescompanylimited",
    "technologiescoltd",
    "technologiescorporation",
    "technologycoltd",
    "companylimited",
    "corporation",
    "incorporated",
    "colimited",
    "coltd",
    "limited",
    "technologies",
    "technology",
    "company",
    "corp",
    "inc",
    "ltd"
  ];
  for (const suffix of legalSuffixes) {
    if (normalized.endsWith(suffix) && normalized.length > suffix.length) {
      normalized = normalized.slice(0, -suffix.length);
      break;
    }
  }
  return normalized;
}

function parseTimestamp(value) {
  if (typeof value !== "string" ||
      !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$/.test(value)) {
    return Number.NaN;
  }
  return Date.parse(value);
}

export function assessCwmpEnrollmentEvidence(enrollment, now = Date.now()) {
  const reasons = [];
  const status = enrollment?.status;
  const lastInformAt = parseTimestamp(enrollment?.lastInformAt);
  const expiresAt = parseTimestamp(enrollment?.expiresAt);
  const observedManufacturer = normalizeManufacturer(enrollment?.observedManufacturer);
  const expectedManufacturer = normalizeManufacturer(enrollment?.manufacturer);
  const observedProductClass = normalize(enrollment?.observedProductClass);
  const expectedProductClass = normalize(enrollment?.productClass);
  const observedSerial = normalize(enrollment?.serialNumber);
  const expectedSerial = normalize(enrollment?.expectedSerialNumber);
  let deviceInfo = {};
  try {
    deviceInfo = typeof enrollment?.deviceInfoJson === "string"
      ? JSON.parse(enrollment.deviceInfoJson)
      : enrollment?.deviceInfoJson || {};
  } catch {
    reasons.push("Read-only device information is not valid JSON.");
  }

  if (status !== "connected") reasons.push("The router has not completed an authenticated CWMP Inform.");
  if (!Number.isFinite(lastInformAt) || lastInformAt > now || now - lastInformAt > 5 * 60 * 1000) {
    reasons.push("The last authenticated CWMP Inform is missing, future-dated, or older than five minutes.");
  }
  if (!Number.isFinite(expiresAt) || expiresAt <= now) {
    reasons.push("The CWMP enrollment is expired or has no valid expiry.");
  } else if (Number.isFinite(lastInformAt) && expiresAt <= lastInformAt) {
    reasons.push("The CWMP enrollment expiry must be later than its authenticated Inform observation.");
  }
  if (!observedManufacturer || !expectedManufacturer || observedManufacturer !== expectedManufacturer) {
    reasons.push("Router-reported manufacturer does not match the enrollment.");
  }
  if (!observedProductClass || observedProductClass !== expectedProductClass) reasons.push("Router-reported product class does not match the enrollment.");
  // A live CWMP channel is not bound to one enrolled physical router unless
  // both the router-reported serial and the enrollment's expected serial exist
  // and match. Missing enrollment serials must fail closed, not act as wildcards.
  if (!observedSerial || !expectedSerial || observedSerial !== expectedSerial) {
    reasons.push("Router serial identity is missing or does not exactly match the enrolled serial.");
  }

  const deviceInfoPrototype = deviceInfo !== null && typeof deviceInfo === "object" ? Object.getPrototypeOf(deviceInfo) : undefined;
  const deviceInfoIsObject = deviceInfo !== null && typeof deviceInfo === "object" && !Array.isArray(deviceInfo) &&
    (deviceInfoPrototype === Object.prototype || deviceInfoPrototype === null);
  const deviceInfoComplete = deviceInfoIsObject &&
    ["manufacturer", "model", "hardwareVersion", "softwareVersion"]
      .every((key) => Object.hasOwn(deviceInfo, key) &&
        typeof deviceInfo[key] === "string" && deviceInfo[key].trim().length > 0);
  if (!deviceInfoComplete) reasons.push("Read-only model, hardware revision, and firmware details are not all available yet.");
  const deviceInfoUpdatedAt = parseTimestamp(enrollment?.deviceInfoUpdatedAt);
  if (!Number.isFinite(deviceInfoUpdatedAt) || deviceInfoUpdatedAt > now || now - deviceInfoUpdatedAt > 5 * 60 * 1000) {
    reasons.push("Read-only DeviceInfo is missing, future-dated, or older than five minutes.");
  }
  if (deviceInfoComplete && normalizeManufacturer(deviceInfo.manufacturer) !== observedManufacturer) {
    reasons.push("Read-only DeviceInfo manufacturer does not match the authenticated Inform identity.");
  }

  const channelAuthenticated = reasons.length === 0;
  return {
    channelStatus: channelAuthenticated ? "authenticated_fresh" : "not_ready",
    identityEvidence: channelAuthenticated ? "router_reported_identity_authenticated" : "incomplete",
    observedAt: Number.isFinite(lastInformAt) ? new Date(lastInformAt).toISOString() : null,
    deviceInfoComplete,
    reasons,
    routerOwnership: "not_verified",
    routerControlAuthorized: false
  };
}
