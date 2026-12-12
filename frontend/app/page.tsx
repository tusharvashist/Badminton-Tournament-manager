'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  Trophy,
  Calendar,
  MapPin,
  Clock,
  ArrowRight,
  Shield,
  Search,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import { fetchTournaments, Tournament } from '@/lib/api';
import { formatDate, formatFriendlyError } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { TournamentStatusBadge } from '@/components/StatusBadge';
import LoadingState from '@/components/LoadingState';
import InlineAlert from '@/components/InlineAlert';

export default function PlatformDiscoveryHomePage() {
  const { isOrganizer, isPlayer } = useAuth();
  const hostTournamentHref = isOrganizer
    ? '/admin/tournaments/new'
    : '/login?role=organizer&redirect=/admin/tournaments/new';
  const adminDashboardHref = isOrganizer
    ? '/admin'
    : '/login?role=organizer&redirect=/admin';

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'DRAWS_LIVE' | 'COMPLETED'>('ALL');

  const loadTournaments = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const data = await fetchTournaments();
      setTournaments(data);
    } catch (err: any) {
      console.error('Failed to load tournaments:', err);
      setLoadError(formatFriendlyError(err, 'Unable to load tournaments right now.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTournaments();
  }, [loadTournaments]);

  const cities = useMemo(() => {
    const dynamic = Array.from(
      new Set(tournaments.map((t) => (t.city || '').trim()).filter(Boolean))
    );
    const defaults = ['Gurgaon', 'New Delhi', 'Noida', 'Bangalore', 'Mumbai'];
    return ['ALL', ...Array.from(new Set([...dynamic, ...defaults]))];
  }, [tournaments]);

  const filteredTournaments = useMemo(() => {
    return tournaments.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;

      if (selectedCity !== 'ALL') {
        const target = selectedCity.toLowerCase();
        const matches =
          (t.city || '').toLowerCase().includes(target) ||
          (t.venue || '').toLowerCase().includes(target) ||
          (t.venue_name || '').toLowerCase().includes(target) ||
          (t.title || '').toLowerCase().includes(target);
        if (!matches) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          (t.title || '').toLowerCase().includes(q) ||
          (t.venue || '').toLowerCase().includes(q) ||
          (t.city || '').toLowerCase().includes(q) ||
          (t.slug || '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [tournaments, statusFilter, selectedCity, searchQuery]);

  const stats = useMemo(() => {
    const totalTournaments = tournaments.length;
    const totalCategories = tournaments.reduce((acc, t) => acc + (t.categories?.length || 0), 0);
    const uniqueCitiesCount = new Set(
      tournaments.map((t) => (t.city || '').trim().toLowerCase()).filter(Boolean)
    ).size;
    return { totalTournaments, totalCategories, uniqueCitiesCount };
  }, [tournaments]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Compact Header & Search */}
      <section className="border-b border-slate-800/80 bg-slate-900/50 py-8 sm:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              Badminton Tournaments &amp; Draws
            </h1>
            <p className="text-sm sm:text-base text-slate-400">
              Browse active events, verify age eligibility, register online, and track live draws.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 max-w-3xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search tournament, venue, or city..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[44px] bg-slate-950 text-white pl-10 pr-4 py-2.5 rounded-xl border border-slate-800 focus:border-emerald-500 focus:outline-none text-sm placeholder:text-slate-500"
              />
            </div>

            <div className="flex gap-2">
              <select
                aria-label="Filter by city"
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                className="flex-1 sm:flex-none min-h-[44px] bg-slate-950 text-white px-3.5 py-2.5 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
              >
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c === 'ALL' ? 'All Cities' : c}
                  </option>
                ))}
              </select>

              {(searchQuery || selectedCity !== 'ALL' || statusFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCity('ALL');
                    setStatusFilter('ALL');
                  }}
                  className="min-h-[44px] px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 transition"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            <span>
              <strong className="text-white font-bold">{stats.totalTournaments}</strong> Tournaments
            </span>
            <span className="text-slate-700">•</span>
            <span>
              <strong className="text-white font-bold">{stats.totalCategories}</strong> Categories
            </span>
            <span className="text-slate-700">•</span>
            <span>
              <strong className="text-white font-bold">{stats.uniqueCitiesCount}</strong> Cities
            </span>
            <span className="text-slate-700">•</span>
            <span className="text-emerald-400 font-medium">Direct UPI (0% fee)</span>
          </div>
        </div>
      </section>

      {/* Tournament Grid */}
      <section className="py-6 sm:py-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full flex-1 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
          <div className="text-sm text-slate-400">
            Showing <strong className="text-white">{filteredTournaments.length}</strong>{' '}
            tournament{filteredTournaments.length === 1 ? '' : 's'}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {([
              { id: 'ALL', label: 'All' },
              { id: 'OPEN', label: 'Open' },
              { id: 'DRAWS_LIVE', label: 'Draws Live' },
              { id: 'COMPLETED', label: 'Completed' },
            ] as const).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`min-h-[44px] sm:min-h-[36px] text-xs px-3.5 py-2 rounded-xl font-semibold whitespace-nowrap transition ${
                  statusFilter === st.id
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {loading && <LoadingState label="Loading tournaments..." />}

        {!loading && loadError && (
          <div className="py-10 px-6 bg-slate-900/60 rounded-2xl border border-slate-800 max-w-lg mx-auto text-center space-y-4">
            <InlineAlert variant="error" className="text-left">
              {loadError}
            </InlineAlert>
            <button
              type="button"
              onClick={loadTournaments}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-xl transition"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Loading
            </button>
          </div>
        )}

        {!loading && !loadError && filteredTournaments.length === 0 && (
          <div className="py-12 px-6 text-center bg-slate-900/50 rounded-2xl border border-slate-800">
            <Trophy className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            {tournaments.length === 0 ? (
              <>
                <h2 className="text-base font-bold text-white mb-1">No tournaments available yet</h2>
                <p className="text-xs text-slate-400 max-w-md mx-auto mb-5">
                  Organizers can create a tournament to open registrations and publish draws.
                </p>
                <Link
                  href={hostTournamentHref}
                  className="min-h-[44px] inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold px-5 py-2.5 rounded-xl transition"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>
                    {isPlayer
                      ? 'Switch to Organizer to Host'
                      : isOrganizer
                      ? 'Create Tournament'
                      : 'Host a Tournament'}
                  </span>
                </Link>
              </>
            ) : (
              <>
                <h2 className="text-base font-bold text-white mb-1">No matching tournaments</h2>
                <p className="text-xs text-slate-400 max-w-md mx-auto mb-5">
                  Try clearing your search or changing the city and status filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCity('ALL');
                    setStatusFilter('ALL');
                  }}
                  className="min-h-[44px] px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl border border-slate-700 transition"
                >
                  Clear Filters
                </button>
              </>
            )}
          </div>
        )}

        {!loading && !loadError && filteredTournaments.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredTournaments.map((tourney) => {
              const categories = tourney.categories || [];
              const catCount = categories.length;

              return (
                <article
                  key={tourney.id}
                  className="bg-slate-900/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 flex flex-col justify-between gap-5 transition min-w-0"
                >
                  <div className="space-y-3.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <TournamentStatusBadge status={tourney.status} />
                      <span className="text-xs text-slate-400 shrink-0">
                        {catCount} {catCount === 1 ? 'category' : 'categories'}
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-white leading-snug line-clamp-2">
                      {tourney.title}
                    </h2>

                    <div className="space-y-2 text-xs text-slate-300">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span className="line-clamp-1">
                          {tourney.venue_name || tourney.venue}
                          {tourney.city &&
                          !(tourney.venue_name || tourney.venue || '')
                            .toLowerCase()
                            .includes(tourney.city.toLowerCase())
                            ? `, ${tourney.city}`
                            : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-slate-400">
                        <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>
                          {formatDate(tourney.start_date)} – {formatDate(tourney.end_date)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-slate-400">
                        <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>Cutoff: {formatDate(tourney.age_cutoff_date)}</span>
                      </div>
                    </div>

                    {catCount > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {categories.slice(0, 4).map((cat) => (
                          <span
                            key={cat.id || cat.code}
                            className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-300 text-[11px] font-mono"
                          >
                            {cat.code}
                          </span>
                        ))}
                        {catCount > 4 && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[11px] font-mono">
                            +{catCount - 4}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-800/80">
                    <Link
                      href={`/t/${tourney.slug}`}
                      className="min-h-[44px] flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-3 rounded-xl transition"
                    >
                      <span>Register</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                    <Link
                      href={`/t/${tourney.slug}/draws`}
                      className="min-h-[44px] flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs px-3 rounded-xl border border-slate-700 transition"
                    >
                      <Trophy className="w-3.5 h-3.5 text-amber-400" />
                      <span>Draws</span>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Subtle Organizer Footer CTA */}
      <section className="border-t border-slate-800/80 bg-slate-900/40 py-8 sm:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-white">Organizing a tournament?</h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Set up categories, accept direct UPI payments, and publish seeded knockout draws.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href={hostTournamentHref}
              className="min-h-[44px] bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl inline-flex items-center justify-center gap-2 transition"
            >
              <PlusCircle className="w-4 h-4" />
              <span>
                {isPlayer
                  ? 'Switch to Organizer'
                  : isOrganizer
                  ? 'Create Tournament'
                  : 'Host Tournament'}
              </span>
            </Link>
            <Link
              href={adminDashboardHref}
              className="min-h-[44px] bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl border border-slate-700 inline-flex items-center justify-center gap-2 transition"
            >
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>Organizer Console</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
