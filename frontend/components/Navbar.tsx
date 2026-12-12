'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Trophy,
  Shield,
  PlusCircle,
  Lock,
  UserPlus,
  LogOut,
  Sparkles,
  Users,
  User,
  Menu,
  X,
} from 'lucide-react';
import { fetchHealth, HealthResponse } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import AuthModal from '@/components/AuthModal';

export default function Navbar() {
  const pathname = usePathname();
  const {
    user,
    isSuperAdmin,
    isPlayer,
    isOrganizer,
    isAuthenticated,
    openLoginModal,
    openSignupModal,
    logout,
  } = useAuth();

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Poll health ONLY if user is a Super Admin
  useEffect(() => {
    if (!isSuperAdmin) return;

    let isMounted = true;
    async function check() {
      try {
        const data = await fetchHealth();
        if (isMounted) setHealth(data);
      } catch {
        if (isMounted) setHealth(null);
      } finally {
        if (isMounted) setLoadingHealth(false);
      }
    }
    check();
    const interval = setInterval(check, 15000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isSuperAdmin]);

  const isDbConnected = health?.database?.connected;
  const hostHref = isOrganizer
    ? '/admin/tournaments/new'
    : '/login?role=organizer&redirect=/admin/tournaments/new';

  const navLinkClass = (active: boolean) =>
    `min-h-[44px] md:min-h-0 flex items-center text-sm md:text-xs sm:text-sm font-semibold px-3 md:px-2.5 py-2 md:py-1.5 rounded-xl md:rounded-lg transition-colors whitespace-nowrap ${
      active
        ? 'text-emerald-400 bg-slate-800/80'
        : 'text-slate-300 hover:text-white hover:bg-slate-800/40'
    }`;

  return (
    <>
      <header className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 text-slate-100 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0 min-h-[44px]">
            <div className="w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center text-slate-950 font-black">
              <Trophy className="w-5 h-5 text-slate-950" />
            </div>
            <span className="font-black text-white text-base sm:text-lg tracking-tight">
              Shuttle<span className="text-emerald-400">Pro</span>
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1.5">
            <Link href="/" className={navLinkClass(pathname === '/')}>
              Tournaments
            </Link>
            <Link
              href="/players"
              className={`${navLinkClass(Boolean(pathname?.startsWith('/players')))} inline-flex items-center gap-1.5`}
            >
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              Players
            </Link>
            {isPlayer && (
              <Link
                href="/player/dashboard"
                className={`${navLinkClass(Boolean(pathname?.startsWith('/player')))} inline-flex items-center gap-1.5`}
              >
                <User className="w-3.5 h-3.5 text-emerald-400" />
                My Hub
              </Link>
            )}
            {isAuthenticated && !isPlayer && (
              <Link
                href="/admin"
                className={`${navLinkClass(Boolean(pathname?.startsWith('/admin')))} inline-flex items-center gap-1.5`}
              >
                <Shield className="w-3.5 h-3.5 text-emerald-400" />
                Admin Console
              </Link>
            )}
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {!isPlayer && (
              <Link
                href={hostHref}
                className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold px-3.5 py-2 rounded-xl transition shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Host Tournament</span>
                <span className="sm:hidden">Host</span>
              </Link>
            )}

            {isSuperAdmin && (
              <Link
                href="/health"
                className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:border-amber-400 transition shrink-0"
                title={
                  loadingHealth
                    ? 'Probing PostgreSQL...'
                    : isDbConnected
                    ? `PostgreSQL Connected (${health?.database.latency_ms}ms)`
                    : 'PostgreSQL Disconnected'
                }
              >
                <span
                  className={`inline-flex rounded-full h-2 w-2 ${
                    isDbConnected ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                />
                <span>{loadingHealth ? 'DB...' : isDbConnected ? 'DB Active' : 'DB Degraded'}</span>
              </Link>
            )}

            {isAuthenticated && user?.email ? (
              <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-800">
                <div className="text-right leading-tight max-w-[140px]">
                  <div className="text-xs font-semibold text-white truncate flex items-center justify-end gap-1">
                    {isSuperAdmin && <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />}
                    <span className="truncate">{user.full_name || user.email}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">{user.email}</div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  title="Sign Out"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-slate-700 text-xs font-semibold transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-1.5 pl-2 border-l border-slate-800">
                <button
                  type="button"
                  onClick={openLoginModal}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition"
                >
                  <Lock className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={openSignupModal}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Sign Up</span>
                </button>
              </div>
            )}

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 border border-slate-700 text-slate-200 hover:text-white"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-800 bg-slate-900 px-4 py-3 space-y-2">
            <div className="flex flex-col gap-1">
              <Link href="/" className={navLinkClass(pathname === '/')}>
                Tournaments
              </Link>
              <Link href="/players" className={navLinkClass(Boolean(pathname?.startsWith('/players')))}>
                Players Directory
              </Link>
              {isPlayer && (
                <Link
                  href="/player/dashboard"
                  className={navLinkClass(Boolean(pathname?.startsWith('/player')))}
                >
                  My Hub
                </Link>
              )}
              {isAuthenticated && !isPlayer && (
                <Link
                  href="/admin"
                  className={navLinkClass(Boolean(pathname?.startsWith('/admin')))}
                >
                  Admin Console
                </Link>
              )}
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
              {isAuthenticated && user?.email ? (
                <>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {user.full_name || user.email}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{user.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={logout}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-200 hover:text-rose-300 border border-slate-700 text-xs font-semibold shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2 w-full">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openLoginModal();
                    }}
                    className="min-h-[44px] py-2.5 rounded-xl bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold"
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openSignupModal();
                    }}
                    className="min-h-[44px] py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
                  >
                    Sign Up
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <AuthModal />
    </>
  );
}
