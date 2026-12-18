const PRODUCTION_API = 'https://routerguard.noreplylumichatai.workers.dev';
const PRODUCTION_HOSTS = new Set(['router-guard.pages.dev', 'router-guard-admin.pages.dev']);

/**
 * Preview builds must never target production, even if a shared Pages
 * environment accidentally injects the production URL.
 */
export function getApiBase(): string {
  const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  const isProductionHost = PRODUCTION_HOSTS.has(host);
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');

  if (configured) {
    if (configured === PRODUCTION_API && !isProductionHost) return '';
    return configured;
  }

  return isProductionHost ? PRODUCTION_API : '';
}
