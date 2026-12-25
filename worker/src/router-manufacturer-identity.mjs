export function normalizeRouterManufacturer(value) {
  return typeof value === "string" ? value.trim().toLowerCase().replace(/[^a-z0-9]/g, "") : "";
}

export function routerManufacturerMatches(expected, observed) {
  const left = normalizeRouterManufacturer(expected);
  const right = normalizeRouterManufacturer(observed);
  if (!left || !right) return false;
  return left === right ||
    (left.length >= 5 && right.startsWith(left)) ||
    (right.length >= 5 && left.startsWith(right));
}

export function deviceInfoManufacturerMatches(informManufacturer, deviceInfoManufacturer) {
  const inform = normalizeRouterManufacturer(informManufacturer);
  const deviceInfo = normalizeRouterManufacturer(deviceInfoManufacturer);
  return Boolean(inform && deviceInfo && inform === deviceInfo);
}
