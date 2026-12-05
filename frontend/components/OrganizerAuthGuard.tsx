'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { fetchAdminTournaments } from '@/lib/api';

interface OrganizerAuthGuardProps {
  children: React.ReactNode;
}

export default function OrganizerAuthGuard({ children }: OrganizerAuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { authReady, token, isOrganizer, logout } = useAuth();
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const [failedAuth, setFailedAuth] = useState<boolean>(false);

  const isLoginRoute = pathname === '/admin/login';

  useEffect(() => {
    if (isLoginRoute || !authReady) return;

    const targetRedirect = `/login?role=organizer&redirect=${encodeURIComponent(pathname || '/admin')}`;

    if (!token || !isOrganizer) {
      setVerifiedToken(null);
      setFailedAuth(true);
      router.replace(targetRedirect);
      return;
    }

    if (verifiedToken === token) {
      setFailedAuth(false);
      return;
    }

    let cancelled = false;
    async function verifySession() {
      try {
        await fetchAdminTournaments(token!);
        if (!cancelled) {
          setVerifiedToken(token!);
          setFailedAuth(false);
        }
      } catch (err: any) {
        if (cancelled) return;
        if (err?.status === 401 || err?.status === 403) {
          logout();
          setVerifiedToken(null);
          setFailedAuth(true);
          router.replace(targetRedirect);
        } else {
          // Allow child view to surface non-auth API/network errors without stripping token
          setVerifiedToken(token!);
          setFailedAuth(false);
        }
      }
    }

    verifySession();
    return () => {
      cancelled = true;
    };
  }, [isLoginRoute, authReady, token, isOrganizer, pathname, router, logout, verifiedToken]);

  if (isLoginRoute) {
    return <>{children}</>;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-300">
        <div className="w-10 h-10 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin mb-4" />
        <p className="text-xs font-medium text-slate-400">Verifying organizer session...</p>
      </div>
    );
  }

  if (!token || !isOrganizer || failedAuth) {
    return null;
  }

  if (verifiedToken !== token) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-300">
        <div className="w-10 h-10 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin mb-4" />
        <p className="text-xs font-medium text-slate-400">Verifying organizer session...</p>
      </div>
    );
  }

  return <>{children}</>;
}
