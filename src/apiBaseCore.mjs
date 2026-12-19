export const PRODUCTION_API = 'https://routerguard.noreplylumichatai.workers.dev';
export const PRODUCTION_HOSTS = new Set(['router-guard.pages.dev', 'router-guard-admin.pages.dev']);

/** Resolve production traffic through the Pages origin; previews stay isolated. */
export function resolveApiBase(hostname, configuredValue = '', sameOrigin = '') {
  const host = typeof hostname === 'string' ? hostname.trim().toLowerCase() : '';
  const isProductionHost = PRODUCTION_HOSTS.has(host);
  const configured = typeof configuredValue === 'string' ? configuredValue.trim().replace(/\/$/, '') : '';

  if (configured) {
    let targetsProduction = false;
    try { targetsProduction = new URL(configured).origin === new URL(PRODUCTION_API).origin; } catch { /* Invalid/relative targets are not the production origin. */ }
    if (targetsProduction && !isProductionHost) return '';
    if (targetsProduction && isProductionHost) return sameOrigin || '';
    if (targetsProduction && isProductionHost) return sameOrigin || '';
    return configured;
  }

  return isProductionHost ? (sameOrigin || '') : '';
}
