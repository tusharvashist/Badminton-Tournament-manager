'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { MapPin, Search, Tag, UserPlus, X, RefreshCw } from 'lucide-react';
import { fetchPlayersDirectory, PlayerDirectoryResponse } from '@/lib/api';
import { formatFriendlyError } from '@/lib/utils';
import LoadingState from '@/components/LoadingState';
import InlineAlert from '@/components/InlineAlert';

export default function PlayersDirectoryPage() {
  const [data, setData] = useState<PlayerDirectoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedState, setSelectedState] = useState<string>('ALL');
  const [selectedCity, setSelectedCity] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadPlayers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchPlayersDirectory({
        state: selectedState !== 'ALL' ? selectedState : undefined,
        city: selectedCity !== 'ALL' ? selectedCity : undefined,
        search: searchQuery.trim() || undefined,
      });
      setData(res);
    } catch (err: any) {
      setError(formatFriendlyError(err, 'Unable to load players directory.'));
    } finally {
      setLoading(false);
    }
  }, [selectedState, selectedCity, searchQuery]);

  useEffect(() => {
    loadPlayers();
  }, [loadPlayers]);

  const handleStateClick = (st: string) => {
    setSelectedState(st);
    setSelectedCity('ALL');
  };

  const stateCounts = data?.state_counts || [];
  const cityCounts = data?.city_counts || [];
  const players = data?.players || [];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-6 sm:py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Players Directory</h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Find registered athletes by state, city, or club.
            </p>
          </div>

          <Link
            href="/signup"
            className="min-h-[44px] self-start sm:self-auto px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition inline-flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            Create Player Profile
          </Link>
        </div>

        {/* Search & Filters */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
          <div className="relative w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search player name or club..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleStateClick('ALL')}
              className={`min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                selectedState === 'ALL'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              All States
            </button>
            {stateCounts.map((item) => (
              <button
                key={item.state}
                type="button"
                onClick={() => handleStateClick(item.state)}
                className={`min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                  selectedState.toLowerCase() === item.state.toLowerCase()
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <span>{item.state}</span>
                <span className="text-[11px] opacity-75">({item.count})</span>
              </button>
            ))}
          </div>

          {cityCounts.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-800/70">
              <button
                type="button"
                onClick={() => setSelectedCity('ALL')}
                className={`min-h-[44px] sm:min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold transition ${
                  selectedCity === 'ALL'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                All Cities
              </button>
              {cityCounts.map((c) => (
                <button
                  key={`${c.state}-${c.city}`}
                  type="button"
                  onClick={() => setSelectedCity(c.city)}
                  className={`min-h-[44px] sm:min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold transition ${
                    selectedCity.toLowerCase() === c.city.toLowerCase()
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {c.city} ({c.count})
                </button>
              ))}
            </div>
          )}
        </div>

        {loading && !data ? (
          <LoadingState label="Loading players directory..." />
        ) : error ? (
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-3 max-w-md mx-auto">
            <InlineAlert variant="error" className="text-left">
              {error}
            </InlineAlert>
            <button
              type="button"
              onClick={loadPlayers}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        ) : players.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-1.5">
            <p className="text-sm font-bold text-white">No players found</p>
            <p className="text-xs text-slate-400">Clear your filters or try a different search.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {players.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold flex items-center justify-center shrink-0">
                      {p.full_name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-white truncate">{p.full_name}</h2>
                      <div className="text-xs text-slate-400 flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span className="truncate">
                          {p.city}, {p.state}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[11px] font-semibold text-slate-300 shrink-0">
                    {p.gender}
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between text-xs text-slate-400 gap-2">
                  <span className="flex items-center gap-1.5 truncate">
                    <Tag className="w-3 h-3 text-slate-500 shrink-0" />
                    <span className="truncate">{p.club_name || 'Independent'}</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0">
                    {String(p.dob).slice(0, 4)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
