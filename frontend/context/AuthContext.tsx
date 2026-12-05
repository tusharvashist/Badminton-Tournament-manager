'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import { loginAccount, registerAccount, UnifiedRegisterPayload } from '@/lib/api';

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  phone?: string;
  role?: 'super_admin' | 'organizer' | 'player';
  dob?: string;
  gender?: string;
  state?: string;
  city?: string;
  club_name?: string | null;
}

interface AuthContextType {
  token: string | null;
  user: AuthUser | null;
  authReady: boolean;
  isSuperAdmin: boolean;
  isPlayer: boolean;
  isOrganizer: boolean;
  isAuthenticated: boolean;
  showModal: 'login' | 'signup' | null;
  openLoginModal: () => void;
  openSignupModal: () => void;
  closeAuthModal: () => void;
  login: (email: string, password: string, role?: 'organizer' | 'player') => Promise<AuthUser>;
  register: (
    fullNameOrPayload: string | UnifiedRegisterPayload,
    email?: string,
    phone?: string,
    password?: string
  ) => Promise<AuthUser>;
  updateAuthUser: (updated: Partial<AuthUser>) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function parseJwtPayload(token: string): Record<string, any> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const jsonStr = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

function isTokenExpired(payload: Record<string, any> | null): boolean {
  if (!payload) return true;
  if (typeof payload.exp === 'number') {
    return payload.exp * 1000 <= Date.now();
  }
  return false;
}

function mapResponseToAuthUser(res: any, fallbackEmail: string, explicitRole?: 'organizer' | 'player'): AuthUser {
  const respRole = res.role || explicitRole || (res.player ? 'player' : 'organizer');
  const rawUser = res.user || res.player || res.organizer || {};

  if (respRole === 'player') {
    return {
      id: String(rawUser.id || 'player-id'),
      email: rawUser.email || fallbackEmail,
      full_name: rawUser.full_name || fallbackEmail.split('@')[0],
      phone: rawUser.phone,
      role: 'player',
      dob: rawUser.dob ? String(rawUser.dob) : undefined,
      gender: rawUser.gender,
      state: rawUser.state,
      city: rawUser.city,
      club_name: rawUser.club_name,
    };
  }

  const emailLower = (rawUser.email || fallbackEmail).toLowerCase();
  const isSuper = emailLower.includes('admin');
  return {
    id: String(rawUser.id || ''),
    email: rawUser.email || fallbackEmail,
    full_name: rawUser.full_name || fallbackEmail.split('@')[0],
    phone: rawUser.phone,
    role: isSuper ? 'super_admin' : 'organizer',
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [showModal, setShowModal] = useState<'login' | 'signup' | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedToken = localStorage.getItem('shuttlepro_token');
      const savedEmail = localStorage.getItem('shuttlepro_email');
      const savedUserStr = localStorage.getItem('shuttlepro_user');
      const savedRole = localStorage.getItem('shuttlepro_role') as AuthUser['role'] | null;

      if (savedToken) {
        const claims = parseJwtPayload(savedToken);
        if (isTokenExpired(claims)) {
          localStorage.removeItem('shuttlepro_token');
          localStorage.removeItem('shuttlepro_email');
          localStorage.removeItem('shuttlepro_role');
          localStorage.removeItem('shuttlepro_user');
        } else {
          const claimEmail = typeof claims?.email === 'string' ? claims.email : '';
          const claimRole = claims?.role as AuthUser['role'] | undefined;
          const claimId = claims?.sub ? String(claims.sub) : '';

          setToken(savedToken);
          if (savedUserStr) {
            try {
              const parsed = JSON.parse(savedUserStr);
              setUser({
                ...parsed,
                email: parsed.email || claimEmail || savedEmail || '',
                role: parsed.role || claimRole || savedRole || 'organizer',
              });
            } catch {
              const fallbackEmail = claimEmail || savedEmail || '';
              if (fallbackEmail) {
                setUser({
                  id: claimId || 'saved-id',
                  email: fallbackEmail,
                  full_name: claims?.name || fallbackEmail.split('@')[0],
                  role: claimRole || savedRole || 'organizer',
                });
              }
            }
          } else {
            const fallbackEmail = claimEmail || savedEmail || '';
            if (fallbackEmail) {
              setUser({
                id: claimId || 'saved-id',
                email: fallbackEmail,
                full_name: claims?.name || fallbackEmail.split('@')[0],
                role: claimRole || savedRole || 'organizer',
              });
            }
          }
        }
      }
    } catch (e) {
      console.warn('Failed to read auth state from storage:', e);
    } finally {
      setAuthReady(true);
    }
  }, []);

  const persistSession = useCallback((accessToken: string, authUser: AuthUser) => {
    setToken(accessToken);
    setUser(authUser);
    if (typeof window !== 'undefined') {
      localStorage.setItem('shuttlepro_token', accessToken);
      localStorage.setItem('shuttlepro_email', authUser.email);
      localStorage.setItem('shuttlepro_role', authUser.role || 'organizer');
      localStorage.setItem('shuttlepro_user', JSON.stringify(authUser));
    }
  }, []);

  const login = useCallback(async (email: string, password: string, role?: 'organizer' | 'player'): Promise<AuthUser> => {
    const res = await loginAccount(email, password, role);
    if (!res.access_token) {
      throw new Error('Authentication failed: No access token received.');
    }
    const authUser = mapResponseToAuthUser(res, email, role);
    persistSession(res.access_token, authUser);
    setShowModal(null);
    return authUser;
  }, [persistSession]);

  const register = useCallback(async (
    fullNameOrPayload: string | UnifiedRegisterPayload,
    email?: string,
    phone?: string,
    password?: string
  ): Promise<AuthUser> => {
    const payload: UnifiedRegisterPayload =
      typeof fullNameOrPayload === 'string'
        ? {
            role: 'organizer',
            full_name: fullNameOrPayload,
            email: email || '',
            phone: phone || '',
            password: password || '',
          }
        : fullNameOrPayload;

    const res = await registerAccount(payload);
    if (res.access_token) {
      const authUser = mapResponseToAuthUser(res, payload.email, payload.role);
      persistSession(res.access_token, authUser);
      setShowModal(null);
      return authUser;
    }
    return await login(payload.email, payload.password, payload.role);
  }, [persistSession, login]);

  const updateAuthUser = useCallback((updated: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const changed = (Object.keys(updated) as Array<keyof AuthUser>).some(
        (k) => prev[k] !== updated[k]
      );
      if (!changed) return prev;
      const merged = { ...prev, ...updated };
      if (typeof window !== 'undefined') {
        localStorage.setItem('shuttlepro_user', JSON.stringify(merged));
      }
      return merged;
    });
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('shuttlepro_token');
      localStorage.removeItem('shuttlepro_email');
      localStorage.removeItem('shuttlepro_role');
      localStorage.removeItem('shuttlepro_user');
    }
  }, []);

  const openLoginModal = useCallback(() => setShowModal('login'), []);
  const openSignupModal = useCallback(() => setShowModal('signup'), []);
  const closeAuthModal = useCallback(() => setShowModal(null), []);

  const isPlayer = Boolean(token && user && user.email && user.role === 'player');
  const isSuperAdmin = Boolean(
    token &&
      user &&
      user.email &&
      user.role !== 'player' &&
      (user.role === 'super_admin' ||
        user.email.toLowerCase().includes('admin'))
  );
  const isOrganizer = Boolean(token && user && user.email && user.role !== 'player');
  const isAuthenticated = Boolean(token && user && user.email);

  const contextValue = useMemo(
    () => ({
      token,
      user,
      authReady,
      isSuperAdmin,
      isPlayer,
      isOrganizer,
      isAuthenticated,
      showModal,
      openLoginModal,
      openSignupModal,
      closeAuthModal,
      login,
      register,
      updateAuthUser,
      logout,
    }),
    [
      token,
      user,
      authReady,
      isSuperAdmin,
      isPlayer,
      isOrganizer,
      isAuthenticated,
      showModal,
      openLoginModal,
      openSignupModal,
      closeAuthModal,
      login,
      register,
      updateAuthUser,
      logout,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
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
