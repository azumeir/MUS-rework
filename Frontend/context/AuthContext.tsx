'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { SESSION_EXPIRED_EVENT } from '@/lib/api';
import { homePathFor } from '@/lib/roles';
import { User, UserRole } from '@/lib/types';

const PERSONAL_KEYS = ['musCart', 'mus_community_draft'];

const clearStoredSession = () => {
  localStorage.removeItem('musAuthToken');
  localStorage.removeItem('musAuthUser');
};

const isTokenExpired = (token: string) => {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).exp * 1000 <= Date.now();
  } catch {
    return true;
  }
};

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  role: UserRole | null;
  loading: boolean;
  sessionExpired: boolean;
  login: (token: string, user: User, redirectPath?: string) => void;
  logout: () => void;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  const router = useRouter();

  useEffect(() => {
    try {
      const storedToken = localStorage.getItem('musAuthToken');
      const storedUser = localStorage.getItem('musAuthUser');
      if (storedToken && isTokenExpired(storedToken)) {
        clearStoredSession();
        setSessionExpired(window.location.pathname !== '/');
      } else if (storedToken && storedUser) {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
      }
    } catch (e) {
      console.warn('Failed to parse local auth data:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleExpiredSession = () => {
      clearStoredSession();
      setToken(null);
      setUser(null);
      setSessionExpired(true);
      router.replace('/');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpiredSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpiredSession);
  }, [router]);

  const userId = user?.id ?? null;
  useEffect(() => {
    if (loading) return;
    const followOtherTab = (event: StorageEvent) => {
      if (event.key !== 'musAuthUser') return;
      const nextUserId = event.newValue ? JSON.parse(event.newValue).id : null;
      if (nextUserId !== userId) window.location.reload();
    };
    window.addEventListener('storage', followOtherTab);
    return () => window.removeEventListener('storage', followOtherTab);
  }, [loading, userId]);

  const login = (newToken: string, newUser: User, customRedirect?: string) => {
    localStorage.setItem('musAuthToken', newToken);
    localStorage.setItem('musAuthUser', JSON.stringify(newUser));
    setToken(newToken);
    setSessionExpired(false);
    setUser(newUser);

    router.replace(customRedirect || homePathFor(newUser.role));
  };

  const logout = () => {
    clearStoredSession();
    PERSONAL_KEYS.forEach((key) => localStorage.removeItem(key));
    setToken(null);
    setUser(null);
    setSessionExpired(false);
    router.replace('/');
  };

  const role = user?.role || null;
  const isAuthenticated = Boolean(token && user);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        role,
        loading,
        sessionExpired,
        login,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
