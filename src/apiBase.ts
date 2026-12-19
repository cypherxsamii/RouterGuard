import { PRODUCTION_API, PRODUCTION_HOSTS, resolveApiBase } from './apiBaseCore.mjs';

export { PRODUCTION_API, PRODUCTION_HOSTS, resolveApiBase };

export function getApiBase(): string {
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const sameOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  return resolveApiBase(hostname, import.meta.env.VITE_API_BASE_URL || '', sameOrigin);
}
