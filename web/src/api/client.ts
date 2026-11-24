const BASE_URL = import.meta.env['VITE_API_BASE_URL'] ?? 'http://localhost:3001';

export async function apiFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const message = (body as { error?: { message?: string } }).error?.message ?? res.statusText;
    throw new Error(`API error ${res.status}: ${message}`);
  }
  return res.json() as Promise<T>;
}
