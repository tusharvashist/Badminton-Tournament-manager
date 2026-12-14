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
  Users,
  Settings,
} from 'lucide-react';
import { fetchAdminTournaments, Tournament } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { formatDate, formatFriendlyError } from '@/lib/utils';
import { TournamentStatusBadge } from '@/components/StatusBadge';
import InlineAlert from '@/components/InlineAlert';
import LoadingState from '@/components/LoadingState';

export default function AdminDashboardRoot() {
  const router = useRouter();
  const { token, isOrganizer, logout } = useAuth();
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
        setErrorMsg(formatFriendlyError(err, 'Could not load tournaments.'));
      } finally {
        setLoading(false);
      }
    }

    loadTournaments();
  }, [token, isOrganizer, logout, router]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              My Tournaments
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Manage entries, verify UPI payments, and publish knockout draws.
            </p>
          </div>

          <Link
            href="/admin/tournaments/new"
            className="min-h-[44px] self-start sm:self-auto px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-bold transition inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Create Tournament</span>
          </Link>
        </div>

        {errorMsg && (
          <InlineAlert variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </InlineAlert>
        )}

        {loading ? (
          <LoadingState label="Loading your tournaments..." />
        ) : tournaments.length === 0 ? (
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-10 text-center max-w-lg mx-auto space-y-3">
            <Trophy className="w-10 h-10 text-emerald-400 mx-auto" />
            <h2 className="text-lg font-bold text-white">No tournaments yet</h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Create your first tournament to open player registrations and manage draws.
            </p>
            <Link
              href="/admin/tournaments/new"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition"
            >
              <Plus className="w-4 h-4" />
              <span>Create Tournament</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {tournaments.map((t) => (
              <article
                key={t.id || t.slug}
                className="bg-slate-900/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 flex flex-col justify-between gap-4 transition"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <TournamentStatusBadge status={t.status} />
                    <span className="text-xs text-slate-400">
                      {t.league_mode === 'POOL_TEAMS'
                        ? `3-Pool League (${t.pool_size || 6}/pool)`
                        : `${t.categories?.length || 0} categories`}
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-white line-clamp-2">{t.title}</h2>

                  <div className="space-y-1.5 text-xs text-slate-400">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">
                        {t.venue_name || t.venue || 'Venue TBD'}
                        {t.city && !(t.venue_name || t.venue || '').includes(t.city) ? `, ${t.city}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>{formatDate(t.start_date)}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
                  <Link
                    href={
                      t.league_mode === 'POOL_TEAMS'
                        ? `/admin/tournaments/${t.slug}/league`
                        : `/admin/tournaments/${t.slug}`
                    }
                    className="min-h-[44px] flex-1 min-w-[100px] py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition inline-flex items-center justify-center gap-1.5"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>{t.league_mode === 'POOL_TEAMS' ? 'League Console' : 'Manage'}</span>
                  </Link>
                  <Link
                    href={`/admin/tournaments/${t.slug}/edit`}
                    className="min-h-[44px] py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition inline-flex items-center gap-1"
                    title="Edit Tournament Settings"
                  >
                    <Settings className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Edit Settings</span>
                  </Link>
                  <Link
                    href={`/admin/tournaments/${t.slug}/players`}
                    className="min-h-[44px] py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition inline-flex items-center gap-1"
                    title="Players & Fees Roster"
                  >
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Roster</span>
                  </Link>
                  <Link
                    href={`/t/${t.slug}`}
                    target="_blank"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white transition"
                    title="Public Storefront"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
