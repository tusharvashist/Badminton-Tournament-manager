'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  Trophy,
  ArrowLeft,
  Layers,
  Search,
  MapPin,
  Check,
  Tag,
  ListFilter,
  X,
  Radio,
  RefreshCw,
  Printer,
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
} from '@/lib/api';
import { formatCurrency, formatFriendlyError } from '@/lib/utils';
import PrintableDrawSheet from '@/components/PrintableDrawSheet';
import { MatchStatusBadge, StatusBadge } from '@/components/StatusBadge';
import InlineAlert from '@/components/InlineAlert';
import LoadingState from '@/components/LoadingState';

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
  const [pollingActive] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastPolledAt, setLastPolledAt] = useState<Date>(new Date());

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'BRACKET' | 'SCHEDULE'>('BRACKET');
  const [eventTypeFilter, setEventTypeFilter] = useState<string>('ALL');

  useEffect(() => {
    async function loadTournament() {
      try {
        setLoading(true);
        const tourney = await fetchTournamentBySlug(slug);
        setTournament(tourney);

        if (tourney.categories && tourney.categories.length > 0) {
          const matched = initialCategoryCode
            ? tourney.categories.find(
                (c) => c.code.toLowerCase() === initialCategoryCode.toLowerCase()
              )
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategory, pollingActive]);

  const availableCategories = useMemo(() => {
    if (!tournament?.categories) return [];
    if (eventTypeFilter === 'ALL') return tournament.categories;
    return tournament.categories.filter((c) => c.event_type === eventTypeFilter);
  }, [tournament?.categories, eventTypeFilter]);

  const searchLower = searchQuery.trim().toLowerCase();

  const isPlayerMatch = (m: DrawMatchResponse): boolean => {
    if (!searchLower) return false;
    const fields = [
      m.slot_a_entry?.player1_name,
      m.slot_a_entry?.player2_name,
      m.slot_a_entry?.club_or_pool_group,
      m.slot_a_entry?.player1_city,
      m.slot_b_entry?.player1_name,
      m.slot_b_entry?.player2_name,
      m.slot_b_entry?.club_or_pool_group,
      m.slot_b_entry?.player1_city,
    ];
    return fields.some((f) => (f || '').toLowerCase().includes(searchLower));
  };

  const matchingMatchesCount = useMemo(() => {
    if (!searchLower || !bracket?.rounds) return 0;
    let count = 0;
    bracket.rounds.forEach((r) => {
      r.matches.forEach((m) => {
        if (isPlayerMatch(m)) count++;
      });
    });
    return count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchLower, bracket]);

  if (loading && !tournament) {
    return <LoadingState label="Loading tournament draws..." fullScreen />;
  }

  const categoryTitle = selectedCategory?.name || bracket?.category_name || 'Category Draw';
  const categoryCode = selectedCategory?.code || bracket?.category_code || 'Draw';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 print:min-h-0 print:bg-white print:text-black">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5 print:hidden">
        {/* Top Bar */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap text-xs">
              <Link
                href={`/t/${slug}`}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-white font-semibold transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Tournament
              </Link>
              <StatusBadge tone="emerald" label="Draws & Schedule" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white truncate">
              {tournament?.title || 'Tournament Draws'}
            </h1>
            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{tournament?.venue}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!bracket || !bracket.rounds || bracket.rounds.length === 0}
              className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-slate-200 text-xs font-semibold transition inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-400" />
              Print / PDF
            </button>
            <div className="flex p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('BRACKET')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg font-semibold transition inline-flex items-center gap-1.5 ${
                  viewMode === 'BRACKET'
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Bracket
              </button>
              <button
                type="button"
                onClick={() => setViewMode('SCHEDULE')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg font-semibold transition inline-flex items-center gap-1.5 ${
                  viewMode === 'SCHEDULE'
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ListFilter className="w-3.5 h-3.5" />
                Schedule
              </button>
            </div>
          </div>
        </div>

        {/* Filters & Category Strip */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 overflow-x-auto p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs">
              {[
                { label: 'All Events', val: 'ALL' },
                { label: 'Singles', val: 'SINGLES' },
                { label: 'Doubles', val: 'DOUBLES' },
                { label: 'Mixed', val: 'MIXED_DOUBLES' },
              ].map((t) => (
                <button
                  key={t.val}
                  type="button"
                  onClick={() => setEventTypeFilter(t.val)}
                  className={`min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition ${
                    eventTypeFilter === t.val
                      ? 'bg-slate-800 text-emerald-400 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Find player, partner, or club..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[38px] pl-8 pr-8 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {searchQuery && (
            <InlineAlert variant="info">
              Found <strong>{matchingMatchesCount}</strong> matching{' '}
              {matchingMatchesCount === 1 ? 'match' : 'matches'} for &ldquo;{searchQuery}&rdquo;.
            </InlineAlert>
          )}

          <div className="flex gap-2 overflow-x-auto pb-1">
            {availableCategories.map((cat) => {
              const isSelected = selectedCategory?.id === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[44px] sm:min-h-[38px] shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
                  }`}
                >
                  <span className={isSelected ? 'text-slate-950 font-bold' : 'text-emerald-400 font-mono'}>
                    {cat.code}
                  </span>
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Sync Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-slate-900/70 border border-slate-800 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-semibold">Live sync every 5s</span>
            {isRefreshing && <span className="text-emerald-400">Updating...</span>}
          </div>
          <div className="flex items-center gap-3 text-slate-400">
            <span>Synced {lastPolledAt.toLocaleTimeString()}</span>
            <button
              type="button"
              onClick={() => loadBracketAndPodium(false)}
              className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 font-semibold inline-flex items-center gap-1 transition"
            >
              <RefreshCw className="w-3 h-3" />
              Refresh
            </button>
          </div>
        </div>

        {/* Podium Results */}
        {podium?.is_completed && (
          <section className="p-5 rounded-2xl bg-slate-900 border border-amber-500/40 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-5 h-5 text-amber-400" />
                <div>
                  <h2 className="text-base font-bold text-white">Final Podium — {categoryCode}</h2>
                  <p className="text-xs text-slate-400">{podium.unlocked_tier}</p>
                </div>
              </div>
              {(podium.final_score || podium.final_match_score) && (
                <span className="font-mono text-xs font-bold text-amber-300">
                  Final: {podium.final_score || podium.final_match_score}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {(podium.first_place || podium.winner) &&
                (() => {
                  const w = (podium.first_place || podium.winner)!;
                  return (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/50 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-amber-300">1st Place</span>
                        <span className="font-mono font-bold text-amber-300">
                          {formatCurrency(w.prize_amount)}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white">{w.player1_name}</div>
                      {w.player2_name && (
                        <div className="text-xs text-amber-200">+ {w.player2_name}</div>
                      )}
                    </div>
                  );
                })()}

              {(podium.second_place || podium.runner_up) &&
                (() => {
                  const ru = (podium.second_place || podium.runner_up)!;
                  return (
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-300">2nd Place</span>
                        <span className="font-mono font-bold text-slate-300">
                          {formatCurrency(ru.prize_amount)}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white">{ru.player1_name}</div>
                      {ru.player2_name && (
                        <div className="text-xs text-slate-400">+ {ru.player2_name}</div>
                      )}
                    </div>
                  );
                })()}

              {(() => {
                const thirdList =
                  podium.third_place && podium.third_place.length > 0
                    ? podium.third_place
                    : podium.joint_third || [];
                return (
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-amber-400">Joint 3rd</span>
                      {thirdList[0]?.prize_amount > 0 && (
                        <span className="font-mono font-bold text-amber-300">
                          {formatCurrency(thirdList[0].prize_amount)} each
                        </span>
                      )}
                    </div>
                    {thirdList.length > 0 ? (
                      thirdList.map((entry, idx) => (
                        <div key={idx} className="text-xs text-white font-semibold">
                          {entry.player1_name}
                          {entry.player2_name ? ` + ${entry.player2_name}` : ''}
                        </div>
                      ))
                    ) : (
                      <div className="text-xs text-slate-500">Semifinalists</div>
                    )}
                  </div>
                );
              })()}
            </div>
          </section>
        )}

        {/* Bracket or Schedule View */}
        {bracketLoading ? (
          <LoadingState label={`Loading ${categoryTitle} bracket...`} />
        ) : viewMode === 'BRACKET' ? (
          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 sm:p-5 overflow-x-auto">
            <div className="flex gap-6 min-w-[740px] pb-2">
              {bracket?.rounds?.map((round) => (
                <div key={round.round_number} className="flex-1 flex flex-col min-w-[210px]">
                  <div className="text-center pb-2.5 mb-3 border-b border-slate-800">
                    <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                      {round.round_name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {round.matches.length} {round.matches.length === 1 ? 'match' : 'matches'}
                    </div>
                  </div>

                  <div className="flex-1 flex flex-col justify-around gap-4">
                    {round.matches.map((m) => {
                      const isHighlighted = isPlayerMatch(m);
                      const isOnCourt = m.status === 'ON_COURT';
                      const isAWinner = m.winner_entry_id && m.winner_entry_id === m.slot_a_entry_id;
                      const isBWinner = m.winner_entry_id && m.winner_entry_id === m.slot_b_entry_id;

                      return (
                        <div
                          key={m.id}
                          className={`rounded-xl border p-3 bg-slate-950/90 space-y-2 ${
                            isOnCourt
                              ? 'ring-1 ring-rose-500 border-rose-500/70'
                              : isHighlighted
                              ? 'ring-2 ring-emerald-400 border-emerald-400'
                              : 'border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-mono font-semibold text-slate-400">
                              M{m.match_number}
                            </span>
                            <MatchStatusBadge
                              status={m.status}
                              courtNumber={m.court_number}
                              isBye={m.is_bye}
                            />
                          </div>

                          <div
                            className={`flex items-center justify-between p-2 rounded-lg text-xs ${
                              isAWinner
                                ? 'bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/30'
                                : m.slot_a_entry
                                ? 'bg-slate-900 text-slate-200'
                                : 'bg-slate-900/40 text-slate-500'
                            }`}
                          >
                            <div className="truncate max-w-[155px]">
                              <div className="flex items-center gap-1">
                                {m.slot_a_entry?.seed_rank && (
                                  <span className="text-[10px] px-1 rounded bg-amber-500/20 text-amber-300 font-bold">
                                    #{m.slot_a_entry.seed_rank}
                                  </span>
                                )}
                                <span className="font-semibold truncate">
                                  {m.slot_a_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                                </span>
                              </div>
                              {m.slot_a_entry?.player2_name && (
                                <div className="text-[11px] text-slate-400 truncate">
                                  + {m.slot_a_entry.player2_name}
                                </div>
                              )}
                            </div>
                            {isAWinner && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                          </div>

                          <div
                            className={`flex items-center justify-between p-2 rounded-lg text-xs ${
                              isBWinner
                                ? 'bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/30'
                                : m.slot_b_entry
                                ? 'bg-slate-900 text-slate-200'
                                : 'bg-slate-900/40 text-slate-500'
                            }`}
                          >
                            <div className="truncate max-w-[155px]">
                              <div className="flex items-center gap-1">
                                {m.slot_b_entry?.seed_rank && (
                                  <span className="text-[10px] px-1 rounded bg-amber-500/20 text-amber-300 font-bold">
                                    #{m.slot_b_entry.seed_rank}
                                  </span>
                                )}
                                <span className="font-semibold truncate">
                                  {m.slot_b_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                                </span>
                              </div>
                              {m.slot_b_entry?.player2_name && (
                                <div className="text-[11px] text-slate-400 truncate">
                                  + {m.slot_b_entry.player2_name}
                                </div>
                              )}
                            </div>
                            {isBWinner && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                          </div>

                          {m.score_text && (
                            <div className="text-center text-[11px] font-mono font-bold text-amber-300 py-0.5 rounded bg-slate-900">
                              {m.score_text}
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
          <div className="space-y-4">
            {bracket?.rounds?.map((round) => (
              <div
                key={round.round_number}
                className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden"
              >
                <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    {round.round_name}
                  </span>
                  <span className="text-xs text-slate-400">{round.matches.length} matches</span>
                </div>

                <div className="divide-y divide-slate-800/70">
                  {round.matches.map((m) => {
                    const isHighlighted = isPlayerMatch(m);
                    return (
                      <div
                        key={m.id}
                        className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isHighlighted ? 'bg-emerald-500/10' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="px-2 py-1 rounded bg-slate-950 border border-slate-800 font-mono text-xs font-bold text-white">
                            M{m.match_number}
                          </span>
                          <MatchStatusBadge
                            status={m.status}
                            courtNumber={m.court_number}
                            isBye={m.is_bye}
                          />
                        </div>

                        <div className="flex items-center gap-3 flex-1 sm:justify-center text-xs">
                          <div className="flex-1 sm:text-right min-w-0">
                            <div className="font-bold text-white truncate">
                              {m.slot_a_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                            </div>
                            {m.slot_a_entry?.player2_name && (
                              <div className="text-[11px] text-slate-400 truncate">
                                + {m.slot_a_entry.player2_name}
                              </div>
                            )}
                          </div>
                          <span className="text-[11px] font-bold text-slate-500">vs</span>
                          <div className="flex-1 text-left min-w-0">
                            <div className="font-bold text-white truncate">
                              {m.slot_b_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                            </div>
                            {m.slot_b_entry?.player2_name && (
                              <div className="text-[11px] text-slate-400 truncate">
                                + {m.slot_b_entry.player2_name}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="text-xs sm:text-right shrink-0">
                          {m.score_text ? (
                            <span className="font-mono font-bold text-amber-300">{m.score_text}</span>
                          ) : (
                            <span className="text-slate-500">
                              <Tag className="w-3 h-3 inline mr-1" />
                              Pending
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
          <div className="w-10 h-10 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin mb-3" />
          <p className="text-slate-400 text-sm">Loading draws...</p>
        </div>
      }
    >
      <PublicTournamentDrawsContent />
    </React.Suspense>
  );
}
