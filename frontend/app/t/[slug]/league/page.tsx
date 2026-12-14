'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Trophy, Users } from 'lucide-react';
import LoadingState from '@/components/LoadingState';
import InlineAlert from '@/components/InlineAlert';
import { StatusBadge } from '@/components/StatusBadge';
import { fetchPublicLeagueOverview, LeagueOverviewResponse, LeagueStandingsRow } from '@/lib/api';
import { formatFriendlyError } from '@/lib/utils';

export default function PublicLeaguePage() {
  const params = useParams();
  const rawSlug = params?.slug;
  const slug = (Array.isArray(rawSlug) ? rawSlug[0] : rawSlug) || '';

  const [data, setData] = useState<LeagueOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    fetchPublicLeagueOverview(slug)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(formatFriendlyError(err, 'Could not load league board.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) return <LoadingState fullScreen label="Loading League Board..." />;

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full space-y-4">
          <InlineAlert variant="error">{error || 'League not found.'}</InlineAlert>
          <Link
            href="/"
            className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
          >
            Back Home
          </Link>
        </div>
      </div>
    );
  }

  const renderGroupTable = (title: string, rows: LeagueStandingsRow[]) => (
    <div className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
      <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
        <h2 className="text-sm font-bold text-white">{title}</h2>
        <span className="text-[11px] text-emerald-400 font-semibold">Top 2 &rarr; SF</span>
      </div>
      {rows.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-400">Standings pending group draw.</div>
      ) : (
        <div className="divide-y divide-slate-800">
          {rows.map((r) => (
            <div key={r.team_id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${
                    r.rank <= 2 ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {r.rank}
                </span>
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{r.team_name}</div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {[r.captain_name, r.pool_b_name, r.pool_c_name].filter(Boolean).join(' + ')}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0 font-mono">
                <div className="font-bold text-emerald-400">{r.matches_won}W</div>
                <div className="text-[11px] text-slate-400">
                  {r.sets_won}S • {r.points_won}P
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const knockoutMatches = data.matches.filter(
    (m) => m.stage === 'SEMI_FINAL' || m.stage === 'FINAL'
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="max-w-5xl mx-auto px-4 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="space-y-1 min-w-0">
            <Link
              href={`/t/${slug}`}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Tournament Page
            </Link>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white truncate">
              {data.tournament.title} — League Board
            </h1>
          </div>
          <StatusBadge
            tone="cyan"
            label={`${data.teams.length} Teams • ${data.tournament.pool_size}/Pool`}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {renderGroupTable('Group 1 Standings', data.standings.GROUP_1)}
          {renderGroupTable('Group 2 Standings', data.standings.GROUP_2)}
        </div>

        {knockoutMatches.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              Semi-Finals &amp; Final
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {knockoutMatches.map((m) => (
                <div
                  key={m.id}
                  className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-300">
                      {m.stage === 'FINAL' ? 'FINAL' : `SEMI-FINAL ${m.round_number}`}
                    </span>
                    <StatusBadge
                      tone={m.status === 'COMPLETED' ? 'emerald' : 'slate'}
                      label={m.status}
                    />
                  </div>
                  <div className="font-semibold text-white">
                    <div>{m.team_a_name}</div>
                    <div className="text-slate-500 text-[11px]">vs</div>
                    <div>{m.team_b_name}</div>
                  </div>
                  {m.score_text && (
                    <div className="font-mono text-emerald-400 font-bold">{m.score_text}</div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" />
            Drafted Teams ({data.teams.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {data.teams.map((t) => (
              <div
                key={t.id}
                className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{t.team_name}</span>
                  {t.group_name && (
                    <StatusBadge
                      tone={t.group_name === 'GROUP_1' ? 'emerald' : 'cyan'}
                      label={t.group_name.replace('_', ' ')}
                    />
                  )}
                </div>
                <div className="text-slate-400">
                  A: <strong className="text-slate-200">{t.captain?.player_name || '—'}</strong> • B:{' '}
                  <strong className="text-cyan-300">{t.pool_b_player?.player_name || 'TBA'}</strong>{' '}
                  • C:{' '}
                  <strong className="text-amber-300">{t.pool_c_player?.player_name || 'TBA'}</strong>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
