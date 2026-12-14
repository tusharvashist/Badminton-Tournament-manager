'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Trophy,
  Users,
  CreditCard,
  AlertTriangle,
  Clock,
  Layers,
  Search,
  Check,
  X,
  ExternalLink,
  ChevronDown,
  RefreshCw,
  Eye,
  Copy,
  Lock,
  FileSpreadsheet,
  DollarSign,
  MapPin,
  Tag,
  Edit3,
  Award,
  ArrowUpRight,
  GripVertical,
  PlayCircle,
  Plus,
  Minus,
  Radio,
  Flame,
  ZoomIn,
  ZoomOut,
  UserPlus,
  AlertCircle,
  Settings,
} from 'lucide-react';
import ConfirmPartnerModal, { ConfirmPartnerTarget } from '@/components/ConfirmPartnerModal';
import ReviewPaymentModal from '@/components/ReviewPaymentModal';
import {
  fetchAdminDashboard,
  fetchAdminTournaments,
  approvePayment,
  rejectPayment,
  updateEntrySeeding,
  generateCategoryDraw,
  fetchTournamentMatches,
  updateMatchScoreAndCourt,
  downloadTournamentExport,
  TournamentMatchListItem,
  AdminDashboardData,
  AdminCategoryBreakdown,
  AdminPaymentQueueItem,
} from '@/lib/api';
import { formatCurrency, formatFriendlyError } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import LoadingState from '@/components/LoadingState';
import {
  TournamentStatusBadge,
  PaymentVerificationBadge,
  EntryPaymentStatusBadge,
  EntryStatusBadge,
  MatchStatusBadge,
  PartnerStatusBadge,
} from '@/components/StatusBadge';
import InlineAlert from '@/components/InlineAlert';

export default function OrganizerAdminDashboard() {
  const params = useParams();
  const router = useRouter();
  const slug = (params?.slug as string) || '';

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authLoaded, setAuthLoaded] = useState<boolean>(false);

  const [dashboardData, setDashboardData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [switcherTournaments, setSwitcherTournaments] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<
    'OVERVIEW' | 'CATEGORIES' | 'ENTRIES' | 'PAYMENTS' | 'COURTS'
  >('OVERVIEW');

  // Court Control & Live Scoring
  const [courtMatches, setCourtMatches] = useState<TournamentMatchListItem[]>([]);
  const [courtMatchesLoading, setCourtMatchesLoading] = useState(false);
  const [courtFilter, setCourtFilter] = useState<string>('ALL');
  const [courtStatusFilter, setCourtStatusFilter] = useState<string>('ALL');
  const [activeScoringMatch, setActiveScoringMatch] = useState<TournamentMatchListItem | null>(null);

  const [set1A, setSet1A] = useState<number>(15);
  const [set1B, setSet1B] = useState<number>(12);
  const [set2A, setSet2A] = useState<number>(13);
  const [set2B, setSet2B] = useState<number>(15);
  const [set3A, setSet3A] = useState<number>(15);
  const [set3B, setSet3B] = useState<number>(11);
  const [activeSetNum, setActiveSetNum] = useState<1 | 2 | 3>(1);
  const [scoringCourtNumber, setScoringCourtNumber] = useState<string>('Court 1');
  const [selectedWinnerId, setSelectedWinnerId] = useState<string | null>(null);
  const [savingScore, setSavingScore] = useState(false);

  // Entries Filters
  const [entryCategoryFilter, setEntryCategoryFilter] = useState<string>('ALL');
  const [entryStatusFilter, setEntryStatusFilter] = useState<'ALL' | 'CONFIRMED' | 'PENDING'>('ALL');
  const [entrySearchQuery, setEntrySearchQuery] = useState<string>('');

  // Payment Queue Filter
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<
    'ALL' | 'PENDING' | 'PARTIALLY_APPROVED' | 'APPROVED' | 'REJECTED'
  >('PENDING');

  // Modals
  const [previewScreenshot, setPreviewScreenshot] = useState<{
    url: string;
    utr: string;
    playerName: string;
    amount: number;
    paymentId: string;
    status: string;
  } | null>(null);
  const [screenshotZoomed, setScreenshotZoomed] = useState(false);
  const [screenshotLoadError, setScreenshotLoadError] = useState(false);
  const [reviewModalPayment, setReviewModalPayment] = useState<AdminPaymentQueueItem | null>(null);

  const [processingPaymentId, setProcessingPaymentId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [editingClubEntryId, setEditingClubEntryId] = useState<string | null>(null);
  const [editingClubValue, setEditingClubValue] = useState<string>('');
  const [adminPartnerTarget, setAdminPartnerTarget] = useState<ConfirmPartnerTarget | null>(null);

  const [generatingDrawCatCode, setGeneratingDrawCatCode] = useState<string | null>(null);
  const [drawModalData, setDrawModalData] = useState<{
    categoryId?: string;
    categoryName: string;
    categoryCode: string;
    bracketSize: number;
    totalEntries: number;
    byesCount: number;
    roundsCount: number;
    seedAnchors: { seed: number; player: string; slot: number }[];
  } | null>(null);

  const { token: authCtxToken, logout } = useAuth();

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    let resolvedToken = authCtxToken;
    if (!resolvedToken && typeof window !== 'undefined') {
      resolvedToken = localStorage.getItem('shuttlepro_token');
    }
    setAuthToken(resolvedToken || null);
    setAuthLoaded(true);
  }, [authCtxToken]);

  async function loadDashboard(showRefreshIndicator = false, tokenOverride?: string) {
    const tokenToUse =
      tokenOverride ||
      authToken ||
      (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);

    if (!tokenToUse) {
      router.replace(
        `/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}`)}`
      );
      return;
    }

    try {
      if (showRefreshIndicator) setRefreshing(true);
      else setLoading(true);

      const data = await fetchAdminDashboard(slug, tokenToUse);
      setDashboardData(data);
      setErrorMessage(null);
      setAccessDenied(false);

      try {
        const orgTourneys = await fetchAdminTournaments(tokenToUse);
        if (Array.isArray(orgTourneys) && orgTourneys.length > 0) {
          setSwitcherTournaments(orgTourneys);
        }
      } catch {
        // ignore switcher background error
      }
    } catch (err: any) {
      if (
        err.status === 401 ||
        err.message?.includes('401') ||
        err.message?.toLowerCase().includes('credentials') ||
        err.message?.toLowerCase().includes('not authenticated')
      ) {
        logout();
        router.replace(
          `/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}`)}`
        );
        return;
      }
      if (
        err.status === 403 ||
        err.status === 404 ||
        err.message?.includes('403') ||
        err.message?.includes('404') ||
        err.message?.toLowerCase().includes('not found') ||
        err.message?.toLowerCase().includes('forbidden')
      ) {
        setAccessDenied(true);
      }
      setErrorMessage(formatFriendlyError(err, 'Could not load dashboard.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (!authLoaded || !slug) return;
    if (!authToken) {
      router.replace(
        `/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}`)}`
      );
      return;
    }
    loadDashboard(false, authToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoaded, slug, authToken]);

  const handleApprovePayment = async (paymentId: string) => {
    try {
      setProcessingPaymentId(paymentId);
      await approvePayment(paymentId, authToken || undefined);

      if (dashboardData) {
        setDashboardData({
          ...dashboardData,
          payments_queue: dashboardData.payments_queue.map((p) =>
            p.id === paymentId
              ? { ...p, verification_status: 'APPROVED' as const, verified_at: new Date().toISOString() }
              : p
          ),
          entries: dashboardData.entries.map((e) =>
            e.payment_id === paymentId
              ? { ...e, payment_status: 'APPROVED' as const, rejection_comment: null, status: 'REGISTERED' as const }
              : e
          ),
        });
      }

      if (previewScreenshot?.paymentId === paymentId) {
        setPreviewScreenshot(null);
      }

      showToast('success', 'Payment approved. Linked entries marked Payment Accepted.');
      await loadDashboard(true);
    } catch (err: any) {
      showToast('error', formatFriendlyError(err, 'Could not approve payment.'));
    } finally {
      setProcessingPaymentId(null);
    }
  };

  const handleRejectPayment = async (paymentId: string) => {
    if (!confirm('Mark this payment as Payment Pending? Entries remain active so the player can retry.'))
      return;
    try {
      setProcessingPaymentId(paymentId);
      await rejectPayment(paymentId, authToken || undefined);

      if (dashboardData) {
        setDashboardData({
          ...dashboardData,
          payments_queue: dashboardData.payments_queue.map((p) =>
            p.id === paymentId
              ? { ...p, verification_status: 'REJECTED' as const, verified_at: new Date().toISOString() }
              : p
          ),
          entries: dashboardData.entries.map((e) =>
            e.payment_id === paymentId
              ? {
                  ...e,
                  payment_status: 'PAYMENT_PENDING' as const,
                  rejection_comment: 'Payment incomplete / rejected by organizer',
                  status: 'REGISTERED' as const,
                }
              : e
          ),
        });
      }

      if (previewScreenshot?.paymentId === paymentId) {
        setPreviewScreenshot(null);
      }

      showToast('success', 'Payment marked Pending Retry (entries remain registered).');
    } catch (err: any) {
      showToast('error', formatFriendlyError(err, 'Could not reject payment.'));
    } finally {
      setProcessingPaymentId(null);
    }
  };

  const handleSeedChange = async (
    entryId: string,
    categoryCode: string,
    newSeedRank: number | null
  ) => {
    if (!dashboardData) return;

    const updatedEntries = dashboardData.entries.map((entry) => {
      if (entry.id === entryId) return { ...entry, seed_rank: newSeedRank };
      if (newSeedRank !== null && entry.category_code === categoryCode && entry.seed_rank === newSeedRank) {
        return { ...entry, seed_rank: null };
      }
      return entry;
    });

    setDashboardData({ ...dashboardData, entries: updatedEntries });
    const playerName = dashboardData.entries.find((e) => e.id === entryId)?.player1_name || 'Player';

    try {
      await updateEntrySeeding(entryId, { seed_rank: newSeedRank }, authToken || undefined);
      showToast('success', `Updated seed for ${playerName}.`);
    } catch {
      showToast('error', `Could not save seed for ${playerName}.`);
    }
  };

  const handleClubGroupSave = async (entryId: string, newClubValue: string) => {
    if (!dashboardData) return;
    const currentEntry = dashboardData.entries.find((e) => e.id === entryId);
    const cleanClub = newClubValue.trim() || currentEntry?.player1_city || 'General';

    setDashboardData({
      ...dashboardData,
      entries: dashboardData.entries.map((entry) =>
        entry.id === entryId ? { ...entry, club_or_pool_group: cleanClub } : entry
      ),
    });
    setEditingClubEntryId(null);

    try {
      await updateEntrySeeding(entryId, { club_or_pool_group: cleanClub }, authToken || undefined);
      showToast('success', `Pool group set to "${cleanClub}".`);
    } catch {
      showToast('error', 'Could not update pool group.');
    }
  };

  const handleGenerateDraw = async (cat: AdminCategoryBreakdown) => {
    try {
      setGeneratingDrawCatCode(cat.code);
      const catId =
        cat.id ||
        dashboardData?.entries.find((e) => e.category_code === cat.code)?.category_id ||
        cat.code;
      const bracketRes = await generateCategoryDraw(catId, authToken || undefined);

      const catEntries =
        dashboardData?.entries.filter((e) => e.category_code === cat.code && e.status === 'CONFIRMED') ||
        [];
      const bSize = bracketRes.bracket_size || 16;
      const numByes = Math.max(0, bSize - Math.max(catEntries.length, 2));

      setDrawModalData({
        categoryId: cat.id ? String(cat.id) : undefined,
        categoryName: cat.name,
        categoryCode: cat.code,
        bracketSize: bSize,
        totalEntries: Math.max(catEntries.length, cat.confirmed_count),
        byesCount: numByes,
        roundsCount: bracketRes.rounds?.length || Math.log2(bSize),
        seedAnchors: [1, 2, 3, 4].map((seedNum) => {
          const found = catEntries.find((e) => e.seed_rank === seedNum);
          const slotMap: Record<number, number> = {
            1: 1,
            2: bSize,
            3: bSize / 2 + 1,
            4: bSize / 2,
          };
          return {
            seed: seedNum,
            player: found?.player1_name || `Seed ${seedNum}`,
            slot: slotMap[seedNum],
          };
        }),
      });
    } catch (err: any) {
      showToast('error', formatFriendlyError(err, 'Could not generate draw.'));
    } finally {
      setGeneratingDrawCatCode(null);
    }
  };

  const loadCourtMatches = async () => {
    try {
      setCourtMatchesLoading(true);
      const matches = await fetchTournamentMatches(slug, {
        court_number: courtFilter === 'ALL' ? undefined : courtFilter,
        status: courtStatusFilter === 'ALL' ? undefined : courtStatusFilter,
      });
      setCourtMatches(matches);
    } catch (err) {
      console.error('Failed to load court matches:', err);
    } finally {
      setCourtMatchesLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'COURTS') {
      loadCourtMatches();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, courtFilter, courtStatusFilter, slug]);

  const handleOpenScoring = (match: TournamentMatchListItem) => {
    setActiveScoringMatch(match);
    setScoringCourtNumber(match.court_number || 'Court 1');
    setSelectedWinnerId(match.winner_entry_id || match.winner_entry?.id || null);

    if (match.score_text) {
      const parts = match.score_text.split(',').map((s) => s.trim());
      const parsePair = (idx: number): [number, number] => {
        if (!parts[idx]) return [0, 0];
        const [a, b] = parts[idx].split('-').map((v) => parseInt(v.trim(), 10) || 0);
        return [a, b];
      };
      const [s1a, s1b] = parsePair(0);
      const [s2a, s2b] = parsePair(1);
      const [s3a, s3b] = parsePair(2);
      setSet1A(s1a);
      setSet1B(s1b);
      setSet2A(s2a);
      setSet2B(s2b);
      setSet3A(s3a);
      setSet3B(s3b);
    } else {
      setSet1A(0);
      setSet1B(0);
      setSet2A(0);
      setSet2B(0);
      setSet3A(0);
      setSet3B(0);
    }
    setActiveSetNum(1);
  };

  const handleInlineCourtAssign = async (matchId: string, courtNum: string) => {
    try {
      await updateMatchScoreAndCourt(
        matchId,
        { court_number: courtNum, status: 'ON_COURT' },
        authToken || undefined
      );
      setCourtMatches((prev) =>
        prev.map((m) => (m.id === matchId ? { ...m, court_number: courtNum, status: 'ON_COURT' } : m))
      );
      showToast('success', `Match assigned to ${courtNum}.`);
    } catch (err: any) {
      showToast('error', err.message || 'Could not assign court.');
    }
  };

  const getCurrentScoreString = () => {
    const sets = [`${set1A}-${set1B}`];
    if (set2A > 0 || set2B > 0) sets.push(`${set2A}-${set2B}`);
    if (set3A > 0 || set3B > 0) sets.push(`${set3A}-${set3B}`);
    return sets.join(', ');
  };

  const handleSaveMatchScore = async (newStatus: 'ON_COURT' | 'COMPLETED') => {
    if (!activeScoringMatch) return;
    setSavingScore(true);
    try {
      const scoreStr = getCurrentScoreString();
      let winnerId = selectedWinnerId;

      if (newStatus === 'COMPLETED' && !winnerId) {
        let setsA = 0;
        let setsB = 0;
        if (set1A >= 15 && set1A > set1B) setsA++;
        else if (set1B >= 15 && set1B > set1A) setsB++;
        if (set2A >= 15 && set2A > set2B) setsA++;
        else if (set2B >= 15 && set2B > set2A) setsB++;
        if (set3A >= 15 && set3A > set3B) setsA++;
        else if (set3B >= 15 && set3B > set3A) setsB++;

        if (setsA > setsB && activeScoringMatch.slot_a_entry?.id) {
          winnerId = activeScoringMatch.slot_a_entry.id;
        } else if (setsB > setsA && activeScoringMatch.slot_b_entry?.id) {
          winnerId = activeScoringMatch.slot_b_entry.id;
        } else if (activeScoringMatch.slot_a_entry?.id) {
          winnerId = activeScoringMatch.slot_a_entry.id;
        }
      }

      await updateMatchScoreAndCourt(
        activeScoringMatch.id,
        {
          court_number: scoringCourtNumber,
          score_text: scoreStr,
          score: scoreStr,
          status: newStatus,
          winner_entry_id: winnerId || undefined,
        },
        authToken || undefined
      );

      showToast(
        'success',
        newStatus === 'COMPLETED'
          ? `Match M${activeScoringMatch.match_number} completed.`
          : `Match M${activeScoringMatch.match_number} updated on ${scoringCourtNumber}.`
      );
      await loadCourtMatches();
      setActiveScoringMatch(null);
    } catch (err: any) {
      showToast('error', err.message || 'Could not save score.');
    } finally {
      setSavingScore(false);
    }
  };

  const handleExportReport = async (
    exportType: 'meals_and_refreshments' | 'player_audit' | 'financial'
  ) => {
    try {
      await downloadTournamentExport(slug, exportType, authToken || undefined);
      showToast('success', 'CSV report downloaded.');
    } catch (err: any) {
      showToast('error', err.message || 'Export failed.');
    }
  };

  const filteredEntries = useMemo(() => {
    if (!dashboardData?.entries) return [];
    return dashboardData.entries.filter((entry) => {
      if (entryCategoryFilter !== 'ALL' && entry.category_code !== entryCategoryFilter) return false;
      if (entryStatusFilter !== 'ALL' && entry.status !== entryStatusFilter) return false;
      if (entrySearchQuery.trim()) {
        const q = entrySearchQuery.toLowerCase();
        return (
          entry.player1_name.toLowerCase().includes(q) ||
          (entry.player2_name || '').toLowerCase().includes(q) ||
          (entry.club_or_pool_group || '').toLowerCase().includes(q) ||
          entry.player1_city.toLowerCase().includes(q) ||
          entry.category_code.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [dashboardData?.entries, entryCategoryFilter, entryStatusFilter, entrySearchQuery]);

  const filteredPayments = useMemo(() => {
    if (!dashboardData?.payments_queue) return [];
    return dashboardData.payments_queue.filter((item) => {
      if (paymentStatusFilter === 'ALL') return true;
      return item.verification_status === paymentStatusFilter;
    });
  }, [dashboardData?.payments_queue, paymentStatusFilter]);

  if (loading && !dashboardData) {
    return <LoadingState fullScreen label="Loading tournament console..." />;
  }

  const { tournament, all_tournaments, analytics, category_breakdown } = dashboardData || {
    tournament: {
      id: '',
      title: slug,
      slug,
      venue: '',
      start_date: '',
      end_date: '',
      age_cutoff_date: '',
      status: 'OPEN',
      max_non_mixed_events: 3,
      max_mixed_events: 1,
    },
    all_tournaments: [],
    analytics: {
      total_approved_fees: 0,
      total_pending_fees: 0,
      total_rejected_fees: 0,
      total_confirmed_players: 0,
      total_confirmed_entries: 0,
      total_pending_entries: 0,
      category_alerts: { cancellation_risk_count: 0, tier_1_unlocked_count: 0, tier_2_unlocked_count: 0 },
    },
    category_breakdown: [],
    entries: [],
    payments_queue: [],
  };

  const totalFees = analytics.total_approved_fees + analytics.total_pending_fees;
  const approvedPct = totalFees > 0 ? Math.round((analytics.total_approved_fees / totalFees) * 100) : 0;
  const switcherList = switcherTournaments.length > 0 ? switcherTournaments : all_tournaments;

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white px-4">
        <div className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-rose-500/30 text-center space-y-4">
          <Lock className="w-8 h-8 text-rose-400 mx-auto" />
          <h1 className="text-lg font-bold text-white">Access Denied</h1>
          <p className="text-xs text-slate-400">
            You do not have permission to manage this tournament, or it was not found.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-2">
            <Link
              href="/admin"
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
            >
              My Tournaments
            </Link>
            <Link
              href="/admin/tournaments/new"
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 border border-slate-700 font-semibold text-xs"
            >
              Create Tournament
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Console Header Bar */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <TournamentStatusBadge status={tournament.status} />
                <span className="text-xs text-slate-400">Cutoff: {tournament.age_cutoff_date}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-white truncate">
                {tournament.title}
              </h1>
              <p className="text-xs text-slate-400 flex items-center gap-1.5 truncate">
                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">{tournament.venue}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {switcherList.length > 1 && (
                <div className="relative">
                  <select
                    aria-label="Switch tournament"
                    value={slug}
                    onChange={(e) => router.push(`/admin/tournaments/${e.target.value}`)}
                    className="min-h-[44px] appearance-none bg-slate-950 border border-slate-700 rounded-xl py-2 pl-3 pr-8 text-xs font-semibold text-white focus:outline-none focus:border-emerald-500 max-w-[200px] truncate"
                  >
                    {switcherList.map((t) => (
                      <option key={t.id} value={t.slug} className="bg-slate-900 text-white">
                        {t.title}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              )}

              {(tournament.format === 'LEAGUE' || tournament.league_mode === 'POOL_TEAMS') && (
                <Link
                  href={`/admin/tournaments/${slug}/league`}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition inline-flex items-center gap-1.5"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Lucky Draw &amp; League
                </Link>
              )}

              <Link
                href={`/admin/tournaments/${slug}/edit`}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition inline-flex items-center gap-1.5"
              >
                <Settings className="w-3.5 h-3.5" />
                Edit Settings
              </Link>

              <Link
                href={`/admin/tournaments/${slug}/players`}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition inline-flex items-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5" />
                Players &amp; Fees
              </Link>

              <Link
                href={`/tournaments/${slug}/draws`}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white border border-slate-700 transition inline-flex items-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                Draws
              </Link>

              <Link
                href={`/t/${slug}`}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition inline-flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                Storefront
              </Link>

              <button
                type="button"
                onClick={() => loadDashboard(true)}
                disabled={refreshing}
                aria-label="Refresh dashboard"
                className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white transition inline-flex items-center justify-center"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-400' : ''}`} />
              </button>
            </div>
          </div>

          {/* CSV Exports */}
          <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-400 font-semibold">CSV Reports:</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleExportReport('meals_and_refreshments')}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-medium inline-flex items-center gap-1.5 transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-amber-400" />
                Meals
              </button>
              <button
                type="button"
                onClick={() => handleExportReport('player_audit')}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-medium inline-flex items-center gap-1.5 transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                DOB Audit
              </button>
              <button
                type="button"
                onClick={() => handleExportReport('financial')}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-medium inline-flex items-center gap-1.5 transition"
              >
                <DollarSign className="w-3.5 h-3.5 text-cyan-400" />
                Financial UTRs
              </button>
            </div>
          </div>
        </div>

        {toast && (
          <InlineAlert
            variant={toast.type === 'success' ? 'success' : 'error'}
            onDismiss={() => setToast(null)}
          >
            {toast.text}
          </InlineAlert>
        )}

        {errorMessage && (
          <InlineAlert variant="error" onDismiss={() => setErrorMessage(null)}>
            {errorMessage}
          </InlineAlert>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Collected Fees</span>
              <DollarSign className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-white">
              {formatCurrency(analytics.total_approved_fees)}
            </div>
            <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden">
              <div className="bg-emerald-500 h-full" style={{ width: `${approvedPct}%` }} />
            </div>
            <div className="text-[11px] text-amber-300">
              {formatCurrency(analytics.total_pending_fees)} pending
              {(analytics.total_unpaid_dues || 0) > 0 && (
                <span className="text-slate-400">
                  {' '}
                  • {formatCurrency(analytics.total_unpaid_dues || 0)} Pay Later
                </span>
              )}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Confirmed Players</span>
              <Users className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-white">
              {analytics.total_confirmed_players}
            </div>
            <div className="text-[11px] text-slate-400">
              {analytics.total_confirmed_entries} confirmed entries
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Total Entries</span>
              <Award className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-white">
              {analytics.total_confirmed_entries + analytics.total_pending_entries}
            </div>
            <div className="text-[11px] text-slate-400">
              {analytics.total_pending_entries} pending review
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Category Health</span>
              <AlertCircle className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-xs space-y-1">
              <div className="flex justify-between text-rose-300">
                <span>&lt;4 Risk</span>
                <strong>{analytics.category_alerts.cancellation_risk_count}</strong>
              </div>
              <div className="flex justify-between text-cyan-300">
                <span>8–15 Tier 1</span>
                <strong>{analytics.category_alerts.tier_1_unlocked_count}</strong>
              </div>
              <div className="flex justify-between text-emerald-300">
                <span>16+ Tier 2</span>
                <strong>{analytics.category_alerts.tier_2_unlocked_count}</strong>
              </div>
            </div>
          </div>
        </section>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-800">
          {([
            { id: 'OVERVIEW', label: 'Overview' },
            { id: 'CATEGORIES', label: `Categories (${category_breakdown.length})` },
            { id: 'ENTRIES', label: `Entries (${dashboardData?.entries.length || 0})` },
            {
              id: 'PAYMENTS',
              label: 'Payments',
              badge:
                dashboardData?.payments_queue.filter((p) => p.verification_status === 'PENDING').length ||
                0,
            },
            {
              id: 'COURTS',
              label: 'Courts & Scoring',
              badge: courtMatches.filter((m) => m.status === 'ON_COURT').length,
            },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === 'COURTS') loadCourtMatches();
              }}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition inline-flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              {'badge' in tab && tab.badge > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* CATEGORIES */}
        {(activeTab === 'OVERVIEW' || activeTab === 'CATEGORIES') && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white">Category Breakdown &amp; Draws</h2>
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30">
                  Risk &lt;4
                </span>
                <span className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                  Tier 1 (8–15)
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                  Tier 2 (16+)
                </span>
              </div>
            </div>

            {/* Mobile Category Cards */}
            <div className="md:hidden space-y-2.5">
              {category_breakdown.map((cat) => (
                <div
                  key={cat.code}
                  className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        {cat.code} — {cat.name}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {cat.confirmed_count} confirmed • {cat.pending_count} pending • Draw {cat.draw_size}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-emerald-300 shrink-0">
                      {formatCurrency(cat.entry_fee)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                        cat.alert_badge === 'RISK'
                          ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                          : cat.alert_badge === 'TIER_2'
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : cat.alert_badge === 'TIER_1'
                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {cat.alert_label}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleGenerateDraw(cat)}
                        disabled={generatingDrawCatCode === cat.code}
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
                      >
                        {generatingDrawCatCode === cat.code ? 'Generating...' : 'Generate Draw'}
                      </button>
                      <Link
                        href={`/admin/tournaments/${slug}/draws/${cat.id || cat.code}`}
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs inline-flex items-center gap-1"
                      >
                        Editor
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-bold uppercase border-b border-slate-800 text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4 text-center">Entries</th>
                      <th className="py-3 px-4">Health</th>
                      <th className="py-3 px-4 text-right">Fee</th>
                      <th className="py-3 px-4 text-right">Draw</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {category_breakdown.map((cat) => {
                      const badgeTone =
                        cat.alert_badge === 'RISK'
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          : cat.alert_badge === 'TIER_2'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : cat.alert_badge === 'TIER_1'
                          ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                          : 'bg-slate-800 text-slate-300 border-slate-700';

                      return (
                        <tr key={cat.code} className="hover:bg-slate-800/30 transition">
                          <td className="py-3 px-4">
                            <div className="font-bold text-white">
                              <span className="text-emerald-400 font-mono mr-1.5">{cat.code}</span>
                              {cat.name}
                            </div>
                            {cat.min_combined_age && (
                              <span className="text-[11px] text-amber-300">
                                Combined {cat.min_combined_age}+
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span className="font-bold text-white">{cat.total_count}</span>
                            <span className="text-slate-400">/{cat.draw_size}</span>
                            <div className="text-[10px] text-slate-400">
                              {cat.confirmed_count} ok • {cat.pending_count} pending
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${badgeTone}`}
                            >
                              {cat.alert_label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-slate-200 whitespace-nowrap">
                            {formatCurrency(cat.entry_fee)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleGenerateDraw(cat)}
                                disabled={generatingDrawCatCode === cat.code}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-emerald-500/40 hover:bg-emerald-500/10 text-emerald-300 font-semibold transition disabled:opacity-50"
                              >
                                {generatingDrawCatCode === cat.code ? 'Generating...' : 'Generate'}
                              </button>
                              <Link
                                href={`/admin/tournaments/${slug}/draws/${cat.id || cat.code}`}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold transition inline-flex items-center gap-1"
                              >
                                <GripVertical className="w-3 h-3 text-emerald-400" />
                                Editor
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ENTRIES */}
        {(activeTab === 'OVERVIEW' || activeTab === 'ENTRIES') && (
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">Entries &amp; Seeding</h2>
                <p className="text-xs text-slate-400">
                  Assign Seeds 1–4 and edit club/pool tags for draw separation.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search player, club..."
                    value={entrySearchQuery}
                    onChange={(e) => setEntrySearchQuery(e.target.value)}
                    className="min-h-[44px] w-full pl-8 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <select
                  value={entryCategoryFilter}
                  onChange={(e) => setEntryCategoryFilter(e.target.value)}
                  aria-label="Filter entries by category"
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="ALL">All Categories</option>
                  {category_breakdown.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
                <select
                  value={entryStatusFilter}
                  onChange={(e) => setEntryStatusFilter(e.target.value as any)}
                  aria-label="Filter entries by status"
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="ALL">All Status</option>
                  <option value="CONFIRMED">Confirmed</option>
                  <option value="PENDING">Pending</option>
                </select>
              </div>
            </div>

            {entryCategoryFilter !== 'ALL' && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900 border border-emerald-500/30">
                <div className="text-xs">
                  <strong className="text-emerald-400">{entryCategoryFilter}</strong>:{' '}
                  <span className="text-slate-300">
                    {filteredEntries.filter((e) => e.status === 'CONFIRMED').length} confirmed •{' '}
                    {filteredEntries.filter((e) => e.status === 'PENDING').length} pending
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const cat = category_breakdown.find((c) => c.code === entryCategoryFilter);
                    if (cat) handleGenerateDraw(cat);
                  }}
                  disabled={generatingDrawCatCode === entryCategoryFilter}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
                >
                  Generate Draw
                </button>
              </div>
            )}

            {/* Mobile Entry Cards */}
            <div className="md:hidden space-y-2.5">
              {filteredEntries.length === 0 ? (
                <div className="p-6 text-center rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-slate-400">
                  No entries match the current filters.
                </div>
              ) : (
                filteredEntries.map((e) => (
                  <div
                    key={e.id}
                    className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-[11px] font-bold text-emerald-300">
                          {e.category_code}
                        </span>
                        <EntryStatusBadge status={e.status} />
                        <EntryPaymentStatusBadge
                          status={e.payment_status}
                          rejectionComment={e.rejection_comment}
                          reviewLabel="Paid — Verify UTR"
                        />
                        {e.event_type === 'DOUBLES' && (
                          <PartnerStatusBadge confirmed={e.partner_confirmed !== false} />
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {e.club_or_pool_group || e.player1_city || 'General'}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="text-sm font-bold text-white">
                        {e.player1_name}{' '}
                        <span className="text-xs font-normal text-slate-400">
                          ({e.player1_age}y • {e.player1_city})
                        </span>
                      </div>
                      {e.event_type === 'DOUBLES' && (
                        <div className="text-xs text-slate-300">
                          Partner:{' '}
                          <span className="font-semibold">
                            {e.player2_name || `Partner of ${e.player1_name}`}
                          </span>
                          {e.combined_age ? (
                            <span className="text-slate-400"> • Combined {e.combined_age}y</span>
                          ) : null}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                      <select
                        aria-label={`Seed for ${e.player1_name}`}
                        value={e.seed_rank ?? ''}
                        onChange={(ev) =>
                          handleSeedChange(
                            e.id,
                            e.category_code,
                            ev.target.value ? Number(ev.target.value) : null
                          )
                        }
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-white"
                      >
                        <option value="">No Seed</option>
                        <option value="1">Seed 1</option>
                        <option value="2">Seed 2</option>
                        <option value="3">Seed 3</option>
                        <option value="4">Seed 4</option>
                      </select>

                      {e.event_type === 'DOUBLES' && e.partner_confirmed === false && (
                        <button
                          type="button"
                          onClick={() =>
                            setAdminPartnerTarget({
                              entryId: e.id,
                              categoryCode: e.category_code,
                              categoryName: e.category_name,
                              player1Name: e.player1_name,
                              player1Age: e.player1_age,
                              player1Dob: e.player1_dob,
                              ageCutoffDate: dashboardData?.tournament.age_cutoff_date,
                            })
                          }
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-semibold"
                        >
                          Add Partner
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-bold uppercase border-b border-slate-800 text-[11px]">
                    <tr>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3">Player</th>
                      <th className="py-3 px-3">Partner</th>
                      <th className="py-3 px-3">Seed</th>
                      <th className="py-3 px-3">Club / Pool</th>
                      <th className="py-3 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredEntries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          {(dashboardData?.entries.length || 0) === 0
                            ? 'No entries yet.'
                            : 'No entries match your filters.'}
                        </td>
                      </tr>
                    ) : (
                      filteredEntries.map((e) => (
                        <tr key={e.id} className="hover:bg-slate-800/30 transition">
                          <td className="py-3 px-3 font-bold text-emerald-400 font-mono">
                            {e.category_code}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-white">{e.player1_name}</div>
                            <div className="text-[11px] text-slate-400">
                              {e.player1_age}y • {e.player1_city || '—'}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {e.event_type !== 'SINGLES' && e.partner_confirmed === false ? (
                              <div className="space-y-1">
                                <PartnerStatusBadge confirmed={false} />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const catMeta = category_breakdown.find(
                                      (c) => c.code === e.category_code
                                    );
                                    setAdminPartnerTarget({
                                      entryId: e.id,
                                      categoryCode: e.category_code,
                                      categoryName: e.category_name,
                                      player1Name: e.player1_name,
                                      player1Age: e.player1_age,
                                      player1Dob: e.player1_dob,
                                      ageCutoffDate: tournament.age_cutoff_date,
                                      minIndividualAge: catMeta?.min_individual_age || 0,
                                      minCombinedAge: catMeta?.min_combined_age ?? null,
                                      defaultGender: e.category_code.startsWith('WD')
                                        ? 'FEMALE'
                                        : 'MALE',
                                    });
                                  }}
                                  className="block text-[11px] text-emerald-400 hover:underline font-semibold"
                                >
                                  + Add Partner
                                </button>
                              </div>
                            ) : e.player2_name ? (
                              <div>
                                <div className="font-semibold text-slate-200">{e.player2_name}</div>
                                <div className="text-[11px] text-slate-400">
                                  {e.combined_age ? `Combined ${e.combined_age}y` : `${e.player2_age}y`}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <select
                              aria-label={`Seed for ${e.player1_name}`}
                              value={e.seed_rank ? String(e.seed_rank) : ''}
                              onChange={(evt) => {
                                const val = evt.target.value ? parseInt(evt.target.value, 10) : null;
                                handleSeedChange(e.id, e.category_code, val);
                              }}
                              className="text-xs font-semibold rounded-lg py-1 px-2 bg-slate-950 border border-slate-700 text-slate-200 focus:outline-none focus:border-emerald-500"
                            >
                              <option value="">Unseeded</option>
                              <option value="1">Seed #1</option>
                              <option value="2">Seed #2</option>
                              <option value="3">Seed #3</option>
                              <option value="4">Seed #4</option>
                            </select>
                          </td>
                          <td className="py-3 px-3">
                            {editingClubEntryId === e.id ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingClubValue}
                                  onChange={(evt) => setEditingClubValue(evt.target.value)}
                                  onKeyDown={(evt) => {
                                    if (evt.key === 'Enter') handleClubGroupSave(e.id, editingClubValue);
                                    if (evt.key === 'Escape') setEditingClubEntryId(null);
                                  }}
                                  className="w-28 px-2 py-1 text-xs rounded bg-slate-950 border border-emerald-500 text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleClubGroupSave(e.id, editingClubValue)}
                                  className="p-1 rounded bg-emerald-500 text-slate-950"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingClubEntryId(null)}
                                  className="p-1 rounded bg-slate-800 text-slate-300"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingClubEntryId(e.id);
                                  setEditingClubValue(e.club_or_pool_group || e.player1_city || '');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-[11px] text-slate-300 transition"
                              >
                                <Tag className="w-3 h-3 text-emerald-400" />
                                {e.club_or_pool_group || e.player1_city || 'General'}
                                <Edit3 className="w-3 h-3 text-slate-500" />
                              </button>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex flex-col items-end gap-1">
                              <EntryStatusBadge status={e.status} />
                              <EntryPaymentStatusBadge
                                status={e.payment_status}
                                rejectionComment={e.rejection_comment}
                                reviewLabel="Paid — Verify UTR"
                              />
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* PAYMENTS */}
        {(activeTab === 'OVERVIEW' || activeTab === 'PAYMENTS') && (
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-400" />
                  Payment Verification
                </h2>
                <p className="text-xs text-slate-400">
                  Verify UTRs and approve or partially review bundled categories.
                </p>
              </div>

              <div className="flex gap-1 overflow-x-auto p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs">
                {([
                  { id: 'PENDING', label: 'Pending' },
                  { id: 'PARTIALLY_APPROVED', label: 'Partial' },
                  { id: 'APPROVED', label: 'Approved' },
                  { id: 'REJECTED', label: 'Rejected' },
                  { id: 'ALL', label: 'All' },
                ] as const).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setPaymentStatusFilter(st.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-lg font-semibold whitespace-nowrap transition ${
                      paymentStatusFilter === st.id
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile Payment Verification Cards */}
            <div className="md:hidden space-y-2.5">
              {filteredPayments.length === 0 ? (
                <div className="p-6 text-center rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-slate-400">
                  No payment submissions match this filter.
                </div>
              ) : (
                filteredPayments.map((p) => {
                  const hasUnapproved =
                    p.verification_status !== 'APPROVED' ||
                    (p.entries || []).some((entry) => entry.payment_status !== 'APPROVED');
                  const catLabels =
                    p.categories && p.categories.length > 0
                      ? p.categories.map((c) => c.code)
                      : (p.entries || []).map((entry) => entry.category_code);

                  return (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">
                            {p.primary_player_name}
                          </div>
                          <div className="text-[11px] text-slate-400">{p.primary_phone}</div>
                        </div>
                        <PaymentVerificationBadge status={p.verification_status} />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap gap-1">
                          {catLabels.map((code, idx) => (
                            <span
                              key={`${p.id}-${code}-${idx}`}
                              className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-[11px] font-semibold text-slate-200"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                        <span className="font-bold text-emerald-300 text-sm">
                          {formatCurrency(p.expected_amount)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                        <span className="font-mono text-emerald-300 truncate">UTR: {p.utr_number}</span>
                        {p.screenshot_url && (
                          <button
                            type="button"
                            onClick={() => {
                              setScreenshotZoomed(false);
                              setScreenshotLoadError(false);
                              setPreviewScreenshot({
                                url: p.screenshot_url || '',
                                utr: p.utr_number,
                                playerName: p.primary_player_name,
                                amount: p.expected_amount,
                                paymentId: p.id,
                                status: p.verification_status,
                              });
                            }}
                            className="min-h-[44px] px-2.5 text-cyan-300 font-semibold shrink-0"
                          >
                            Receipt
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewModalPayment(p)}
                          className="min-h-[44px] flex-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 font-semibold text-xs"
                        >
                          Review
                        </button>
                        {hasUnapproved && (
                          <button
                            type="button"
                            disabled={processingPaymentId === p.id}
                            onClick={() => handleApprovePayment(p.id)}
                            className="min-h-[44px] flex-1 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-50"
                          >
                            Approve All
                          </button>
                        )}
                        {p.verification_status === 'PENDING' && (
                          <button
                            type="button"
                            disabled={processingPaymentId === p.id}
                            onClick={() => handleRejectPayment(p.id)}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold text-xs disabled:opacity-50"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden md:block rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-bold uppercase border-b border-slate-800 text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Player</th>
                      <th className="py-3 px-4">Categories</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">UTR &amp; Receipt</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredPayments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          No payment submissions match this filter.
                        </td>
                      </tr>
                    ) : (
                      filteredPayments.map((p) => {
                        const isProcessing = processingPaymentId === p.id;
                        const needsReview =
                          p.verification_status !== 'APPROVED' ||
                          (p.entries || []).some((e) => e.payment_status !== 'APPROVED');

                        return (
                          <tr key={p.id} className="hover:bg-slate-800/30 transition">
                            <td className="py-3 px-4">
                              <div className="font-bold text-white">{p.primary_player_name}</div>
                              <div className="text-[11px] text-slate-400">{p.primary_phone}</div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex flex-wrap gap-1 max-w-[180px]">
                                {p.categories && p.categories.length > 0 ? (
                                  p.categories.map((c) => (
                                    <span
                                      key={c.code}
                                      className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 text-[11px] font-bold"
                                    >
                                      {c.code}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-slate-400">Bundled</span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-bold text-white whitespace-nowrap">
                              {formatCurrency(p.expected_amount)}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5 font-mono text-slate-200">
                                <span>{p.utr_number}</span>
                                <button
                                  type="button"
                                  aria-label="Copy UTR"
                                  onClick={() => {
                                    navigator.clipboard.writeText(p.utr_number);
                                    showToast('success', `Copied UTR: ${p.utr_number}`);
                                  }}
                                  className="text-slate-400 hover:text-emerald-400"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setScreenshotZoomed(false);
                                  setScreenshotLoadError(false);
                                  setPreviewScreenshot({
                                    url: p.screenshot_url || '',
                                    utr: p.utr_number,
                                    playerName: p.primary_player_name,
                                    amount: p.expected_amount,
                                    paymentId: p.id,
                                    status: p.verification_status,
                                  });
                                }}
                                className="mt-1 inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:underline font-semibold"
                              >
                                <Eye className="w-3 h-3" />
                                View Receipt
                              </button>
                            </td>
                            <td className="py-3 px-4">
                              <PaymentVerificationBadge status={p.verification_status} />
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {needsReview ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() => setReviewModalPayment(p)}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 font-semibold transition disabled:opacity-50"
                                  >
                                    Review
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() => handleApprovePayment(p.id)}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition inline-flex items-center gap-1 disabled:opacity-50"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Approve All
                                  </button>
                                </div>
                              ) : (
                                <span className="text-emerald-400 font-semibold">Verified</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* COURTS */}
        {activeTab === 'COURTS' && (
          <section className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
              <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
                {['ALL', 'Court 1', 'Court 2', 'Court 3', 'Court 4', 'Court 5', 'Court 6'].map(
                  (court) => (
                    <button
                      key={court}
                      type="button"
                      onClick={() => setCourtFilter(court)}
                      className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 transition ${
                        courtFilter === court
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                      }`}
                    >
                      {court}
                    </button>
                  )
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  {[
                    { label: 'All', val: 'ALL' },
                    { label: 'On Court', val: 'ON_COURT' },
                    { label: 'Scheduled', val: 'SCHEDULED' },
                    { label: 'Completed', val: 'COMPLETED' },
                  ].map((s) => (
                    <button
                      key={s.val}
                      type="button"
                      onClick={() => setCourtStatusFilter(s.val)}
                      className={`min-h-[44px] px-3 py-2 rounded-lg font-semibold transition ${
                        courtStatusFilter === s.val
                          ? 'bg-slate-800 text-emerald-400'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => loadCourtMatches()}
                  disabled={courtMatchesLoading}
                  aria-label="Refresh court matches"
                  className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white transition inline-flex items-center justify-center"
                >
                  <RefreshCw className={`w-4 h-4 ${courtMatchesLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {courtMatchesLoading ? (
              <LoadingState label="Loading court matches..." />
            ) : courtMatches.length === 0 ? (
              <div className="p-10 text-center rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
                <Flame className="w-8 h-8 text-slate-600 mx-auto" />
                <h3 className="text-sm font-bold text-white">No matches found</h3>
                <p className="text-xs text-slate-400">
                  Generate category draws first or clear your court filters.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {courtMatches.map((m) => {
                  const winnerId = m.winner_entry_id || m.winner_entry?.id;
                  const isWinnerA = !!winnerId && winnerId === m.slot_a_entry?.id;
                  const isWinnerB = !!winnerId && winnerId === m.slot_b_entry?.id;

                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-slate-800 p-4 bg-slate-900/90 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-xs font-bold text-amber-300">
                            M{m.match_number}
                          </span>
                          <span className="text-xs font-semibold text-white truncate">
                            {m.category_code || m.category_name}
                          </span>
                        </div>
                        <MatchStatusBadge
                          status={m.status}
                          courtNumber={m.court_number}
                          isBye={m.is_bye}
                        />
                      </div>

                      <div className="space-y-2 text-xs">
                        <div
                          className={`p-2.5 rounded-xl border flex items-center justify-between ${
                            isWinnerA
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                              : 'bg-slate-950 border-slate-800 text-slate-200'
                          }`}
                        >
                          <span className="truncate">
                            {m.slot_a_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                            {m.slot_a_entry?.player2_name ? ` + ${m.slot_a_entry.player2_name}` : ''}
                          </span>
                          {isWinnerA && <Trophy className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        </div>

                        <div
                          className={`p-2.5 rounded-xl border flex items-center justify-between ${
                            isWinnerB
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                              : 'bg-slate-950 border-slate-800 text-slate-200'
                          }`}
                        >
                          <span className="truncate">
                            {m.slot_b_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                            {m.slot_b_entry?.player2_name ? ` + ${m.slot_b_entry.player2_name}` : ''}
                          </span>
                          {isWinnerB && <Trophy className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        </div>

                        {m.score_text && (
                          <div className="text-center font-mono font-bold text-amber-300">
                            {m.score_text}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 pt-2 border-t border-slate-800">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-400">Court</span>
                          <select
                            aria-label={`Assign court for match ${m.match_number}`}
                            value={m.court_number || ''}
                            onChange={(e) => handleInlineCourtAssign(m.id, e.target.value)}
                            className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white font-semibold"
                          >
                            <option value="">Unassigned</option>
                            {['Court 1', 'Court 2', 'Court 3', 'Court 4', 'Court 5', 'Court 6'].map(
                              (c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              )
                            )}
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenScoring(m)}
                          className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition inline-flex items-center justify-center gap-1.5"
                        >
                          <PlayCircle className="w-4 h-4" />
                          Score Match
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Receipt Preview Modal */}
      {previewScreenshot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div
            className={`relative w-full ${
              screenshotZoomed ? 'max-w-3xl' : 'max-w-lg'
            } p-5 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl space-y-4`}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Payment Receipt</h3>
                <p className="text-xs text-slate-400">
                  {previewScreenshot.playerName} • UTR:{' '}
                  <span className="font-mono text-emerald-300">{previewScreenshot.utr}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {previewScreenshot.url && (
                  <>
                    <button
                      type="button"
                      onClick={() => setScreenshotZoomed((prev) => !prev)}
                      className="min-h-[44px] inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                    >
                      {screenshotZoomed ? (
                        <ZoomOut className="w-3.5 h-3.5" />
                      ) : (
                        <ZoomIn className="w-3.5 h-3.5" />
                      )}
                      {screenshotZoomed ? 'Fit' : 'Zoom'}
                    </button>
                    <a
                      href={previewScreenshot.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 inline-flex items-center justify-center"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setScreenshotZoomed(false);
                    setPreviewScreenshot(null);
                  }}
                  aria-label="Close modal"
                  className="min-h-[44px] min-w-[44px] text-slate-400 hover:text-white p-2 inline-flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center max-h-[65vh] overflow-auto p-2">
              {previewScreenshot.url && !screenshotLoadError ? (
                <img
                  src={previewScreenshot.url}
                  alt="Payment Screenshot"
                  onClick={() => setScreenshotZoomed((prev) => !prev)}
                  onError={() => setScreenshotLoadError(true)}
                  className={
                    screenshotZoomed
                      ? 'w-auto max-w-none min-w-full h-auto object-contain rounded cursor-zoom-out'
                      : 'w-full h-auto max-h-[360px] object-contain cursor-zoom-in'
                  }
                />
              ) : previewScreenshot.url && screenshotLoadError ? (
                <div className="py-10 px-4 text-center space-y-1 text-xs text-slate-400">
                  <div className="font-bold text-amber-300">Receipt image unavailable</div>
                  <p className="text-slate-500">Verify using the UTR reference above.</p>
                </div>
              ) : (
                <div className="py-10 px-4 text-center text-xs text-slate-500">
                  No receipt uploaded with this submission.
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Expected Total</span>
              <span className="font-bold text-emerald-400 text-sm">
                {formatCurrency(previewScreenshot.amount)}
              </span>
            </div>

            {previewScreenshot.status !== 'APPROVED' && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    const found = dashboardData?.payments_queue.find(
                      (q) => q.id === previewScreenshot.paymentId
                    );
                    setPreviewScreenshot(null);
                    if (found) setReviewModalPayment(found);
                  }}
                  className="min-h-[44px] py-2 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 font-semibold text-xs"
                >
                  Review Categories
                </button>
                <button
                  type="button"
                  onClick={() => handleApprovePayment(previewScreenshot.paymentId)}
                  className="min-h-[44px] flex-1 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
                >
                  Approve All
                </button>
                <button
                  type="button"
                  onClick={() => handleRejectPayment(previewScreenshot.paymentId)}
                  className="min-h-[44px] py-2 px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold text-xs"
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Draw Generated Summary Modal */}
      {drawModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md p-6 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">Knockout Draw Ready</h3>
                <p className="text-xs text-slate-400">
                  {drawModalData.categoryName} ({drawModalData.categoryCode})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawModalData(null)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Slots', val: drawModalData.bracketSize },
                { label: 'Teams', val: drawModalData.totalEntries },
                { label: 'BYEs', val: drawModalData.byesCount },
                { label: 'Rounds', val: drawModalData.roundsCount },
              ].map((stat) => (
                <div key={stat.label} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] text-slate-400">{stat.label}</div>
                  <div className="text-lg font-extrabold text-white">{stat.val}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-800">
              <Link
                href={`/admin/tournaments/${slug}/draws/${
                  drawModalData.categoryId || drawModalData.categoryCode
                }`}
                className="min-h-[44px] flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs text-center inline-flex items-center justify-center gap-1.5"
              >
                Open Draw Editor
                <ArrowUpRight className="w-4 h-4" />
              </Link>
              <Link
                href={`/t/${slug}/draws?category=${drawModalData.categoryCode}`}
                target="_blank"
                className="min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs text-center inline-flex items-center justify-center"
              >
                Public View
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Courtside Scoring Modal */}
      {activeScoringMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg my-6 p-5 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  Match M{activeScoringMatch.match_number} Scoring
                </h3>
                <p className="text-xs text-slate-400">
                  {activeScoringMatch.category_name || activeScoringMatch.category_code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveScoringMatch(null)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                aria-label="Select court"
                value={scoringCourtNumber}
                onChange={(e) => setScoringCourtNumber(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-white"
              >
                {['Court 1', 'Court 2', 'Court 3', 'Court 4', 'Court 5', 'Court 6'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1">
                {[
                  { num: 1 as const, label: `S1 (${set1A}-${set1B})` },
                  { num: 2 as const, label: `S2 (${set2A}-${set2B})` },
                  { num: 3 as const, label: `S3 (${set3A}-${set3B})` },
                ].map((s) => (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => setActiveSetNum(s.num)}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-semibold transition ${
                      activeSetNum === s.num
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-slate-800'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Team A */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-center space-y-2.5">
                <div className="text-xs font-bold text-white truncate">
                  {activeScoringMatch.slot_a_entry?.player1_name || 'Team A'}
                </div>
                <div className="text-5xl font-black text-white font-mono">
                  {activeSetNum === 1 ? set1A : activeSetNum === 2 ? set2A : set3A}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (activeSetNum === 1) setSet1A((v) => v + 1);
                    else if (activeSetNum === 2) setSet2A((v) => v + 1);
                    else setSet3A((v) => v + 1);
                  }}
                  className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-lg inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-5 h-5" />1
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeSetNum === 1) setSet1A((v) => Math.max(0, v - 1));
                      else if (activeSetNum === 2) setSet2A((v) => Math.max(0, v - 1));
                      else setSet3A((v) => Math.max(0, v - 1));
                    }}
                    className="h-9 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold inline-flex items-center justify-center"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeSetNum === 1) setSet1A(15);
                      else if (activeSetNum === 2) setSet2A(15);
                      else setSet3A(15);
                    }}
                    className="h-9 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-bold"
                  >
                    15
                  </button>
                </div>
              </div>

              {/* Team B */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-center space-y-2.5">
                <div className="text-xs font-bold text-white truncate">
                  {activeScoringMatch.slot_b_entry?.player1_name || 'Team B'}
                </div>
                <div className="text-5xl font-black text-white font-mono">
                  {activeSetNum === 1 ? set1B : activeSetNum === 2 ? set2B : set3B}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (activeSetNum === 1) setSet1B((v) => v + 1);
                    else if (activeSetNum === 2) setSet2B((v) => v + 1);
                    else setSet3B((v) => v + 1);
                  }}
                  className="w-full h-12 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-lg inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-5 h-5" />1
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeSetNum === 1) setSet1B((v) => Math.max(0, v - 1));
                      else if (activeSetNum === 2) setSet2B((v) => Math.max(0, v - 1));
                      else setSet3B((v) => Math.max(0, v - 1));
                    }}
                    className="h-9 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold inline-flex items-center justify-center"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeSetNum === 1) setSet1B(15);
                      else if (activeSetNum === 2) setSet2B(15);
                      else setSet3B(15);
                    }}
                    className="h-9 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-bold"
                  >
                    15
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSelectedWinnerId(activeScoringMatch.slot_a_entry?.id || null)}
                className={`min-h-[44px] p-2.5 rounded-xl border text-xs font-semibold truncate ${
                  selectedWinnerId === activeScoringMatch.slot_a_entry?.id
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                Win: {activeScoringMatch.slot_a_entry?.player1_name || 'Team A'}
              </button>
              <button
                type="button"
                onClick={() => setSelectedWinnerId(activeScoringMatch.slot_b_entry?.id || null)}
                className={`min-h-[44px] p-2.5 rounded-xl border text-xs font-semibold truncate ${
                  selectedWinnerId === activeScoringMatch.slot_b_entry?.id
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                Win: {activeScoringMatch.slot_b_entry?.player1_name || 'Team B'}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                disabled={savingScore}
                onClick={() => handleSaveMatchScore('ON_COURT')}
                className="min-h-[44px] flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Radio className="w-3.5 h-3.5" />
                Save On Court
              </button>
              <button
                type="button"
                disabled={savingScore}
                onClick={() => handleSaveMatchScore('COMPLETED')}
                className="min-h-[44px] flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
              >
                {savingScore ? 'Saving...' : 'Complete & Advance'}
              </button>
            </div>
          </div>
        </div>
      )}

      {adminPartnerTarget && (
        <ConfirmPartnerModal
          target={adminPartnerTarget}
          token={authToken || undefined}
          onClose={() => setAdminPartnerTarget(null)}
          onConfirmed={() => {
            setAdminPartnerTarget(null);
            showToast('success', 'Partner details confirmed.');
            loadDashboard(true);
          }}
        />
      )}

      {reviewModalPayment && (
        <ReviewPaymentModal
          payment={reviewModalPayment}
          onClose={() => setReviewModalPayment(null)}
          onReviewed={async (message) => {
            showToast('success', message);
            await loadDashboard(true);
          }}
        />
      )}
    </div>
  );
}
