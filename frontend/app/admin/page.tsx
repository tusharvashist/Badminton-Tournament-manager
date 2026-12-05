'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Trophy,
  Plus,
  Calendar,
  MapPin,
  ExternalLink,
  Shield,
  Layers,
  Sparkles,
  LogOut,
  ChevronRight,
  AlertCircle
} from 'lucide-react';
import { fetchAdminTournaments, Tournament } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

export default function AdminDashboardRoot() {
  const router = useRouter();
  const { token, user, isOrganizer, logout } = useAuth();
  const organizerEmail = isOrganizer && user?.email ? user.email : '';
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !isOrganizer) return;

    async function loadTournaments() {
      try {
        setLoading(true);
        const data = await fetchAdminTournaments(token!);
        setTournaments(data || []);
      } catch (err: any) {
        console.error('Failed to load organizer tournaments:', err);
        if (
          err.status === 401 ||
          err.status === 403 ||
          err.message?.includes('401') ||
          err.message?.toLowerCase().includes('credentials')
        ) {
          logout();
          router.replace('/login?role=organizer&redirect=/admin');
          return;
        }
        setErrorMsg(err.message || 'Failed to fetch tournaments.');
      } finally {
        setLoading(false);
      }
    }

    loadTournaments();
  }, [token, isOrganizer, logout, router]);

  const handleSignOut = () => {
    logout();
    router.replace('/login?role=organizer');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-black">
      {/* Top Header */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
              <Trophy className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <span className="text-base font-black text-white">
                Shuttle<span className="text-emerald-400">Pro</span>
              </span>
              <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-mono text-slate-400 border border-slate-700">
                Organizer Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {organizerEmail && (
              <span className="text-xs text-slate-400 font-medium hidden sm:inline">
                Signed in as <strong className="text-white">{organizerEmail}</strong>
              </span>
            )}
            <Link
              href="/admin/tournaments/new"
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
            >
              <Plus className="w-4 h-4" />
              <span>Create Tournament</span>
            </Link>
            <button
              onClick={handleSignOut}
              title="Sign Out"
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white transition flex items-center gap-1 text-xs"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
        {/* Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              My Tournaments
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Manage your tournament registrations, verify UPI payments, and generate knockout draws.
            </p>
          </div>

          <Link
            href="/admin/tournaments/new"
            className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition flex items-center gap-2 shadow-lg shadow-emerald-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Host New Tournament</span>
          </Link>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-3 mb-6">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Loading Spinner */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center">
            <div className="w-10 h-10 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin mb-4" />
            <p className="text-xs text-slate-400">Loading your tournaments...</p>
          </div>
        ) : tournaments.length === 0 ? (
          /* Empty State */
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-3xl p-10 sm:p-16 text-center max-w-2xl mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-4">
              <Trophy className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">No Tournaments Created Yet</h3>
            <p className="text-xs sm:text-sm text-slate-400 mb-6 max-w-md mx-auto">
              Launch your first tournament in under a minute with zero-commission UPI payments,
              37 veterans and open categories, and automated BWF bracket seeding.
            </p>
            <Link
              href="/admin/tournaments/new"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/20 transition"
            >
              <Sparkles className="w-4 h-4" />
              <span>Create Your First Tournament</span>
            </Link>
          </div>
        ) : (
          /* Tournaments Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {tournaments.map((t) => {
              const statusColor =
                t.status === 'DRAWS_LIVE'
                  ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                  : t.status === 'OPEN'
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  : t.status === 'COMPLETED'
                  ? 'bg-blue-500/20 text-blue-400 border-blue-500/30'
                  : 'bg-slate-700/40 text-slate-400 border-slate-700';

              return (
                <div
                  key={t.id || t.slug}
                  className="bg-slate-900/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 flex flex-col justify-between transition-all hover:shadow-xl group"
                >
                  <div>
                    {/* Status & Category Count */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wider uppercase border ${statusColor}`}>
                        {t.status.replace('_', ' ')}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {t.categories?.length || 0} Categories
                      </span>
                    </div>

                    {/* Title */}
                    <h2 className="text-base font-bold text-white group-hover:text-emerald-400 transition-colors line-clamp-2 mb-3">
                      {t.title}
                    </h2>

                    {/* Meta info */}
                    <div className="space-y-1.5 text-xs text-slate-400 mb-5">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="truncate">{t.venue_name || t.venue || 'Venue TBD'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>
                          {t.start_date}{t.city ? ` • ${t.city}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-4 border-t border-slate-800/80 flex items-center gap-2">
                    <Link
                      href={`/admin/tournaments/${t.slug}`}
                      className="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 border border-slate-700"
                    >
                      <Shield className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Console</span>
                    </Link>

                    <Link
                      href={`/t/${t.slug}`}
                      target="_blank"
                      className="p-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white transition"
                      title="View Public Storefront"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
