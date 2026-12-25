export function assessRouterCapability(integration, model, featureId, reportedFirmwareVersion = null) {
  const models = Array.isArray(integration?.models) ? integration.models : [];
  const exactModel = typeof model === "string" && models.some((value) => value !== "*" && typeof value === "string" && value.toLowerCase() === model.toLowerCase());
  const wildcardOnly = models.includes("*") && !exactModel;
  const feature = Array.isArray(integration?.features) ? integration.features.find((item) => item?.id === featureId) : undefined;
  const firmwareVersion = typeof reportedFirmwareVersion === "string" && reportedFirmwareVersion.trim()
    ? reportedFirmwareVersion.trim()
    : null;
  const testedFirmware = Array.isArray(integration?.firmware?.testedVersions) ? integration.firmware.testedVersions : [];
  const firmwareVerified = Boolean(firmwareVersion && testedFirmware.includes(firmwareVersion) && integration?.firmware?.status === "verified");
  const adapterVerified = integration?.verificationStatus === "verified";
  const featureAvailable = feature?.state === "available";
  const reasons = [];
  if (!exactModel) reasons.push(wildcardOnly ? "Manufacturer-family wildcard is not exact-model verification." : "The selected model is not registered as an exact supported model.");
  if (!firmwareVersion) reasons.push("Firmware version has not been authenticated from the router.");
  else if (!firmwareVerified) reasons.push("This exact firmware version is not in the independently tested firmware list.");
  if (!adapterVerified) reasons.push("The exact-model adapter is not verified.");
  if (!featureAvailable) reasons.push("The requested feature is not marked available by the verified adapter.");
  return {
    exactModel,
    wildcardOnly,
    firmwareVersion,
    firmwareVerified,
    adapterVerified,
    featureAvailable,
    capabilityVerified: exactModel && firmwareVerified && adapterVerified && featureAvailable,
    reasons
  };
}
