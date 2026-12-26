import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  getSuperAdminToken,
  setSuperAdminToken,
  superAdminFetch,
  type SuperAdminInfo,
} from '../lib/superAdminApi';

interface SuperAdminContextValue {
  admin: SuperAdminInfo | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const SuperAdminContext = createContext<SuperAdminContextValue | null>(null);

export function SuperAdminProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<SuperAdminInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await superAdminFetch<{ admin: SuperAdminInfo }>('/api/super-admin/me');
      setAdmin(data.admin);
    } catch {
      setSuperAdminToken(null);
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = async (email: string, password: string) => {
    const data = await superAdminFetch<{ token: string; admin: SuperAdminInfo }>(
      '/api/super-admin/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
    );
    setSuperAdminToken(data.token);
    setAdmin(data.admin);
  };

  const logout = async () => {
    try {
      if (getSuperAdminToken() || admin) {
        await superAdminFetch('/api/super-admin/logout', { method: 'POST' });
      }
    } finally {
      setSuperAdminToken(null);
      setAdmin(null);
    }
  };

  return (
    <SuperAdminContext.Provider value={{ admin, loading, login, logout }}>
      {children}
    </SuperAdminContext.Provider>
  );
}

export function useSuperAdmin() {
  const context = useContext(SuperAdminContext);
  if (!context) throw new Error('useSuperAdmin must be used inside SuperAdminProvider');
  return context;
}
