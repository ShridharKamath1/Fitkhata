const TOKEN_KEY = 'fitkhata_super_admin_token';

export interface SuperAdminInfo {
  id: string;
  name: string;
  email: string;
}

export interface SuperAdminGym {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  tagline: string | null;
  currency: string;
  isActive: boolean;
  createdAt: string;
  owners?: SuperAdminOwner[];
}

export interface SuperAdminOwner {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
}

export interface GymDetails {
  gym: SuperAdminGym;
  statistics: {
    owners: number;
    members: number;
    plans: number;
    payments: number;
    revenuePaise: number;
  };
  owners: SuperAdminOwner[];
}

export interface GymInput {
  name: string;
  slug: string;
  city: string;
  address: string;
  phone: string;
  tagline: string;
  currency: string;
}

export function getSuperAdminToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setSuperAdminToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // The HttpOnly session cookie remains available if browser storage is disabled.
  }
}

export async function superAdminFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const token = getSuperAdminToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });
  const text = await response.text();
  let data: unknown = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      const trimmed = text.trim();
      const looksLikeHtml = trimmed.startsWith('<!') || trimmed.startsWith('<html');
      data = {
        error: looksLikeHtml
          ? `Server returned HTML instead of JSON (${response.status}). Make sure the API server is running on port 4000.`
          : trimmed,
      };
    }
  }

  if (!response.ok) {
    const message =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${response.status})`;
    throw new Error(message);
  }

  return data as T;
}
