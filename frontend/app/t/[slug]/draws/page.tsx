'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  Trophy,
  ArrowLeft,
  Calendar,
  Layers,
  Sparkles,
  Search,
  Filter,
  Users,
  Shield,
  Medal,
  Clock,
  MapPin,
  CheckCircle2,
  Check,
  ChevronRight,
  ExternalLink,
  Tag,
  ListFilter,
  Eye,
  Award,
  X,
  Flame,
  Radio,
  RefreshCw,
  PlayCircle,
  Printer
} from 'lucide-react';
import {
  fetchTournamentBySlug,
  fetchCategoryBracket,
  generateCategoryDraw,
  fetchCategoryPodium,
  CategoryPodiumResponse,
  Tournament,
  Category,
  DrawBracketResponse,
  DrawMatchResponse,
  BracketRound
} from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import PrintableDrawSheet from '@/components/PrintableDrawSheet';

function PublicTournamentDrawsContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = params?.slug as string;
  const initialCategoryCode = searchParams?.get('category');

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [bracket, setBracket] = useState<DrawBracketResponse | null>(null);
  const [podium, setPodium] = useState<CategoryPodiumResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [bracketLoading, setBracketLoading] = useState(false);
  const [pollingActive, setPollingActive] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastPolledAt, setLastPolledAt] = useState<Date>(new Date());

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'BRACKET' | 'SCHEDULE'>('BRACKET');
  const [eventTypeFilter, setEventTypeFilter] = useState<string>('ALL');

  // 1. Fetch Tournament on Mount
  useEffect(() => {
    async function loadTournament() {
      try {
        setLoading(true);
        const tourney = await fetchTournamentBySlug(slug);
        setTournament(tourney);

        if (tourney.categories && tourney.categories.length > 0) {
          // Check if initialCategoryCode was provided in query string
          const matched = initialCategoryCode
            ? tourney.categories.find((c) => c.code.toLowerCase() === initialCategoryCode.toLowerCase())
            : null;
          setSelectedCategory(matched || tourney.categories[0]);
        }
      } catch (err) {
        console.error('Failed to load tournament draws:', err);
      } finally {
        setLoading(false);
      }
    }

    if (slug) {
      loadTournament();
    }
  }, [slug, initialCategoryCode]);

  // 2. Fetch Category Bracket & Podium with 5-Second Live Polling
  const loadBracketAndPodium = async (silent = false) => {
    if (!selectedCategory) return;
    try {
      if (!silent) setBracketLoading(true);
      else setIsRefreshing(true);

      const [bracketData, podiumData] = await Promise.all([
        fetchCategoryBracket(selectedCategory.id)
          .then(async (data) => {
            if (!data.rounds || data.rounds.length === 0) {
              return await generateCategoryDraw(selectedCategory.id);
            }
            return data;
          })
          .catch(() => generateCategoryDraw(selectedCategory.id)),
        fetchCategoryPodium(selectedCategory.id).catch(() => null),
      ]);

      if (bracketData) setBracket(bracketData);
      if (podiumData) setPodium(podiumData);
      setLastPolledAt(new Date());
    } catch (err) {
      console.error('Failed to load category bracket/podium:', err);
    } finally {
      if (!silent) setBracketLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!selectedCategory) return;
    loadBracketAndPodium(false);

    if (!pollingActive) return;

    const interval = setInterval(() => {
      loadBracketAndPodium(true);
    }, 5000);

    return () => clearInterval(interval);
  }, [selectedCategory, pollingActive]);

  // Filtered categories for tab selector
  const availableCategories = useMemo(() => {
    if (!tournament?.categories) return [];
    if (eventTypeFilter === 'ALL') return tournament.categories;
    return tournament.categories.filter((c) => c.event_type === eventTypeFilter);
  }, [tournament?.categories, eventTypeFilter]);

  // Search Matches Highlight helper
  const searchLower = searchQuery.trim().toLowerCase();

  const isPlayerMatch = (m: DrawMatchResponse): boolean => {
    if (!searchLower) return false;
    const a1 = m.slot_a_entry?.player1_name?.toLowerCase() || '';
    const a2 = m.slot_a_entry?.player2_name?.toLowerCase() || '';
    const aClub = m.slot_a_entry?.club_or_pool_group?.toLowerCase() || '';
    const aCity = m.slot_a_entry?.player1_city?.toLowerCase() || '';

    const b1 = m.slot_b_entry?.player1_name?.toLowerCase() || '';
    const b2 = m.slot_b_entry?.player2_name?.toLowerCase() || '';
    const bClub = m.slot_b_entry?.club_or_pool_group?.toLowerCase() || '';
    const bCity = m.slot_b_entry?.player1_city?.toLowerCase() || '';

    return (
      a1.includes(searchLower) ||
      a2.includes(searchLower) ||
      aClub.includes(searchLower) ||
      aCity.includes(searchLower) ||
      b1.includes(searchLower) ||
      b2.includes(searchLower) ||
      bClub.includes(searchLower) ||
      bCity.includes(searchLower)
    );
  };

  // Total matching matches count
  const matchingMatchesCount = useMemo(() => {
    if (!searchLower || !bracket?.rounds) return 0;
    let count = 0;
    bracket.rounds.forEach((r) => {
      r.matches.forEach((m) => {
        if (isPlayerMatch(m)) count++;
      });
    });
    return count;
  }, [searchLower, bracket]);

  if (loading && !tournament) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin mb-4" />
        <p className="text-slate-400 text-sm font-medium">Loading Tournament Draws & Schedules...</p>
      </div>
    );
  }

  const categoryName = selectedCategory?.name || bracket?.category_name || 'Category Draw';
  const categoryTitle = categoryName;
  const categoryCode = selectedCategory?.code || bracket?.category_code || 'Draw';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-emerald-500 selection:text-black print:min-h-0 print:bg-white print:text-black">
      {/* ------------------------------------------------------------------- */}
      {/* 1. PUBLIC HEADER                                                    */}
      {/* ------------------------------------------------------------------- */}
      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 shadow-xl print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            {/* Logo & Back to Tournament */}
            <div className="flex items-center gap-3">
              <Link
                href={`/t/${slug}`}
                className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition"
                title="Back to Tournament Overview"
              >
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm tracking-wide text-white leading-tight">ShuttlePro</span>
                  <span className="text-[10px] uppercase font-black text-emerald-400 tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30">
                    Live Draws
                  </span>
                </div>
                <div className="text-xs text-slate-400 truncate max-w-[200px] sm:max-w-xs">
                  {tournament?.title || 'Badminton Tournament'}
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2">
              <Link
                href={`/t/${slug}#register`}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider transition shadow-sm"
              >
                Register Now
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 print:hidden">
        {/* Tournament Banner Card */}
        <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/40">
                Official Draws & Schedules
              </span>
              <span className="text-slate-400">
                Cutoff Date: {tournament?.age_cutoff_date}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white">{tournament?.title}</h1>
            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" /> {tournament?.venue}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!bracket || !bracket.rounds || bracket.rounds.length === 0}
              className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-slate-200 hover:text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              title="Print or Export Official Landscape Draw PDF"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-400" />
              Export Draw PDF
            </button>
            <button
              type="button"
              onClick={() => setViewMode('BRACKET')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                viewMode === 'BRACKET'
                  ? 'bg-emerald-500 text-slate-950 font-black shadow-lg shadow-emerald-500/20'
                  : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Knockout Tree
            </button>
            <button
              type="button"
              onClick={() => setViewMode('SCHEDULE')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                viewMode === 'SCHEDULE'
                  ? 'bg-emerald-500 text-slate-950 font-black shadow-lg shadow-emerald-500/20'
                  : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              Match Schedule
            </button>
          </div>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* 2. CATEGORY SELECTOR & SEARCH BAR                                */}
        {/* ----------------------------------------------------------------- */}
        <div className="space-y-3">
          {/* Event Type Filter Pills */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs">
              {[
                { label: 'All Events', val: 'ALL' },
                { label: 'Singles', val: 'SINGLES' },
                { label: "Men's Doubles", val: 'DOUBLES' },
                { label: 'Mixed Doubles', val: 'MIXED_DOUBLES' }
              ].map((t) => (
                <button
                  key={t.val}
                  type="button"
                  onClick={() => setEventTypeFilter(t.val)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    eventTypeFilter === t.val
                      ? 'bg-slate-800 text-emerald-400 font-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Live Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search player, partner, club..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Search match notification */}
          {searchQuery && (
            <div className="text-xs text-emerald-400 font-bold flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-xl">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Found <strong>{matchingMatchesCount}</strong> match(es) for &ldquo;{searchQuery}&rdquo;. Matching matches are highlighted below.
              </span>
            </div>
          )}

          {/* Category Badges Horizontal Scroll */}
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            {availableCategories.map((cat) => {
              const isSelected = selectedCategory?.id === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`flex-shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 font-black shadow-lg shadow-emerald-500/20'
                      : 'bg-slate-900/90 text-slate-300 hover:text-white border border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <span className={isSelected ? 'text-slate-950 font-black' : 'text-emerald-400 font-mono'}>
                    {cat.code}
                  </span>
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* 2.5 LIVE MATCHDAY POLLING & OFFICIAL RESULTS PODIUM               */}
        {/* ----------------------------------------------------------------- */}
        {/* Live Matchday Polling Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-2xl bg-slate-900 border border-slate-800 text-xs shadow-md">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 font-bold text-[11px]">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
              🔴 LIVE MATCHDAY POLLING (Updating every 5s)
            </span>
            {isRefreshing && (
              <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1 animate-pulse">
                <RefreshCw className="w-3 h-3 animate-spin" /> Syncing live scores...
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 text-slate-400 text-[11px]">
            <span>Last synced: {lastPolledAt.toLocaleTimeString()}</span>
            <button
              type="button"
              onClick={() => loadBracketAndPodium(false)}
              className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold flex items-center gap-1 transition"
            >
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>
        </div>

        {/* Celebratory Results & Official Podium Banner */}
        {podium?.is_completed && (
          <div className="relative overflow-hidden p-6 rounded-3xl bg-gradient-to-r from-amber-950/40 via-slate-900 to-amber-950/30 border-2 border-amber-500/40 shadow-2xl space-y-5 animate-fadeIn">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-amber-500/20 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center font-black shadow-lg shadow-amber-500/30 flex-shrink-0">
                  <Trophy className="w-7 h-7 fill-slate-950" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-black text-white">Results &amp; Official Podium</h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                      {podium.unlocked_tier}
                    </span>
                  </div>
                  <p className="text-xs text-amber-200/70 font-medium">
                    Category {categoryName} ({categoryCode}) has concluded!
                  </p>
                </div>
              </div>

              {(podium.final_score || podium.final_match_score) && (
                <div className="px-4 py-2 rounded-xl bg-slate-950/80 border border-amber-500/30 text-right">
                  <div className="text-[10px] uppercase font-bold text-slate-400">Championship Final Score</div>
                  <div className="font-mono text-sm font-black text-amber-300">
                    {podium.final_score || podium.final_match_score}
                  </div>
                </div>
              )}
            </div>

            {/* Podium 3-Column Display */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* 1st Place - Gold Champion */}
              {(podium.first_place || podium.winner) && (() => {
                const w = (podium.first_place || podium.winner)!;
                return (
                  <div className="order-1 md:order-2 p-5 rounded-2xl bg-gradient-to-b from-amber-500/20 to-slate-950 border-2 border-amber-400 shadow-xl shadow-amber-500/10 space-y-3 relative">
                    <div className="flex items-center justify-between">
                      <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center gap-1 shadow-sm">
                        <Award className="w-3.5 h-3.5" /> 🥇 Champion
                      </span>
                      <span className="text-sm font-black text-amber-300 font-mono">
                        {formatCurrency(w.prize_amount)}
                      </span>
                    </div>

                    <div>
                      <div className="text-base font-black text-white">{w.player1_name}</div>
                      {w.player2_name && (
                        <div className="text-xs text-amber-200 font-bold">+ {w.player2_name}</div>
                      )}
                      <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                        <Tag className="w-3 h-3 text-amber-400" />
                        {w.club_or_pool_group || w.city || 'Club Member'}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 2nd Place - Silver Runner-up */}
              {(podium.second_place || podium.runner_up) && (() => {
                const ru = (podium.second_place || podium.runner_up)!;
                return (
                  <div className="order-2 md:order-1 p-5 rounded-2xl bg-slate-950/90 border border-slate-700/80 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-700 text-slate-200 text-xs font-black uppercase tracking-wider flex items-center gap-1">
                        🥈 Runner-up
                      </span>
                      <span className="text-xs font-black text-slate-300 font-mono">
                        {formatCurrency(ru.prize_amount)}
                      </span>
                    </div>

                    <div>
                      <div className="text-sm font-black text-white">{ru.player1_name}</div>
                      {ru.player2_name && (
                        <div className="text-xs text-slate-400 font-medium">+ {ru.player2_name}</div>
                      )}
                      <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                        <Tag className="w-3 h-3 text-slate-400" />
                        {ru.club_or_pool_group || ru.city || 'Club Member'}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Joint 3rd Place - Semifinalists */}
              {(() => {
                const thirdList = (podium.third_place && podium.third_place.length > 0)
                  ? podium.third_place
                  : (podium.joint_third || []);
                return (
                  <div className="order-3 p-5 rounded-2xl bg-slate-950/90 border border-slate-700/80 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-700/30 text-amber-300 border border-amber-700/40 text-xs font-black uppercase tracking-wider flex items-center gap-1">
                        🥉 Joint 3rd Place
                      </span>
                      {thirdList[0] && thirdList[0].prize_amount > 0 && (
                        <span className="text-xs font-black text-amber-300 font-mono">
                          {formatCurrency(thirdList[0].prize_amount)} each
                        </span>
                      )}
                    </div>

                    <div className="space-y-2 divide-y divide-slate-800">
                      {thirdList.length > 0 ? (
                        thirdList.map((entry, idx) => (
                          <div key={idx} className={idx > 0 ? 'pt-2' : ''}>
                            <div className="text-xs font-bold text-white">{entry.player1_name}</div>
                            {entry.player2_name && (
                              <div className="text-[11px] text-slate-400">+ {entry.player2_name}</div>
                            )}
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {entry.club_or_pool_group || entry.city || 'Club Member'}
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-slate-500">Semifinalists</div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 3. DRAW CONTENT: VISUAL BRACKET TREE OR SCHEDULE LIST             */}
        {/* ----------------------------------------------------------------- */}
        {bracketLoading ? (
          <div className="h-64 rounded-2xl bg-slate-900/40 border border-slate-800 flex flex-col items-center justify-center text-slate-400">
            <div className="w-8 h-8 rounded-full border-2 border-emerald-500/20 border-t-emerald-400 animate-spin mb-3" />
            <p className="text-xs">Loading {categoryTitle} bracket...</p>
          </div>
        ) : viewMode === 'BRACKET' ? (
          /* =============================================================== */
          /* BRACKET TREE VIEW                                               */
          /* =============================================================== */
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-6 overflow-x-auto shadow-2xl">
            <div className="flex gap-6 sm:gap-10 min-w-[760px] pb-4">
              {bracket?.rounds?.map((round) => (
                <div key={round.round_number} className="flex-1 flex flex-col min-w-[210px]">
                  {/* Round Header */}
                  <div className="text-center pb-3 mb-4 border-b border-slate-800">
                    <div className="text-xs font-black uppercase tracking-wider text-emerald-400">
                      {round.round_name}
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">
                      {round.matches.length} {round.matches.length === 1 ? 'Match' : 'Matches'}
                    </div>
                  </div>

                  {/* Round Matches Column */}
                  <div className="flex-1 flex flex-col justify-around gap-5">
                    {round.matches.map((m) => {
                      const isHighlighted = isPlayerMatch(m);
                      const isOnCourt = m.status === 'ON_COURT';
                      const isA_winner = m.winner_entry_id && m.winner_entry_id === m.slot_a_entry_id;
                      const isB_winner = m.winner_entry_id && m.winner_entry_id === m.slot_b_entry_id;

                      return (
                        <div
                          key={m.id}
                          className={`rounded-2xl border transition p-3 bg-slate-950/80 shadow-md ${
                            isOnCourt
                              ? 'ring-2 ring-red-500 border-red-500 bg-gradient-to-b from-red-950/30 to-slate-950 shadow-red-500/30 shadow-lg'
                              : isHighlighted
                              ? 'ring-2 ring-emerald-400 border-emerald-400 bg-emerald-500/10 shadow-emerald-500/20'
                              : m.is_bye
                              ? 'border-slate-800/60 opacity-90'
                              : 'border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          {/* Match Header: Court & Number */}
                          <div className="flex items-center justify-between text-[10px] font-mono mb-2">
                            <span className="font-bold text-slate-400">M{m.match_number}</span>
                            {isOnCourt ? (
                              <span className="flex items-center gap-1 text-red-400 font-black uppercase text-[10px] px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/30 animate-pulse">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                                ON {m.court_number || 'Court 1'}
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-slate-400">
                                <Clock className="w-3 h-3 text-amber-400" />
                                {m.court_number || `Court ${(m.match_number % 4) + 1}`}
                              </span>
                            )}
                          </div>

                          {/* Slot A Team */}
                          <div
                            className={`flex items-center justify-between p-2 rounded-xl mb-1.5 transition text-xs ${
                              isA_winner
                                ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30'
                                : m.slot_a_entry
                                ? 'bg-slate-900 text-slate-200'
                                : 'bg-slate-900/40 text-slate-500'
                            }`}
                          >
                            <div className="truncate max-w-[150px]">
                              <div className="flex items-center gap-1">
                                {m.slot_a_entry?.seed_rank && (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-black border border-amber-500/30">
                                    #{m.slot_a_entry.seed_rank}
                                  </span>
                                )}
                                <span className="font-bold truncate">
                                  {m.slot_a_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                                </span>
                              </div>
                              {m.slot_a_entry?.player2_name && (
                                <div className="text-[10px] text-slate-400 truncate">
                                  + {m.slot_a_entry.player2_name}
                                </div>
                              )}
                              {m.slot_a_entry?.club_or_pool_group && (
                                <div className="text-[9px] text-slate-500 truncate flex items-center gap-0.5 mt-0.5">
                                  <Tag className="w-2.5 h-2.5 text-emerald-400" />
                                  {m.slot_a_entry.club_or_pool_group}
                                </div>
                              )}
                            </div>
                            {isA_winner && <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />}
                          </div>

                          {/* Slot B Team */}
                          <div
                            className={`flex items-center justify-between p-2 rounded-xl transition text-xs ${
                              isB_winner
                                ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30'
                                : m.slot_b_entry
                                ? 'bg-slate-900 text-slate-200'
                                : 'bg-slate-900/40 text-slate-500'
                            }`}
                          >
                            <div className="truncate max-w-[150px]">
                              <div className="flex items-center gap-1">
                                {m.slot_b_entry?.seed_rank && (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-black border border-amber-500/30">
                                    #{m.slot_b_entry.seed_rank}
                                  </span>
                                )}
                                <span className="font-bold truncate">
                                  {m.slot_b_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                                </span>
                              </div>
                              {m.slot_b_entry?.player2_name && (
                                <div className="text-[10px] text-slate-400 truncate">
                                  + {m.slot_b_entry.player2_name}
                                </div>
                              )}
                              {m.slot_b_entry?.club_or_pool_group && (
                                <div className="text-[9px] text-slate-500 truncate flex items-center gap-0.5 mt-0.5">
                                  <Tag className="w-2.5 h-2.5 text-emerald-400" />
                                  {m.slot_b_entry.club_or_pool_group}
                                </div>
                              )}
                            </div>
                            {isB_winner && <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />}
                          </div>

                          {/* Match Status / Score */}
                          {m.score_text && (
                            <div
                              className={`mt-2 text-center text-[10px] font-mono font-bold py-1 rounded-md flex items-center justify-center gap-1.5 ${
                                isOnCourt
                                  ? 'text-amber-300 bg-red-500/20 border border-red-500/30'
                                  : 'text-amber-300 bg-slate-900/60'
                              }`}
                            >
                              {isOnCourt && <Radio className="w-3 h-3 text-red-400 animate-pulse" />}
                              <span>{m.score_text}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* =============================================================== */
          /* MATCH SCHEDULE LIST VIEW                                        */
          /* =============================================================== */
          <div className="space-y-4">
            {bracket?.rounds?.map((round) => (
              <div key={round.round_number} className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-xl">
                <div className="bg-slate-950 px-5 py-3 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
                    {round.round_name}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {round.matches.length} Matches
                  </span>
                </div>

                <div className="divide-y divide-slate-800/60">
                  {round.matches.map((m) => {
                    const isHighlighted = isPlayerMatch(m);
                    const isOnCourt = m.status === 'ON_COURT';
                    return (
                      <div
                        key={m.id}
                        className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition ${
                          isOnCourt
                            ? 'bg-red-950/20 border-l-4 border-red-500'
                            : isHighlighted
                            ? 'bg-emerald-500/10'
                            : 'hover:bg-slate-800/30'
                        }`}
                      >
                        {/* Match & Court */}
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center font-mono text-xs font-bold text-white">
                            M{m.match_number}
                          </span>
                          <div>
                            <div className="text-xs font-bold text-white flex items-center gap-1.5">
                              {isOnCourt ? (
                                <span className="flex items-center gap-1 text-red-400 font-black uppercase text-[10px] px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/30 animate-pulse">
                                  <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                                  ON {m.court_number || 'Court 1'}
                                </span>
                              ) : (
                                <span>{m.court_number || `Court ${(m.match_number % 4) + 1}`}</span>
                              )}
                              {m.is_bye && (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 uppercase font-bold">
                                  BYE
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {isOnCourt
                                ? 'Live Match On Court'
                                : m.status === 'COMPLETED'
                                ? 'Match Completed'
                                : 'Scheduled Knockout Match'}
                            </div>
                          </div>
                        </div>

                        {/* Match Teams Face-off */}
                        <div className="flex items-center gap-4 flex-1 max-w-lg justify-center text-xs">
                          {/* Team A */}
                          <div className="flex-1 text-right">
                            <div className="font-bold text-white truncate">
                              {m.slot_a_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                            </div>
                            {m.slot_a_entry?.player2_name && (
                              <div className="text-[11px] text-slate-400 truncate">
                                + {m.slot_a_entry.player2_name}
                              </div>
                            )}
                            {m.slot_a_entry?.club_or_pool_group && (
                              <div className="text-[10px] text-slate-500 truncate">
                                {m.slot_a_entry.club_or_pool_group}
                              </div>
                            )}
                          </div>

                          <span className="text-[11px] font-black uppercase text-emerald-400 px-2 py-1 rounded-md bg-slate-950 border border-slate-800">
                            VS
                          </span>

                          {/* Team B */}
                          <div className="flex-1 text-left">
                            <div className="font-bold text-white truncate">
                              {m.slot_b_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                            </div>
                            {m.slot_b_entry?.player2_name && (
                              <div className="text-[11px] text-slate-400 truncate">
                                + {m.slot_b_entry.player2_name}
                              </div>
                            )}
                            {m.slot_b_entry?.club_or_pool_group && (
                              <div className="text-[10px] text-slate-500 truncate">
                                {m.slot_b_entry.club_or_pool_group}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Score or Advancement Status */}
                        <div className="text-right">
                          {m.score_text ? (
                            <div className="flex items-center gap-1.5 justify-end">
                              {isOnCourt && <Radio className="w-3.5 h-3.5 text-red-400 animate-pulse" />}
                              <span className="font-mono text-xs font-bold text-amber-400">
                                {m.score_text}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-500 font-medium">
                              Pending Match
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Dedicated Printable Landscape Official Draw Sheet */}
      <PrintableDrawSheet
        tournament={tournament}
        categoryTitle={categoryTitle}
        categoryCode={categoryCode}
        bracket={bracket}
      />
    </div>
  );
}

export default function PublicTournamentDrawsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
          <div className="w-12 h-12 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin mb-4" />
          <p className="text-slate-400 text-sm font-medium">Loading Tournament Draws & Schedules...</p>
        </div>
      }
    >
      <PublicTournamentDrawsContent />
    </React.Suspense>
  );
}
