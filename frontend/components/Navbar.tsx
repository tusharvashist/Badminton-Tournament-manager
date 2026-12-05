'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Trophy,
  Activity,
  Shield,
  PlusCircle,
  Lock,
  UserPlus,
  LogOut,
  Sparkles,
  UserCheck,
  Users,
  User
} from 'lucide-react';
import { fetchHealth, HealthResponse } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import AuthModal from '@/components/AuthModal';

export default function Navbar() {
  const pathname = usePathname();
  const { user, isSuperAdmin, isPlayer, isOrganizer, isAuthenticated, openLoginModal, openSignupModal, logout } = useAuth();

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(true);

  // Poll health ONLY if user is a Super Admin
  useEffect(() => {
    if (!isSuperAdmin) return;

    let isMounted = true;
    async function check() {
      try {
        const data = await fetchHealth();
        if (isMounted) setHealth(data);
      } catch (err) {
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

  return (
    <>
      <header className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 text-slate-100 shadow-md print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-emerald-500/20 group-hover:scale-105 transition-transform">
              <Trophy className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <div className="font-black text-white leading-tight flex items-center gap-1.5 text-base sm:text-lg tracking-tight">
                Shuttle<span className="text-emerald-400">Pro</span>
                <span className="text-[9px] sm:text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded uppercase tracking-wider hidden xs:inline-block">
                  Multi-Tenant
                </span>
              </div>
              <p className="text-[10px] text-slate-400 hidden sm:block font-mono tracking-wider">TOURNAMENT ENGINE & DRAWS</p>
            </div>
          </Link>

          {/* Navigation links & Actions */}
          <div className="flex items-center gap-1.5 sm:gap-3">
            <Link
              href="/"
              className={`text-xs sm:text-sm font-semibold transition-colors px-2.5 py-1.5 rounded-lg ${
                pathname === '/' ? 'text-emerald-400 bg-slate-800/80' : 'text-slate-300 hover:text-white hover:bg-slate-800/40'
              }`}
            >
              Tournaments
            </Link>

            <Link
              href="/players"
              className={`text-xs sm:text-sm font-semibold transition-colors px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 ${
                pathname?.startsWith('/players') ? 'text-emerald-400 bg-slate-800/80' : 'text-slate-300 hover:text-white hover:bg-slate-800/40'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-emerald-400 hidden sm:inline" />
              Players
            </Link>

            {/* Player Hub Link (When logged in as Player) */}
            {isPlayer && (
              <Link
                href="/player/dashboard"
                className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors px-3 py-1.5 rounded-lg ${
                  pathname?.startsWith('/player') ? 'text-emerald-400 bg-slate-800/80' : 'text-slate-300 hover:text-white hover:bg-slate-800/40'
                }`}
              >
                <User className="w-3.5 h-3.5 text-emerald-400" />
                My Hub
              </Link>
            )}

            {/* Organizer Dashboard Link (Only visible if logged in as Organizer/Admin) */}
            {isAuthenticated && !isPlayer && (
              <Link
                href="/admin"
                className={`hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold transition-colors px-3 py-1.5 rounded-lg ${
                  pathname?.startsWith('/admin') ? 'text-emerald-400 bg-slate-800/80' : 'text-slate-300 hover:text-white hover:bg-slate-800/40'
                }`}
              >
                <Shield className="w-3.5 h-3.5 text-emerald-400" />
                Admin Dashboard
              </Link>
            )}

            {!isPlayer && (
              <Link
                href={isOrganizer ? '/admin/tournaments/new' : '/login?role=organizer&redirect=/admin/tournaments/new'}
                className="inline-flex items-center gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs sm:text-sm font-bold px-3 py-1.5 rounded-xl shadow-md shadow-emerald-500/20 transition-all hover:scale-105 active:scale-95 shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Host Tournament</span>
                <span className="sm:hidden">Host</span>
              </Link>
            )}

            {/* ------------------------------------------------------------- */}
            {/* SUPER ADMIN ONLY: Database Connection Health Status Badge     */}
            {/* ------------------------------------------------------------- */}
            {isSuperAdmin && (
              <Link
                href="/health"
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border border-amber-500/40 bg-amber-500/10 text-amber-300 transition-all hover:border-amber-400 shrink-0"
                title={
                  loadingHealth
                    ? 'Super Admin: Probing PostgreSQL...'
                    : isDbConnected
                    ? `Super Admin: PostgreSQL Connected (${health?.database.latency_ms}ms)`
                    : 'Super Admin: PostgreSQL Disconnected'
                }
              >
                <span className="relative flex h-2 w-2">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      isDbConnected ? 'bg-emerald-400' : 'bg-red-400'
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      isDbConnected ? 'bg-emerald-500' : 'bg-red-500'
                    }`}
                  />
                </span>
                <span className="text-[10px] font-bold">
                  {loadingHealth ? 'DB...' : isDbConnected ? 'DB Active (Super Admin)' : 'DB Degraded'}
                </span>
              </Link>
            )}

            {/* ------------------------------------------------------------- */}
            {/* AUTHENTICATION CONTROLS (VISIBLE ON ALL PAGES)                */}
            {/* ------------------------------------------------------------- */}
            {isAuthenticated && user?.email ? (
              <div className="flex items-center gap-1.5 sm:gap-2 pl-1 sm:pl-2 border-l border-slate-800">
                {/* Profile Badge */}
                <div className="hidden sm:flex flex-col items-end leading-tight">
                  <div className="text-xs font-bold text-white flex items-center gap-1">
                    {isSuperAdmin && <Sparkles className="w-3 h-3 text-amber-400" />}
                    <span>{user.full_name || user.email}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate max-w-[140px]">
                    {user.email}
                  </div>
                </div>

                {/* Sign Out Button */}
                <button
                  type="button"
                  onClick={logout}
                  title="Sign Out"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-red-500/20 text-slate-300 hover:text-red-400 border border-slate-700/60 hover:border-red-500/40 text-xs font-bold transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1 sm:gap-2 pl-1 sm:pl-2 border-l border-slate-800">
                {/* Sign In Button */}
                <button
                  type="button"
                  onClick={openLoginModal}
                  className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-bold transition"
                >
                  <Lock className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Sign In</span>
                </button>

                {/* Sign Up Button */}
                <button
                  type="button"
                  onClick={openSignupModal}
                  className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider transition shadow-sm"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Sign Up</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Global Auth Modal for Sign In and Sign Up */}
      <AuthModal />
    </>
  );
}
