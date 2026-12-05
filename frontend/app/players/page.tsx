'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  MapPin,
  Search,
  Tag,
  Shield,
  Filter,
  UserPlus,
  X
} from 'lucide-react';
import { fetchPlayersDirectory, PlayerDirectoryResponse } from '@/lib/api';

export default function PlayersDirectoryPage() {
  const [data, setData] = useState<PlayerDirectoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedState, setSelectedState] = useState<string>('ALL');
  const [selectedCity, setSelectedCity] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadPlayers = async (stateVal: string, cityVal: string, searchVal: string) => {
    try {
      setLoading(true);
      const res = await fetchPlayersDirectory({
        state: stateVal !== 'ALL' ? stateVal : undefined,
        city: cityVal !== 'ALL' ? cityVal : undefined,
        search: searchVal.trim() || undefined,
      });
      setData(res);
    } catch (err) {
      console.error('Failed to load players directory:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlayers(selectedState, selectedCity, searchQuery);
  }, [selectedState, selectedCity, searchQuery]);

  const handleStateClick = (st: string) => {
    setSelectedState(st);
    setSelectedCity('ALL');
  };

  const stateCounts = data?.state_counts || [];
  const cityCounts = data?.city_counts || [];
  const players = data?.players || [];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header Banner */}
        <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/30 border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
              <Users className="w-3 h-3" /> Regional Player Directory
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              Registered Players by State &amp; City
            </h1>
            <p className="text-xs text-slate-400">
              Browse verified badminton players segregated across Indian States, Union Territories, and Cities.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/signup"
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider transition flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
            >
              <UserPlus className="w-4 h-4" />
              Sign Up as Player
            </Link>
          </div>
        </div>

        {/* Filters & Search */}
        <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300 uppercase tracking-wider">
              <Filter className="w-4 h-4 text-emerald-400" />
              Filter by State &amp; City
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search player name or club..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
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

          {/* State Pills */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">States / UTs</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleStateClick('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  selectedState === 'ALL'
                    ? 'bg-emerald-500 text-slate-950 font-black shadow-md'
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
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                    selectedState.toLowerCase() === item.state.toLowerCase()
                      ? 'bg-emerald-500 text-slate-950 font-black shadow-md'
                      : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  <span>{item.state}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      selectedState.toLowerCase() === item.state.toLowerCase()
                        ? 'bg-slate-950/20 text-slate-950'
                        : 'bg-slate-800 text-emerald-400'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* City Pills */}
          {cityCounts.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-800/70">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Cities {selectedState !== 'ALL' ? `in ${selectedState}` : ''}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCity('ALL')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${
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
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 ${
                      selectedCity.toLowerCase() === c.city.toLowerCase()
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <MapPin className="w-3 h-3 text-emerald-400" />
                    <span>{c.city}</span>
                    <span className="text-[10px] text-slate-500">({c.count})</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Players Grid */}
        {loading && !data ? (
          <div className="py-12 text-center text-sm text-slate-400">Loading players directory...</div>
        ) : players.length === 0 ? (
          <div className="p-10 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-2">
            <p className="text-sm font-bold text-white">No players match your selected filters.</p>
            <p className="text-xs text-slate-400">Try clearing the State, City, or Search filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {players.map((p) => (
              <div
                key={p.id}
                className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/40 transition shadow-lg space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-black flex items-center justify-center">
                      {p.full_name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-white">{p.full_name}</h3>
                      <div className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {p.city}, {p.state}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-bold text-slate-300 uppercase">
                    {p.gender}
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="flex items-center gap-1 truncate">
                    <Tag className="w-3 h-3 text-amber-400 shrink-0" />
                    {p.club_name || 'Independent Player'}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 shrink-0">
                    DOB: {String(p.dob).slice(0, 4)}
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
