export const PRODUCTION_API = 'https://routerguard.noreplylumichatai.workers.dev';
export const PRODUCTION_HOSTS = new Set(['router-guard.pages.dev', 'router-guard-admin.pages.dev']);

/** Resolve the account API without allowing preview hosts to touch production. */
export function resolveApiBase(hostname, configuredValue = '') {
  const host = typeof hostname === 'string' ? hostname.trim().toLowerCase() : '';
  const isProductionHost = PRODUCTION_HOSTS.has(host);
  const configured = typeof configuredValue === 'string' ? configuredValue.trim().replace(/\/$/, '') : '';

  if (configured) {
    if (configured === PRODUCTION_API && !isProductionHost) return '';
    return configured;
  }

  return isProductionHost ? PRODUCTION_API : '';
}
