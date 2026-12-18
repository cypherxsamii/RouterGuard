const PRODUCTION_API = 'https://routerguard.noreplylumichatai.workers.dev';
const PRODUCTION_HOSTS = new Set(['router-guard.pages.dev', 'router-guard-admin.pages.dev']);

/**
 * Preview deployments must opt in to an API target explicitly. Only the exact
 * production portal hostnames may use the production API fallback.
 */
export function getApiBase(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
  if (configured) return configured;

  if (typeof window !== 'undefined' && PRODUCTION_HOSTS.has(window.location.hostname.toLowerCase())) {
    return PRODUCTION_API;
  }

  return '';
}
