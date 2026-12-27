function normalize(value) {
  return typeof value === "string" ? value.trim().toLowerCase().replace(/[^a-z0-9]/g, "") : "";
}

function normalizeManufacturer(value) {
  let normalized = normalize(value);
  const legalSuffixes = [
    "technologiescompanylimited", "technologiescoltd", "technologiescorporation",
    "technologycoltd", "companylimited", "corporation", "incorporated",
    "colimited", "coltd", "limited", "technologies", "technology",
    "company", "corp", "inc", "ltd"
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
  if (typeof value !== "string") return Number.NaN;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|([+-])(\d{2}):(\d{2}))$/);
  if (!match) return Number.NaN;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, , , offsetHourText, offsetMinuteText] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const hour = Number(hourText), minute = Number(minuteText), second = Number(secondText);
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return Number.NaN;
  if (offsetHourText !== undefined &&
      (Number(offsetHourText) > 23 || Number(offsetMinuteText) > 59)) return Number.NaN;
  const calendar = new Date(0);
  calendar.setUTCFullYear(year, month - 1, day);
  calendar.setUTCHours(hour, minute, second, 0);
  if (day < 1 || calendar.getUTCFullYear() !== year ||
      calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) return Number.NaN;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : Number.NaN;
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
