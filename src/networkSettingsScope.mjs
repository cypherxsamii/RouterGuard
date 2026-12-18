export function networkSettingsStorageKey(profileId, fingerprint) {
  if (typeof profileId !== 'string' || !profileId.trim()) return null;
  if (typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/i.test(fingerprint)) return null;
  return `routerguard-defaults-v2:${encodeURIComponent(profileId)}:${fingerprint.toLowerCase()}`;
}
