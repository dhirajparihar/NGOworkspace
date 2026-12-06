/**
 * Client-safe JSON fetch helper that handles malformed/non-JSON responses,
 * redirects on 401 session expiration, and throws clean Error messages on !res.ok.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit,
  fallbackMessage = 'Request failed. Please try again.'
): Promise<T> {
  const res = await fetch(input, init);
  const data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    if (typeof window !== 'undefined') {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      setTimeout(() => {
        window.location.assign(`/login?next=${next}`);
      }, 900);
    }
    throw new Error(
      data?.error?.message || 'Your session has expired or signed out. Please sign in again.'
    );
  }

  if (!res.ok) {
    throw new Error(data?.error?.message || fallbackMessage);
  }

  return data as T;
}
