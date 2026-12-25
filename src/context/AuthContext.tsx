import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiFetch, setStoredToken } from '../lib/api';
import type { AppConfigInfo, GymInfo, OwnerInfo } from '../types';

interface AuthContextValue {
  owner: OwnerInfo | null;
  gym: GymInfo | null;
  config: AppConfigInfo | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [owner, setOwner] = useState<OwnerInfo | null>(null);
  const [gym, setGym] = useState<GymInfo | null>(null);
  const [config, setConfig] = useState<AppConfigInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const data = await apiFetch<{ owner: OwnerInfo; gym: GymInfo; config: AppConfigInfo }>('/api/auth/me');
      setOwner(data.owner);
      setGym(data.gym);
      setConfig(data.config);
    } catch {
      setOwner(null);
      setGym(null);
      setConfig(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<{
      token: string;
      owner: OwnerInfo;
      gym: GymInfo;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(data.token);
    setOwner(data.owner);
    setGym(data.gym);
    await refresh();
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken(null);
    setOwner(null);
    setGym(null);
    setConfig(null);
  };

  return (
    <AuthContext.Provider value={{ owner, gym, config, loading, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
