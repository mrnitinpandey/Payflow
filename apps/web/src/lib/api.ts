const API_URL = '/api/v1';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'CUSTOMER' | 'MERCHANT' | 'ADMIN';
}

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem('payflow_access_token');
}

export function setTokens(accessToken: string, refreshToken: string) {
  sessionStorage.setItem('payflow_access_token', accessToken);
  sessionStorage.setItem('payflow_refresh_token', refreshToken);
}

export function clearTokens() {
  sessionStorage.removeItem('payflow_access_token');
  sessionStorage.removeItem('payflow_refresh_token');
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(`Cannot reach PayFlow API at ${API_URL}. Ensure the API server is running.`);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: 'Request failed' }));
    throw new Error(Array.isArray(err.message) ? err.message[0] : err.message || 'Request failed');
  }

  return res.json();
}
