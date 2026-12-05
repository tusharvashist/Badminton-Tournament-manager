'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Trophy,
  Calendar,
  MapPin,
  Users,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  Shield,
  Layers,
  Activity,
  Search,
  Filter,
  PlusCircle,
  Copy,
  Flame,
  Award,
  ChevronRight,
  Check,
  Zap,
  Globe,
  SlidersHorizontal
} from 'lucide-react';
import { fetchTournaments, Tournament } from '@/lib/api';
import { formatDate, formatCurrency } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';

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

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'DRAWS_LIVE' | 'COMPLETED'>('ALL');

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const data = await fetchTournaments();
        setTournaments(data);
      } catch (err) {
        console.error('Failed to load tournaments:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // Cities extracted from loaded tournaments + standard hubs
  const cities = useMemo(() => {
    const list = ['ALL', 'Gurgaon', 'New Delhi', 'Noida', 'Bangalore', 'Mumbai'];
    return list;
  }, []);

  // Filtered tournament list
  const filteredTournaments = useMemo(() => {
    return tournaments.filter((t) => {
      // Status filter
      if (statusFilter !== 'ALL' && t.status !== statusFilter) {
        return false;
      }
      // City filter
      if (selectedCity !== 'ALL') {
        const cityLower = (t.city || '').toLowerCase();
        const venueLower = (t.venue || '').toLowerCase();
        const venueNameLower = (t.venue_name || '').toLowerCase();
        const titleLower = (t.title || '').toLowerCase();
        const target = selectedCity.toLowerCase();
        if (
          !cityLower.includes(target) &&
          !venueLower.includes(target) &&
          !venueNameLower.includes(target) &&
          !titleLower.includes(target)
        ) {
          return false;
        }
      }
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = (t.title || '').toLowerCase().includes(q);
        const matchVenue = (t.venue || '').toLowerCase().includes(q);
        const matchSlug = (t.slug || '').toLowerCase().includes(q);
        if (!matchTitle && !matchVenue && !matchSlug) return false;
      }
      return true;
    });
  }, [tournaments, statusFilter, selectedCity, searchQuery]);

  // Aggregate Stats (strictly derived from live PostgreSQL tournaments)
  const stats = useMemo(() => {
    const totalTournaments = tournaments.length;
    const totalCategories = tournaments.reduce((acc, t) => acc + (t.categories?.length || 0), 0);
    const uniqueCitiesCount = new Set(
      tournaments.map((t) => (t.city || '').trim().toLowerCase()).filter(Boolean)
    ).size;
    return {
      tournamentsCount: `${totalTournaments}`,
      categoriesCount: `${totalCategories}`,
      citiesCount: `${uniqueCitiesCount}`
    };
  }, [tournaments]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-white">
      {/* 1. TOP ANNOUNCEMENT TICKER */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 text-white text-xs py-2 px-4 text-center font-medium flex items-center justify-center gap-2 shadow-inner">
        <Sparkles className="w-3.5 h-3.5 animate-pulse text-amber-300" />
        <span>India&apos;s National Badminton Tournament Portal: Veteran Age Cutoffs, 1-Click Multi-Category Checkout &amp; Courtside Live Scoring</span>
        <span className="hidden md:inline bg-black/20 rounded-full px-2 py-0.5 text-[10px] uppercase font-bold tracking-wider">Zero Gateway Fees</span>
      </div>

      {/* 2. MARATHON-PORTAL STYLE HERO SECTION */}
      <section className="relative overflow-hidden pt-12 pb-16 md:pt-16 md:pb-24 border-b border-slate-800 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-900/20 via-transparent to-transparent pointer-events-none" />
        <div className="absolute top-1/4 right-5 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 left-5 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="text-center max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 bg-slate-800/90 border border-slate-700/80 rounded-full px-3.5 py-1.5 text-xs font-semibold text-emerald-300 mb-6 shadow-sm">
              <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              <span>Official Badminton Championship Directory 2026–2027</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-tight sm:leading-none mb-6">
              Compete in India&apos;s <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">Premier Badminton</span> Tournaments
            </h1>

            <p className="text-slate-300 text-base sm:text-lg mb-8 leading-relaxed max-w-2xl mx-auto">
              Find verified veteran, junior, and open badminton championships. Precise cutoff age checks, 1-click multi-category checkout, and courtside live score tracking.
            </p>

            {/* SEARCH & DISCOVERY BAR */}
            <div className="bg-slate-900/90 border border-slate-700/80 p-2 sm:p-2.5 rounded-2xl shadow-2xl max-w-2xl mx-auto mb-10 flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search by tournament name, venue, or academy..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-800/80 text-white pl-11 pr-4 py-2.5 rounded-xl border border-slate-700/60 focus:border-emerald-500 focus:outline-none text-sm placeholder:text-slate-400 transition-colors"
                />
              </div>

              <div className="flex gap-2">
                <select
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  className="bg-slate-800/80 text-white px-3 py-2.5 rounded-xl border border-slate-700/60 focus:border-emerald-500 text-xs sm:text-sm font-medium focus:outline-none"
                >
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c === 'ALL' ? 'All Hubs' : c}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCity('ALL');
                    setStatusFilter('ALL');
                  }}
                  className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* QUICK STATS COUNTERS */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 max-w-4xl mx-auto">
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-center">
                <div className="text-xl sm:text-2xl font-black text-emerald-400">{stats.tournamentsCount}</div>
                <div className="text-[11px] text-slate-400 font-medium uppercase tracking-wider mt-0.5">Active Tournaments</div>
              </div>
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-center">
                <div className="text-xl sm:text-2xl font-black text-cyan-400">{stats.categoriesCount}</div>
                <div className="text-[11px] text-slate-400 font-medium uppercase tracking-wider mt-0.5">Live Categories</div>
              </div>
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-center">
                <div className="text-xl sm:text-2xl font-black text-teal-400">{stats.citiesCount}</div>
                <div className="text-[11px] text-slate-400 font-medium uppercase tracking-wider mt-0.5">Host Cities</div>
              </div>
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-center">
                <div className="text-xl sm:text-2xl font-black text-amber-400">0% Gateway Fee</div>
                <div className="text-[11px] text-slate-400 font-medium uppercase tracking-wider mt-0.5">Direct UPI Pay</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. TOURNAMENT SHOWCASE GRID */}
      <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full flex-1">
        {/* FILTERS TOOLBAR */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-2xl font-black text-white flex items-center gap-2">
              <Activity className="w-6 h-6 text-emerald-400" />
              <span>Championships &amp; Tournaments</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Showing {filteredTournaments.length} tournament{filteredTournaments.length === 1 ? '' : 's'} matching criteria
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> Status:
            </span>
            {(['ALL', 'OPEN', 'DRAWS_LIVE', 'COMPLETED'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`text-xs px-3 py-1.5 rounded-lg font-bold transition-all ${
                  statusFilter === st
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                {st === 'ALL' && 'All Statuses'}
                {st === 'OPEN' && '🟢 Open for Reg'}
                {st === 'DRAWS_LIVE' && '🔴 Live Draws'}
                {st === 'COMPLETED' && '🏆 Completed'}
              </button>
            ))}
          </div>
        </div>

        {/* LOADING STATE */}
        {loading && (
          <div className="py-20 text-center">
            <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-sm text-slate-400 font-medium">Fetching active tournament catalog...</p>
          </div>
        )}

        {/* EMPTY STATE */}
        {!loading && filteredTournaments.length === 0 && (
          <div className="py-16 text-center bg-slate-900/40 rounded-2xl border border-slate-800/80 p-8">
            <Trophy className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            {tournaments.length === 0 ? (
              <>
                <h3 className="text-lg font-bold text-white mb-1">No live tournaments right now</h3>
                <p className="text-sm text-slate-400 max-w-md mx-auto mb-6">
                  Are you an organizer? Create a tournament to open registrations and publish draws.
                </p>
                <Link
                  href={hostTournamentHref}
                  className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold px-4 py-2.5 rounded-xl transition-all"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>
                    {isPlayer
                      ? 'Switch to Organizer to Host'
                      : isOrganizer
                      ? 'Create a Tournament'
                      : 'Host a Tournament'}
                  </span>
                </Link>
              </>
            ) : (
              <>
                <h3 className="text-lg font-bold text-white mb-1">No matching tournaments found</h3>
                <p className="text-sm text-slate-400 max-w-md mx-auto mb-6">
                  We couldn&apos;t find any tournament matching &quot;{searchQuery || selectedCity}&quot;. Try clearing filters or create a new event!
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCity('ALL');
                    setStatusFilter('ALL');
                  }}
                  className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-4 py-2 rounded-xl border border-slate-700 transition-all"
                >
                  <span>Clear Filters</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* TOURNAMENT CARDS GRID */}
        {!loading && filteredTournaments.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTournaments.map((tourney) => {
              const isOpen = tourney.status === 'OPEN';
              const isLive = tourney.status === 'DRAWS_LIVE';
              const isCompleted = tourney.status === 'COMPLETED';
              const catCount = tourney.categories?.length || 0;

              return (
                <div
                  key={tourney.id}
                  className="bg-slate-900/80 border border-slate-800 hover:border-emerald-500/50 rounded-2xl overflow-hidden shadow-lg hover:shadow-2xl hover:shadow-emerald-500/10 transition-all flex flex-col group"
                >
                  {/* CARD BANNER / STATUS HEADER */}
                  <div className="p-4 bg-gradient-to-r from-slate-850 to-slate-900 border-b border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {isOpen && (
                        <span className="inline-flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          Registration Open
                        </span>
                      )}
                      {isLive && (
                        <span className="inline-flex items-center gap-1.5 bg-rose-500/15 border border-rose-500/30 text-rose-400 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-ping" />
                          Draws Live &amp; On Court
                        </span>
                      )}
                      {isCompleted && (
                        <span className="inline-flex items-center gap-1.5 bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                          <Trophy className="w-3 h-3 text-amber-400" />
                          Concluded
                        </span>
                      )}
                    </div>

                    <span className="text-[11px] font-mono text-slate-400 font-medium">
                      {catCount} Categories
                    </span>
                  </div>

                  {/* CARD BODY */}
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-lg font-black text-white group-hover:text-emerald-400 transition-colors line-clamp-2 leading-snug mb-3">
                        {tourney.title}
                      </h3>

                      <div className="space-y-2 text-xs text-slate-300 mb-5">
                        <div className="flex items-start gap-2">
                          <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <div className="flex-1 min-w-0">
                            <span className="line-clamp-1">{tourney.venue_name || tourney.venue}</span>
                            {tourney.city && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                                {tourney.city}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-teal-400 shrink-0" />
                          <span>
                            {formatDate(tourney.start_date)} – {formatDate(tourney.end_date)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
                          <span>
                            Age Cutoff:{' '}
                            <strong className="text-white font-mono">{formatDate(tourney.age_cutoff_date)}</strong>
                          </span>
                        </div>
                      </div>

                      {/* CATEGORY CHIPS PREVIEW */}
                      <div className="bg-slate-950/60 rounded-xl p-3 border border-slate-800/80 mb-5">
                        <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-1.5 flex items-center justify-between">
                          <span>Categories Preview</span>
                          <span className="text-emerald-400 font-semibold">BWF Rules</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(tourney.categories || []).slice(0, 4).map((cat) => (
                            <span
                              key={cat.id || cat.code}
                              className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 text-[11px] font-mono font-medium"
                            >
                              {cat.code}
                            </span>
                          ))}
                          {catCount > 4 && (
                            <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 text-[11px] font-mono font-bold">
                              +{catCount - 4} more
                            </span>
                          )}
                          {catCount === 0 && (
                            <span className="text-[11px] text-slate-500 italic">No categories configured</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* ACTION BUTTONS */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
                      <Link
                        href={`/t/${tourney.slug}`}
                        className="w-full flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs py-2.5 px-3 rounded-xl transition-all text-center shadow-md shadow-emerald-500/10"
                      >
                        <span>Register Now</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>

                      <Link
                        href={`/t/${tourney.slug}/draws`}
                        className="w-full flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs py-2.5 px-3 rounded-xl transition-all text-center border border-slate-700"
                      >
                        <Trophy className="w-3.5 h-3.5 text-amber-400" />
                        <span>Live Draws</span>
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. ORGANIZER CTA BANNER */}
      <section className="bg-gradient-to-r from-emerald-950 via-slate-900 to-teal-950 border-t border-slate-800 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-slate-900/90 border border-emerald-500/30 rounded-3xl p-8 sm:p-12 relative overflow-hidden shadow-2xl">
            <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none translate-x-10 translate-y-10">
              <Trophy className="w-96 h-96 text-emerald-400" />
            </div>

            <div className="max-w-2xl relative z-10">
              <div className="inline-flex items-center gap-2 bg-emerald-500/20 text-emerald-300 rounded-full px-3 py-1 text-xs font-bold mb-4">
                <Zap className="w-3.5 h-3.5 text-amber-300" />
                <span>Organizer Self-Service Portal</span>
              </div>

              <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight mb-4">
                Host Your Tournament in Under 60 Seconds
              </h2>

              <p className="text-slate-300 text-sm sm:text-base mb-8 leading-relaxed">
                Clone past tournament configurations with all 37 categories, auto-generate seeded knockout brackets with club separation, and give your umpires courtside phone scoring.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href={hostTournamentHref}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm px-6 py-3 rounded-xl shadow-lg shadow-emerald-500/20 flex items-center gap-2 transition-all hover:scale-105"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>
                    {isPlayer
                      ? 'Switch to Organizer Account'
                      : isOrganizer
                      ? 'Create / Clone Tournament'
                      : 'Host a Tournament'}
                  </span>
                </Link>

                <Link
                  href={adminDashboardHref}
                  className="bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm px-5 py-3 rounded-xl border border-slate-700 flex items-center gap-2 transition-colors"
                >
                  <Shield className="w-4 h-4 text-emerald-400" />
                  <span>Organizer Dashboard</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
