'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Dices,
  ExternalLink,
  Grid3X3,
  Plus,
  RefreshCw,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import OrganizerAuthGuard from '@/components/OrganizerAuthGuard';
import InlineAlert from '@/components/InlineAlert';
import LoadingState from '@/components/LoadingState';
import { StatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import {
  addLeaguePoolPlayers,
  assignLeagueTeamGroup,
  drawPoolPick,
  fetchAdminLeagueOverview,
  generateLeagueGroupMatches,
  generateLeagueKnockout,
  LeagueMatchItem,
  LeagueOverviewResponse,
  LeagueStandingsRow,
  randomizeLeagueGroups,
  removeLeaguePoolPlayer,
  updateLeagueMatchScore,
} from '@/lib/api';
import { formatFriendlyError } from '@/lib/utils';

type LeagueTab = 'POOLS' | 'DRAFT' | 'STANDINGS' | 'MATCHES';

function LeagueConsoleInner() {
  const params = useParams();
  const router = useRouter();
  const rawSlug = params?.slug;
  const slug = (Array.isArray(rawSlug) ? rawSlug[0] : rawSlug) || '';
  const { token: authCtxToken, logout } = useAuth();

  const [data, setData] = useState<LeagueOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<LeagueTab>('POOLS');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Add Pool Player state
  const [playerName, setPlayerName] = useState('');
  const [selectedPool, setSelectedPool] = useState<'A' | 'B' | 'C'>('A');
  const [selectedSubGroup, setSelectedSubGroup] = useState<'' | '1' | '2'>('');
  const [playerPhone, setPlayerPhone] = useState('');
  const [playerCity, setPlayerCity] = useState('');
  const [showBatch, setShowBatch] = useState(false);
  const [batchText, setBatchText] = useState('');

  // Lucky Draw Reveal Spotlight
  const [drawReveal, setDrawReveal] = useState<{
    teamName: string;
    poolBName?: string | null;
    poolCName?: string | null;
  } | null>(null);

  // Match Filtering & Set Score Modal
  const [matchStageFilter, setMatchStageFilter] = useState<'ALL' | 'GROUP_1' | 'GROUP_2' | 'KNOCKOUT'>('ALL');
  const [scoringMatch, setScoringMatch] = useState<LeagueMatchItem | null>(null);
  const [setScores, setSetScores] = useState<Array<{ a: string; b: string }>>([
    { a: '21', b: '15' },
    { a: '21', b: '17' },
    { a: '', b: '' },
  ]);
  const [courtNumber, setCourtNumber] = useState('Court 1');

  const getToken = useCallback(
    () =>
      authCtxToken ||
      (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null) ||
      undefined,
    [authCtxToken]
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const loadLeague = useCallback(async () => {
    if (!slug) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await fetchAdminLeagueOverview(slug, getToken());
      setData(res);
    } catch (err: any) {
      if (err?.status === 401 || err?.status === 403) {
        logout();
        router.replace(`/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}/league`)}`);
        return;
      }
      setErrorMsg(formatFriendlyError(err, 'Could not load league console.'));
    } finally {
      setLoading(false);
    }
  }, [slug, getToken, logout, router]);

  useEffect(() => {
    loadLeague();
  }, [loadLeague]);

  const handleAddSinglePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) return;
    setErrorMsg(null);
    setBusyAction('add-player');
    try {
      const res = await addLeaguePoolPlayers(
        slug,
        {
          player_name: playerName.trim(),
          pool: selectedPool,
          phone: playerPhone.trim() || undefined,
          city: playerCity.trim() || undefined,
          sub_group: selectedSubGroup || undefined,
        },
        getToken()
      );
      setData(res.league);
      setPlayerName('');
      setPlayerPhone('');
      setPlayerCity('');
      showToast(`Added to Pool ${selectedPool}.`);
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Could not add player.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBatchAdd = async () => {
    const names = batchText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length === 0) return;
    setErrorMsg(null);
    setBusyAction('batch-add');
    try {
      const res = await addLeaguePoolPlayers(
        slug,
        {
          players: names.map((name) => ({
            player_name: name,
            pool: selectedPool,
            sub_group: selectedSubGroup || undefined,
          })),
        },
        getToken()
      );
      setData(res.league);
      setBatchText('');
      setShowBatch(false);
      showToast(`Added ${res.added_count} players to Pool ${selectedPool}.`);
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Could not batch add players.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemovePlayer = async (playerId: string) => {
    setErrorMsg(null);
    setBusyAction(`del-${playerId}`);
    try {
      const next = await removeLeaguePoolPlayer(slug, playerId, getToken());
      setData(next);
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Could not remove player.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleDrawPick = async (teamId: string, teamName: string, pool: 'B' | 'C' | 'BOTH') => {
    setErrorMsg(null);
    setBusyAction(`draw-${teamId}-${pool}`);
    try {
      const res = await drawPoolPick(slug, { team_id: teamId, pool }, getToken());
      setData(res.league);
      setDrawReveal({
        teamName,
        poolBName: res.drawn_b?.player_name || null,
        poolCName: res.drawn_c?.player_name || null,
      });
      showToast(`Lucky draw complete for ${teamName}!`);
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Could not perform lucky draw pick.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRandomizeGroups = async () => {
    setErrorMsg(null);
    setBusyAction('rand-groups');
    try {
      const next = await randomizeLeagueGroups(slug, getToken());
      setData(next);
      showToast('Teams randomly split into Group 1 & Group 2.');
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Could not randomize groups.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleAssignSingleGroup = async (teamId: string, groupName?: 'GROUP_1' | 'GROUP_2') => {
    setErrorMsg(null);
    setBusyAction(`grp-${teamId}`);
    try {
      const next = await assignLeagueTeamGroup(slug, { team_id: teamId, group_name: groupName }, getToken());
      setData(next);
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Could not assign group.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateGroupMatches = async () => {
    setErrorMsg(null);
    setBusyAction('gen-group');
    try {
      const next = await generateLeagueGroupMatches(slug, getToken());
      setData(next);
      setActiveTab('MATCHES');
      showToast('Group stage fixtures generated.');
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Could not generate group fixtures.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateKnockout = async () => {
    setErrorMsg(null);
    setBusyAction('gen-ko');
    try {
      const next = await generateLeagueKnockout(slug, getToken());
      setData(next);
      setActiveTab('STANDINGS');
      showToast('Crossover Semi-Finals & Final generated.');
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Could not generate Semi-Finals & Final.'));
    } finally {
      setBusyAction(null);
    }
  };

  const openScoringModal = (m: LeagueMatchItem) => {
    setScoringMatch(m);
    setCourtNumber(m.court_number || 'Court 1');
    if (m.sets_json && m.sets_json.length > 0) {
      const mapped = [0, 1, 2].map((idx) =>
        m.sets_json[idx]
          ? { a: String(m.sets_json[idx].a), b: String(m.sets_json[idx].b) }
          : { a: '', b: '' }
      );
      setSetScores(mapped);
    } else {
      setSetScores([
        { a: '21', b: '15' },
        { a: '21', b: '17' },
        { a: '', b: '' },
      ]);
    }
  };

  const handleSaveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoringMatch) return;
    const validSets = setScores
      .filter((s) => s.a.trim() !== '' && s.b.trim() !== '')
      .map((s) => ({
        a: Math.max(0, Number(s.a) || 0),
        b: Math.max(0, Number(s.b) || 0),
      }));

    if (validSets.length === 0) {
      setErrorMsg('Enter at least Set 1 scores.');
      return;
    }

    setBusyAction(`score-${scoringMatch.id}`);
    setErrorMsg(null);
    try {
      const next = await updateLeagueMatchScore(
        slug,
        scoringMatch.id,
        { sets: validSets, court_number: courtNumber.trim() || undefined },
        getToken()
      );
      setData(next);
      setScoringMatch(null);
      showToast('Match score saved and standings updated.');
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Could not save match score.'));
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !data) {
    return <LoadingState fullScreen label="Loading Lucky Draw & League Console..." />;
  }

  const tourney = data?.tournament;
  const poolSize = tourney?.pool_size || 6;
  const teams = data?.teams || [];
  const matches = data?.matches || [];
  const filteredMatches = matches.filter((m) => {
    if (matchStageFilter === 'ALL') return true;
    if (matchStageFilter === 'KNOCKOUT') return m.stage === 'SEMI_FINAL' || m.stage === 'FINAL';
    return m.stage === matchStageFilter;
  });
  const sfMatches = matches.filter((m) => m.stage === 'SEMI_FINAL');
  const finalMatch = matches.find((m) => m.stage === 'FINAL');

  const renderStandingsGroup = (title: string, rows: LeagueStandingsRow[]) => (
    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden">
      <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
        <h3 className="text-sm font-bold text-white">{title}</h3>
        <span className="text-[11px] text-emerald-400 font-semibold">Top 2 qualify for SF</span>
      </div>

      {rows.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-400">
          No teams assigned to {title} yet.
        </div>
      ) : (
        <>
          {/* Mobile Standings Cards */}
          <div className="sm:hidden divide-y divide-slate-800">
            {rows.map((r) => (
              <div key={r.team_id} className="p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${
                        r.rank <= 2
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {r.rank}
                    </span>
                    <span className="font-bold text-white truncate">{r.team_name}</span>
                  </div>
                  <span className="font-bold text-emerald-300 shrink-0">
                    {r.matches_won}W • {r.sets_won}S • {r.points_won}P
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {[r.captain_name, r.pool_b_name, r.pool_c_name].filter(Boolean).join(' + ')}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Standings Table */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 uppercase text-[11px] border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Team</th>
                  <th className="py-2.5 px-3 text-center">P</th>
                  <th className="py-2.5 px-3 text-center text-emerald-300">Wins</th>
                  <th className="py-2.5 px-3 text-center">Sets Won</th>
                  <th className="py-2.5 px-3 text-center">Points Won</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {rows.map((r) => (
                  <tr key={r.team_id} className={r.rank <= 2 ? 'bg-emerald-500/5' : ''}>
                    <td className="py-2.5 px-3 font-bold">
                      <span
                        className={`inline-flex w-5 h-5 rounded-full items-center justify-center text-[11px] ${
                          r.rank <= 2
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {r.rank}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-white">{r.team_name}</div>
                      <div className="text-[11px] text-slate-400">
                        {[r.captain_name, r.pool_b_name, r.pool_c_name].filter(Boolean).join(' • ')}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center text-slate-300">{r.matches_played}</td>
                    <td className="py-2.5 px-3 text-center font-extrabold text-emerald-400">
                      {r.matches_won}
                    </td>
                    <td className="py-2.5 px-3 text-center font-semibold text-white">
                      {r.sets_won}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-cyan-300">
                      {r.points_won}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Header */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <Link
              href={`/admin/tournaments/${slug}`}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Console
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold text-white truncate">
                {tourney?.title || slug}
              </h1>
              <StatusBadge tone="cyan" label={`3-Pool League (${poolSize}/pool)`} />
            </div>
            <p className="text-xs text-slate-400">
              {tourney?.total_registered_players || 0}/{tourney?.total_capacity || poolSize * 3}{' '}
              players registered across Pools A, B, C
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href={`/t/${slug}/league`}
              target="_blank"
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
              Public League Board
            </Link>
            <button
              type="button"
              onClick={loadLeague}
              aria-label="Refresh league"
              className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white inline-flex items-center justify-center"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {toastMsg && (
          <InlineAlert variant="success" onDismiss={() => setToastMsg(null)}>
            {toastMsg}
          </InlineAlert>
        )}

        {errorMsg && (
          <InlineAlert variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </InlineAlert>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-800">
          {(
            [
              {
                id: 'POOLS',
                label: `1. Pools (${tourney?.total_registered_players || 0}/${
                  tourney?.total_capacity || poolSize * 3
                })`,
              },
              { id: 'DRAFT', label: `2. Lucky Draw (${teams.length} Teams)` },
              { id: 'STANDINGS', label: '3. Standings & Knockout' },
              { id: 'MATCHES', label: `4. Matches (${matches.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                activeTab === t.id
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: POOLS A, B, C */}
        {activeTab === 'POOLS' && (
          <div className="space-y-5">
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white">Add Players to Pools A, B, C</h2>
                  <p className="text-xs text-slate-400">
                    Pool A holds Captains ({poolSize} max). Pool B &amp; C hold draft players (
                    {poolSize} max each).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBatch((b) => !b)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-cyan-300 border border-cyan-500/30"
                >
                  {showBatch ? 'Single Add' : 'Batch Paste Names'}
                </button>
              </div>

              {showBatch ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Target Pool
                      </label>
                      <select
                        value={selectedPool}
                        onChange={(e) => setSelectedPool(e.target.value as 'A' | 'B' | 'C')}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-semibold"
                      >
                        <option value="A">Pool A (Captains)</option>
                        <option value="B">Pool B</option>
                        <option value="C">Pool C</option>
                      </select>
                    </div>
                    {poolSize === 8 && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Sub-Group (8-player pool)
                        </label>
                        <select
                          value={selectedSubGroup}
                          onChange={(e) => setSelectedSubGroup(e.target.value as '' | '1' | '2')}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                        >
                          <option value="">None</option>
                          <option value="1">Sub-group 1</option>
                          <option value="2">Sub-group 2</option>
                        </select>
                      </div>
                    )}
                  </div>
                  <textarea
                    rows={4}
                    value={batchText}
                    onChange={(e) => setBatchText(e.target.value)}
                    placeholder="Paste player names separated by new lines or commas..."
                    className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    disabled={busyAction === 'batch-add'}
                    onClick={handleBatchAdd}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-50"
                  >
                    {busyAction === 'batch-add' ? 'Adding...' : `Add Batch to Pool ${selectedPool}`}
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleAddSinglePlayer}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end"
                >
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      Player Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="e.g., Rahul Sharma"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">Pool</label>
                    <select
                      value={selectedPool}
                      onChange={(e) => setSelectedPool(e.target.value as 'A' | 'B' | 'C')}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-semibold"
                    >
                      <option value="A">Pool A (Captain)</option>
                      <option value="B">Pool B</option>
                      <option value="C">Pool C</option>
                    </select>
                  </div>
                  {poolSize === 8 ? (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Sub-Group
                      </label>
                      <select
                        value={selectedSubGroup}
                        onChange={(e) => setSelectedSubGroup(e.target.value as '' | '1' | '2')}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                      >
                        <option value="">None</option>
                        <option value="1">Sub-group 1</option>
                        <option value="2">Sub-group 2</option>
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        City (Optional)
                      </label>
                      <input
                        type="text"
                        value={playerCity}
                        onChange={(e) => setPlayerCity(e.target.value)}
                        placeholder="Faridabad"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      Phone (Optional)
                    </label>
                    <input
                      type="tel"
                      value={playerPhone}
                      onChange={(e) => setPlayerPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction === 'add-player'}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Add Player
                  </button>
                </form>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(['A', 'B', 'C'] as const).map((poolKey) => {
                const playersList = data?.pools[poolKey] || [];
                const titleMap = {
                  A: 'Pool A — Captains',
                  B: 'Pool B — Draft Pool',
                  C: 'Pool C — Draft Pool',
                };
                return (
                  <div
                    key={poolKey}
                    className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                      <span className="text-sm font-bold text-white">{titleMap[poolKey]}</span>
                      <span className="text-xs font-bold text-emerald-400">
                        {playersList.length}/{poolSize}
                      </span>
                    </div>
                    <div className="p-3 space-y-2">
                      {playersList.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4 text-center">
                          No players in Pool {poolKey} yet.
                        </p>
                      ) : (
                        playersList.map((p, idx) => (
                          <div
                            key={p.id}
                            className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">
                                {idx + 1}. {p.player_name}
                              </div>
                              <div className="text-[11px] text-slate-400 flex items-center gap-2">
                                {p.sub_group && (
                                  <span className="text-cyan-300">Sub {p.sub_group}</span>
                                )}
                                {p.assigned_team_id && (
                                  <span className="text-emerald-400">Assigned</span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label={`Remove ${p.player_name}`}
                              disabled={busyAction === `del-${p.id}`}
                              onClick={() => handleRemovePlayer(p.id)}
                              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-400 hover:text-rose-400"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: LUCKY DRAW STAGE */}
        {activeTab === 'DRAFT' && (
          <div className="space-y-5">
            {drawReveal && (
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-500/20 via-cyan-500/15 to-amber-500/20 border border-emerald-400/50 space-y-2 text-center">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  <Sparkles className="w-4 h-4" />
                  Live Lucky Draw Pick
                </div>
                <h2 className="text-lg sm:text-xl font-black text-white">{drawReveal.teamName}</h2>
                <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
                  {drawReveal.poolBName && (
                    <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-cyan-400/40 text-cyan-200 font-bold">
                      Pool B: {drawReveal.poolBName}
                    </span>
                  )}
                  {drawReveal.poolCName && (
                    <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-amber-400/40 text-amber-200 font-bold">
                      Pool C: {drawReveal.poolCName}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-300 space-y-0.5">
                <div className="font-bold text-white text-sm">
                  Unassigned Pool B: {data?.pool_counts.unassigned_B ?? 0} • Unassigned Pool C:{' '}
                  {data?.pool_counts.unassigned_C ?? 0}
                </div>
                <p className="text-slate-400">
                  Draw 1 Pool B &amp; 1 Pool C player per Pool A captain, then split teams into Group
                  1 &amp; Group 2.
                </p>
              </div>
              <button
                type="button"
                disabled={busyAction === 'rand-groups' || teams.length < 4}
                onClick={handleRandomizeGroups}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
              >
                <Shuffle className="w-4 h-4" />
                Randomize Group 1 &amp; Group 2
              </button>
            </div>

            {teams.length === 0 ? (
              <div className="p-10 text-center rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2">
                <Users className="w-8 h-8 text-slate-600 mx-auto" />
                <div className="text-sm font-bold text-white">No Pool A Captains Yet</div>
                <p className="text-xs text-slate-400">
                  Add captains to Pool A in the Pools tab to create teams for the Lucky Draw.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {teams.map((team) => (
                  <div
                    key={team.id}
                    className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
                      <div>
                        <div className="text-[11px] font-mono text-emerald-400">
                          TEAM #{team.team_number}
                        </div>
                        <h3 className="text-sm font-bold text-white">{team.team_name}</h3>
                      </div>
                      {team.group_name ? (
                        <StatusBadge
                          tone={team.group_name === 'GROUP_1' ? 'emerald' : 'cyan'}
                          label={team.group_name === 'GROUP_1' ? 'Group 1' : 'Group 2'}
                        />
                      ) : (
                        <StatusBadge tone="slate" label="No Group" />
                      )}
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex justify-between">
                        <span className="text-slate-400">Pool A (Captain)</span>
                        <strong className="text-white">{team.captain?.player_name || '—'}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-slate-400">Pool B</span>
                        {team.pool_b_player ? (
                          <strong className="text-cyan-300">{team.pool_b_player.player_name}</strong>
                        ) : (
                          <button
                            type="button"
                            disabled={busyAction === `draw-${team.id}-B`}
                            onClick={() => handleDrawPick(team.id, team.team_name, 'B')}
                            className="min-h-[44px] px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 font-bold"
                          >
                            Draw Pool B
                          </button>
                        )}
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-slate-400">Pool C</span>
                        {team.pool_c_player ? (
                          <strong className="text-amber-300">{team.pool_c_player.player_name}</strong>
                        ) : (
                          <button
                            type="button"
                            disabled={busyAction === `draw-${team.id}-C`}
                            onClick={() => handleDrawPick(team.id, team.team_name, 'C')}
                            className="min-h-[44px] px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 font-bold"
                          >
                            Draw Pool C
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {!team.pool_b_player && !team.pool_c_player && (
                        <button
                          type="button"
                          disabled={busyAction === `draw-${team.id}-BOTH`}
                          onClick={() => handleDrawPick(team.id, team.team_name, 'BOTH')}
                          className="min-h-[44px] flex-1 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5"
                        >
                          <Dices className="w-4 h-4" />
                          Draw Both (B + C)
                        </button>
                      )}
                      {!team.group_name && (
                        <button
                          type="button"
                          disabled={busyAction === `grp-${team.id}`}
                          onClick={() => handleAssignSingleGroup(team.id)}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold"
                        >
                          Draw Group
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: STANDINGS & KNOCKOUT */}
        {activeTab === 'STANDINGS' && (
          <div className="space-y-5">
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-400">
                Sorted automatically by <strong className="text-white">Wins</strong> &rarr;{' '}
                <strong className="text-white">Sets Won</strong> &rarr;{' '}
                <strong className="text-white">Points Won</strong>.
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyAction === 'gen-group'}
                  onClick={handleGenerateGroupMatches}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold text-xs inline-flex items-center gap-1.5"
                >
                  <Grid3X3 className="w-4 h-4 text-emerald-400" />
                  Generate Group Matches
                </button>
                <button
                  type="button"
                  disabled={busyAction === 'gen-ko'}
                  onClick={handleGenerateKnockout}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                >
                  <Trophy className="w-4 h-4" />
                  Generate Semi-Finals &amp; Final
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {renderStandingsGroup('Group 1 Standings', data?.standings.GROUP_1 || [])}
              {renderStandingsGroup('Group 2 Standings', data?.standings.GROUP_2 || [])}
            </div>

            {(sfMatches.length > 0 || finalMatch) && (
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/90 border border-amber-500/30 space-y-4">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  Crossover Semi-Finals &amp; Final
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {sfMatches.map((sf, idx) => (
                    <div
                      key={sf.id}
                      className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-cyan-300">
                          Semi-Final {idx + 1} ({idx === 0 ? 'G1 #1 vs G2 #2' : 'G1 #2 vs G2 #1'})
                        </span>
                        <StatusBadge
                          tone={sf.status === 'COMPLETED' ? 'emerald' : 'slate'}
                          label={sf.status}
                        />
                      </div>
                      <div className="space-y-1 font-semibold text-white">
                        <div className={sf.winner_team_id === sf.team_a_id ? 'text-emerald-400' : ''}>
                          {sf.team_a_name}
                        </div>
                        <div className="text-slate-500 text-[11px]">vs</div>
                        <div className={sf.winner_team_id === sf.team_b_id ? 'text-emerald-400' : ''}>
                          {sf.team_b_name}
                        </div>
                      </div>
                      {sf.score_text && (
                        <div className="font-mono text-amber-300 font-bold">{sf.score_text}</div>
                      )}
                      <button
                        type="button"
                        onClick={() => openScoringModal(sf)}
                        className="w-full min-h-[44px] py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
                      >
                        {sf.status === 'COMPLETED' ? 'Edit Score' : 'Score Semi-Final'}
                      </button>
                    </div>
                  ))}

                  {finalMatch && (
                    <div className="p-3.5 rounded-xl bg-slate-950 border border-amber-500/40 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-300">Championship Final</span>
                        <StatusBadge
                          tone={finalMatch.status === 'COMPLETED' ? 'emerald' : 'amber'}
                          label={finalMatch.status}
                        />
                      </div>
                      <div className="space-y-1 font-semibold text-white">
                        <div
                          className={
                            finalMatch.winner_team_id &&
                            finalMatch.winner_team_id === finalMatch.team_a_id
                              ? 'text-emerald-400'
                              : ''
                          }
                        >
                          {finalMatch.team_a_name}
                        </div>
                        <div className="text-slate-500 text-[11px]">vs</div>
                        <div
                          className={
                            finalMatch.winner_team_id &&
                            finalMatch.winner_team_id === finalMatch.team_b_id
                              ? 'text-emerald-400'
                              : ''
                          }
                        >
                          {finalMatch.team_b_name}
                        </div>
                      </div>
                      {finalMatch.score_text && (
                        <div className="font-mono text-amber-300 font-bold">
                          {finalMatch.score_text}
                        </div>
                      )}
                      {finalMatch.winner_team_name && (
                        <div className="text-emerald-400 font-bold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Champion: {finalMatch.winner_team_name}
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={!finalMatch.team_a_id || !finalMatch.team_b_id}
                        onClick={() => openScoringModal(finalMatch)}
                        className="w-full min-h-[44px] py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-bold"
                      >
                        {finalMatch.status === 'COMPLETED' ? 'Edit Final Score' : 'Score Final'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: MATCHES */}
        {activeTab === 'MATCHES' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {(
                  [
                    { id: 'ALL', label: `All (${matches.length})` },
                    { id: 'GROUP_1', label: 'Group 1' },
                    { id: 'GROUP_2', label: 'Group 2' },
                    { id: 'KNOCKOUT', label: 'Semi-Finals & Final' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setMatchStageFilter(f.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
                      matchStageFilter === f.id
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-slate-900 border border-slate-800 text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={busyAction === 'gen-group'}
                onClick={handleGenerateGroupMatches}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
              >
                Generate Group Fixtures
              </button>
            </div>

            {filteredMatches.length === 0 ? (
              <div className="p-10 text-center rounded-2xl bg-slate-900/70 border border-slate-800 text-xs text-slate-400">
                No matches generated yet. Split teams into Group 1 &amp; Group 2, then click Generate
                Group Fixtures.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredMatches.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <span className="font-mono font-bold text-emerald-400">
                        M{m.match_number} • {m.stage.replace('_', ' ')}
                      </span>
                      <StatusBadge
                        tone={m.status === 'COMPLETED' ? 'emerald' : 'slate'}
                        label={m.court_number || m.status}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div
                        className={`p-2 rounded-lg border flex justify-between ${
                          m.winner_team_id && m.winner_team_id === m.team_a_id
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                            : 'bg-slate-950 border-slate-800 text-white'
                        }`}
                      >
                        <span className="truncate">{m.team_a_name}</span>
                        <span className="font-mono">{m.team_a_sets_won}</span>
                      </div>
                      <div
                        className={`p-2 rounded-lg border flex justify-between ${
                          m.winner_team_id && m.winner_team_id === m.team_b_id
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                            : 'bg-slate-950 border-slate-800 text-white'
                        }`}
                      >
                        <span className="truncate">{m.team_b_name}</span>
                        <span className="font-mono">{m.team_b_sets_won}</span>
                      </div>
                    </div>

                    {m.score_text && (
                      <div className="font-mono text-amber-300 font-bold text-center">
                        {m.score_text}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={!m.team_a_id || !m.team_b_id}
                      onClick={() => openScoringModal(m)}
                      className="w-full min-h-[44px] py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold"
                    >
                      {m.status === 'COMPLETED' ? 'Edit Set Score' : 'Enter Set Score'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Set Score Modal */}
      {scoringMatch && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveScore}
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  Match M{scoringMatch.match_number} Set Scores
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {scoringMatch.team_a_name} vs {scoringMatch.team_b_name}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setScoringMatch(null)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Court</label>
              <input
                type="text"
                value={courtNumber}
                onChange={(e) => setCourtNumber(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold text-slate-400 text-center">
                <div className="text-left">Set</div>
                <div className="truncate">{scoringMatch.team_a_name}</div>
                <div className="truncate">{scoringMatch.team_b_name}</div>
              </div>
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="grid grid-cols-3 gap-2 items-center">
                  <span className="text-xs font-bold text-slate-300">
                    Set {idx + 1} {idx === 2 ? '(Opt)' : ''}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    aria-label={`Set ${idx + 1} Team A`}
                    value={setScores[idx].a}
                    onChange={(e) =>
                      setSetScores((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, a: e.target.value } : row))
                      )
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white text-center"
                  />
                  <input
                    type="number"
                    min={0}
                    max={99}
                    aria-label={`Set ${idx + 1} Team B`}
                    value={setScores[idx].b}
                    onChange={(e) =>
                      setSetScores((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, b: e.target.value } : row))
                      )
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white text-center"
                  />
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setScoringMatch(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction === `score-${scoringMatch.id}`}
                className="min-h-[44px] flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
              >
                {busyAction === `score-${scoringMatch.id}` ? 'Saving...' : 'Save Score'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function LeagueConsolePage() {
  return (
    <OrganizerAuthGuard>
      <LeagueConsoleInner />
    </OrganizerAuthGuard>
  );
}
