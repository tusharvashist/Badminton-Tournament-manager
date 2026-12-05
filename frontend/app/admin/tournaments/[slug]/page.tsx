'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Trophy,
  Users,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Shield,
  Layers,
  Search,
  Filter,
  Check,
  X,
  ExternalLink,
  ChevronDown,
  RefreshCw,
  Eye,
  Copy,
  Lock,
  LogOut,
  FileSpreadsheet,
  DollarSign,
  Calendar,
  MapPin,
  Building,
  UserCheck,
  UserX,
  Sparkles,
  ArrowRight,
  TrendingUp,
  AlertCircle,
  Tag,
  Edit3,
  Award,
  Medal,
  ArrowUpRight,
  GripVertical,
  PlayCircle,
  Plus,
  Minus,
  Radio,
  Flame,
  Download,
  ZoomIn,
  ZoomOut,
  UserPlus
} from 'lucide-react';
import ConfirmPartnerModal, { ConfirmPartnerTarget } from '@/components/ConfirmPartnerModal';
import ReviewPaymentModal from '@/components/ReviewPaymentModal';
import {
  fetchAdminDashboard,
  fetchAdminTournaments,
  approvePayment,
  rejectPayment,
  organizerLogin,
  updateEntrySeeding,
  generateCategoryDraw,
  fetchTournamentMatches,
  updateMatchScoreAndCourt,
  downloadTournamentExport,
  TournamentMatchListItem,
  AdminDashboardData,
  AdminCategoryBreakdown,
  AdminEntryItem,
  AdminPaymentQueueItem
} from '@/lib/api';
import { formatDate, formatCurrency } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';

export default function OrganizerAdminDashboard() {
  const params = useParams();
  const router = useRouter();
  const slug = (params?.slug as string) || '';

  // Auth State
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authLoaded, setAuthLoaded] = useState<boolean>(false);
  const [organizerEmail, setOrganizerEmail] = useState<string>('');
  const [showLoginModal, setShowLoginModal] = useState<boolean>(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Dashboard Data State
  const [dashboardData, setDashboardData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [switcherTournaments, setSwitcherTournaments] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Active View Tabs
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'CATEGORIES' | 'ENTRIES' | 'PAYMENTS' | 'COURTS'>('OVERVIEW');

  // Court Control & Live Scoring State
  const [courtMatches, setCourtMatches] = useState<TournamentMatchListItem[]>([]);
  const [courtMatchesLoading, setCourtMatchesLoading] = useState(false);
  const [courtFilter, setCourtFilter] = useState<string>('ALL');
  const [courtStatusFilter, setCourtStatusFilter] = useState<string>('ALL');
  const [activeScoringMatch, setActiveScoringMatch] = useState<TournamentMatchListItem | null>(null);

  // Set-by-Set Scores for Umpire mobile scoring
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

  // Entries View Filters
  const [entryCategoryFilter, setEntryCategoryFilter] = useState<string>('ALL');
  const [entryStatusFilter, setEntryStatusFilter] = useState<'ALL' | 'CONFIRMED' | 'PENDING'>('ALL');
  const [entrySearchQuery, setEntrySearchQuery] = useState<string>('');

  // Payment Queue Filters
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'ALL' | 'PENDING' | 'PARTIALLY_APPROVED' | 'APPROVED' | 'REJECTED'>('PENDING');

  // Verification Modal State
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

  // Action Loading states
  const [processingPaymentId, setProcessingPaymentId] = useState<string | null>(null);
  const [actionSuccessToast, setActionSuccessToast] = useState<string | null>(null);

  // Seeding & Club Group State
  const [editingClubEntryId, setEditingClubEntryId] = useState<string | null>(null);
  const [editingClubValue, setEditingClubValue] = useState<string>('');
  const [adminPartnerTarget, setAdminPartnerTarget] = useState<ConfirmPartnerTarget | null>(null);

  // Draw Generation State & Modal Data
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

  // Auth Context Sync
  const { token: authCtxToken, user: authCtxUser, logout } = useAuth();

  // 1. Initial Auth Check from LocalStorage & Context
  useEffect(() => {
    let resolvedToken = authCtxToken;
    let resolvedEmail = authCtxUser?.email;

    if (!resolvedToken && typeof window !== 'undefined') {
      resolvedToken = localStorage.getItem('shuttlepro_token');
      resolvedEmail = localStorage.getItem('shuttlepro_email') || undefined;
    }

    if (resolvedToken) {
      setAuthToken(resolvedToken);
      if (resolvedEmail) setOrganizerEmail(resolvedEmail);
    } else {
      setAuthToken(null);
    }
    setAuthLoaded(true);
  }, [authCtxToken, authCtxUser]);

  // 2. Fetch Dashboard Data
  async function loadDashboard(showRefreshIndicator = false, tokenOverride?: string) {
    const tokenToUse =
      tokenOverride ||
      authToken ||
      (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);

    if (!tokenToUse) {
      router.replace(`/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}`)}`);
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
        // ignore switcher background fetch error
      }
    } catch (err: any) {
      console.error('Failed to load admin dashboard:', err);
      if (
        err.status === 401 ||
        err.message?.includes('401') ||
        err.message?.toLowerCase().includes('credentials') ||
        err.message?.toLowerCase().includes('not authenticated')
      ) {
        logout();
        router.replace(`/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}`)}`);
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
      setErrorMessage(err.message || 'Could not load admin dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (!authLoaded || !slug) return;

    if (!authToken) {
      router.replace(`/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}`)}`);
      return;
    }

    loadDashboard(false, authToken);
  }, [authLoaded, slug, authToken]);

  // Handle Login Submission
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await organizerLogin(loginEmail, loginPassword);
      if (res.access_token) {
        setAuthToken(res.access_token);
        setOrganizerEmail(res.organizer?.email || loginEmail);
        localStorage.setItem('shuttlepro_token', res.access_token);
        localStorage.setItem('shuttlepro_email', res.organizer?.email || loginEmail);
        setShowLoginModal(false);
        setActionSuccessToast(`Logged in as ${res.organizer?.full_name || 'Organizer'}`);
        setTimeout(() => setActionSuccessToast(null), 3500);
      }
    } catch (err: any) {
      setLoginError(err.message || 'Login failed. Please check credentials.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    logout();
    router.replace('/login?role=organizer');
  };

  // 1-Click Approve Payment Handler
  const handleApprovePayment = async (paymentId: string) => {
    try {
      setProcessingPaymentId(paymentId);
      await approvePayment(paymentId, authToken || undefined);

      // Optimistically update local dashboard state
      if (dashboardData) {
        const updatedQueue = dashboardData.payments_queue.map((p) =>
          p.id === paymentId ? { ...p, verification_status: 'APPROVED' as const, verified_at: new Date().toISOString() } : p
        );
        const updatedEntries = dashboardData.entries.map((e) =>
          e.payment_id === paymentId
            ? { ...e, payment_status: 'APPROVED' as const, rejection_comment: null, status: 'REGISTERED' as const }
            : e
        );

        setDashboardData({
          ...dashboardData,
          payments_queue: updatedQueue,
          entries: updatedEntries,
        });
      }

      if (previewScreenshot && previewScreenshot.paymentId === paymentId) {
        setPreviewScreenshot(null);
      }

      setActionSuccessToast('✓ Payment APPROVED! Linked category entries marked Payment Accepted.');
      setTimeout(() => setActionSuccessToast(null), 4000);
      await loadDashboard(true);
    } catch (err: any) {
      alert(`Approval error: ${err.message}`);
    } finally {
      setProcessingPaymentId(null);
    }
  };

  // 1-Click Reject Payment Handler
  const handleRejectPayment = async (paymentId: string) => {
    if (!confirm('Mark this payment as Rejected / Payment Pending? Player registration stays active so they can retry payment.')) return;
    try {
      setProcessingPaymentId(paymentId);
      await rejectPayment(paymentId, authToken || undefined);

      // Optimistically update local dashboard state
      if (dashboardData) {
        const updatedQueue = dashboardData.payments_queue.map((p) =>
          p.id === paymentId ? { ...p, verification_status: 'REJECTED' as const, verified_at: new Date().toISOString() } : p
        );
        const updatedEntries = dashboardData.entries.map((e) =>
          e.payment_id === paymentId
            ? {
                ...e,
                payment_status: 'PAYMENT_PENDING' as const,
                rejection_comment: 'Payment incomplete / rejected by organizer',
                status: 'REGISTERED' as const,
              }
            : e
        );

        setDashboardData({
          ...dashboardData,
          payments_queue: updatedQueue,
          entries: updatedEntries,
        });
      }

      if (previewScreenshot && previewScreenshot.paymentId === paymentId) {
        setPreviewScreenshot(null);
      }

      setActionSuccessToast('Payment REJECTED. Linked entries marked as cancelled.');
      setTimeout(() => setActionSuccessToast(null), 4000);
    } catch (err: any) {
      alert(`Rejection error: ${err.message}`);
    } finally {
      setProcessingPaymentId(null);
    }
  };

  // Seeding Change Handler with immediate client-side uniqueness enforcement
  const handleSeedChange = async (entryId: string, categoryCode: string, newSeedRank: number | null) => {
    if (!dashboardData) return;

    // Unseat any other entry in this category that already holds newSeedRank
    const updatedEntries = dashboardData.entries.map((entry) => {
      if (entry.id === entryId) {
        return { ...entry, seed_rank: newSeedRank };
      }
      if (newSeedRank !== null && entry.category_code === categoryCode && entry.seed_rank === newSeedRank) {
        return { ...entry, seed_rank: null };
      }
      return entry;
    });

    setDashboardData({
      ...dashboardData,
      entries: updatedEntries
    });

    const targetEntry = dashboardData.entries.find((e) => e.id === entryId);
    const playerName = targetEntry?.player1_name || 'Player';

    try {
      await updateEntrySeeding(entryId, { seed_rank: newSeedRank }, authToken || undefined);
      setActionSuccessToast(`✓ Seed ${newSeedRank ? `#${newSeedRank}` : 'Unseeded'} assigned to ${playerName}!`);
      setTimeout(() => setActionSuccessToast(null), 3500);
    } catch (err: any) {
      console.error('Notice: Seeding update API:', err);
      setActionSuccessToast(`Seed updated locally for ${playerName}`);
      setTimeout(() => setActionSuccessToast(null), 3000);
    }
  };

  // Club / Pool Group Save Handler
  const handleClubGroupSave = async (entryId: string, newClubValue: string) => {
    if (!dashboardData) return;
    const currentEntry = dashboardData.entries.find((e) => e.id === entryId);
    const cleanClub = newClubValue.trim() || (currentEntry?.player1_city || 'General');

    const updatedEntries = dashboardData.entries.map((entry) => {
      if (entry.id === entryId) {
        return { ...entry, club_or_pool_group: cleanClub };
      }
      return entry;
    });

    setDashboardData({
      ...dashboardData,
      entries: updatedEntries
    });
    setEditingClubEntryId(null);

    try {
      await updateEntrySeeding(entryId, { club_or_pool_group: cleanClub }, authToken || undefined);
      setActionSuccessToast(`✓ Pool Group updated to "${cleanClub}"!`);
      setTimeout(() => setActionSuccessToast(null), 3500);
    } catch (err: any) {
      console.error('Notice: Pool group update API:', err);
    }
  };

  // Generate Knockout Draw Handler
  const handleGenerateDraw = async (cat: AdminCategoryBreakdown) => {
    try {
      setGeneratingDrawCatCode(cat.code);
      const catId = cat.id || (dashboardData?.entries.find(e => e.category_code === cat.code)?.category_id) || cat.code;
      const bracketRes = await generateCategoryDraw(catId, authToken || undefined);

      const catEntries = dashboardData?.entries.filter(e => e.category_code === cat.code && e.status === 'CONFIRMED') || [];
      const seed1 = catEntries.find(e => e.seed_rank === 1);
      const seed2 = catEntries.find(e => e.seed_rank === 2);
      const seed3 = catEntries.find(e => e.seed_rank === 3);
      const seed4 = catEntries.find(e => e.seed_rank === 4);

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
        seedAnchors: [
          { seed: 1, player: seed1?.player1_name || 'Seed 1 Anchor', slot: 1 },
          { seed: 2, player: seed2?.player1_name || 'Seed 2 Anchor', slot: bSize },
          { seed: 3, player: seed3?.player1_name || 'Seed 3 Anchor', slot: (bSize / 2) + 1 },
          { seed: 4, player: seed4?.player1_name || 'Seed 4 Anchor', slot: bSize / 2 },
        ]
      });
    } catch (err: any) {
      alert(`Draw generation error: ${err.message}`);
    } finally {
      setGeneratingDrawCatCode(null);
    }
  };

  // Load Tournament Court Matches
  const loadCourtMatches = async () => {
    try {
      setCourtMatchesLoading(true);
      const courtParam = courtFilter === 'ALL' ? undefined : courtFilter;
      const statusParam = courtStatusFilter === 'ALL' ? undefined : courtStatusFilter;
      const matches = await fetchTournamentMatches(slug, {
        court_number: courtParam,
        status: statusParam,
      });
      setCourtMatches(matches);
    } catch (err: any) {
      console.error('Failed to load court matches:', err);
    } finally {
      setCourtMatchesLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'COURTS') {
      loadCourtMatches();
    }
  }, [activeTab, courtFilter, courtStatusFilter, slug]);

  // Open Umpire Scoreboard
  const handleOpenScoring = (match: TournamentMatchListItem) => {
    setActiveScoringMatch(match);
    setScoringCourtNumber(match.court_number || 'Court 1');
    setSelectedWinnerId(match.winner_entry_id || match.winner_entry?.id || null);

    // Parse score if exists
    if (match.score_text) {
      const parts = match.score_text.split(',').map((s) => s.trim());
      if (parts[0]) {
        const [a, b] = parts[0].split('-').map((v) => parseInt(v.trim(), 10) || 0);
        setSet1A(a);
        setSet1B(b);
      } else {
        setSet1A(0);
        setSet1B(0);
      }
      if (parts[1]) {
        const [a, b] = parts[1].split('-').map((v) => parseInt(v.trim(), 10) || 0);
        setSet2A(a);
        setSet2B(b);
      } else {
        setSet2A(0);
        setSet2B(0);
      }
      if (parts[2]) {
        const [a, b] = parts[2].split('-').map((v) => parseInt(v.trim(), 10) || 0);
        setSet3A(a);
        setSet3B(b);
      } else {
        setSet3A(0);
        setSet3B(0);
      }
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

  // Quick Inline Court Assign
  const handleInlineCourtAssign = async (matchId: string, courtNum: string) => {
    try {
      await updateMatchScoreAndCourt(
        matchId,
        {
          court_number: courtNum,
          status: 'ON_COURT',
        },
        authToken || undefined
      );
      setCourtMatches((prev) =>
        prev.map((m) =>
          m.id === matchId ? { ...m, court_number: courtNum, status: 'ON_COURT' } : m
        )
      );
      setActionSuccessToast(`✓ Match assigned to ${courtNum} & marked ON COURT!`);
      setTimeout(() => setActionSuccessToast(null), 3000);
    } catch (err: any) {
      alert(`Court assign error: ${err.message}`);
    }
  };

  // Construct current score string
  const getCurrentScoreString = () => {
    const sets = [`${set1A}-${set1B}`];
    if (set2A > 0 || set2B > 0) sets.push(`${set2A}-${set2B}`);
    if (set3A > 0 || set3B > 0) sets.push(`${set3A}-${set3B}`);
    return sets.join(', ');
  };

  // Save Score & Status
  const handleSaveMatchScore = async (newStatus: 'ON_COURT' | 'COMPLETED') => {
    if (!activeScoringMatch) return;
    setSavingScore(true);
    try {
      const scoreStr = getCurrentScoreString();
      let winnerId = selectedWinnerId;

      // Auto-detect winner if COMPLETED and not manually picked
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

      setActionSuccessToast(
        newStatus === 'COMPLETED'
          ? `✓ Match M${activeScoringMatch.match_number} COMPLETED! Winner advanced to next round in bracket.`
          : `✓ Match M${activeScoringMatch.match_number} live score updated on ${scoringCourtNumber}!`
      );
      setTimeout(() => setActionSuccessToast(null), 4000);

      // Refresh matches and close modal
      await loadCourtMatches();
      setActiveScoringMatch(null);
    } catch (err: any) {
      alert(`Save match error: ${err.message}`);
    } finally {
      setSavingScore(false);
    }
  };

  // Handle Tournament CSV Export Download
  const handleExportReport = async (exportType: 'meals_and_refreshments' | 'player_audit' | 'financial') => {
    try {
      setActionSuccessToast(`Generating ${exportType} CSV export...`);
      await downloadTournamentExport(slug, exportType, authToken || undefined);
      setActionSuccessToast(`✓ ${exportType} report downloaded successfully!`);
      setTimeout(() => setActionSuccessToast(null), 3500);
    } catch (err: any) {
      alert(`Export error: ${err.message}`);
    }
  };

  // Filtered Category Entries
  const filteredEntries = useMemo(() => {
    if (!dashboardData?.entries) return [];
    return dashboardData.entries.filter((entry) => {
      // Category filter
      if (entryCategoryFilter !== 'ALL' && entry.category_code !== entryCategoryFilter) {
        return false;
      }
      // Status filter
      if (entryStatusFilter !== 'ALL' && entry.status !== entryStatusFilter) {
        return false;
      }
      // Search query filter
      if (entrySearchQuery.trim()) {
        const q = entrySearchQuery.toLowerCase();
        const p1 = entry.player1_name.toLowerCase();
        const p2 = (entry.player2_name || '').toLowerCase();
        const club = (entry.club_or_pool_group || '').toLowerCase();
        const city = entry.player1_city.toLowerCase();
        const code = entry.category_code.toLowerCase();
        const utr = (entry.id || '').toLowerCase();
        return (
          p1.includes(q) ||
          p2.includes(q) ||
          club.includes(q) ||
          city.includes(q) ||
          code.includes(q) ||
          utr.includes(q)
        );
      }
      return true;
    });
  }, [dashboardData?.entries, entryCategoryFilter, entryStatusFilter, entrySearchQuery]);

  // Filtered Payments Queue
  const filteredPayments = useMemo(() => {
    if (!dashboardData?.payments_queue) return [];
    return dashboardData.payments_queue.filter((item) => {
      if (paymentStatusFilter === 'ALL') return true;
      return item.verification_status === paymentStatusFilter;
    });
  }, [dashboardData?.payments_queue, paymentStatusFilter]);

  if (loading && !dashboardData) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <div className="relative w-16 h-16 mb-4">
          <div className="absolute inset-0 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin" />
          <div className="absolute inset-2 flex items-center justify-center">
            <Trophy className="w-6 h-6 text-emerald-400 animate-pulse" />
          </div>
        </div>
        <p className="text-slate-400 text-sm font-medium">Loading Organizer Admin Console...</p>
      </div>
    );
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
        <div className="max-w-md w-full p-8 rounded-2xl bg-slate-900 border border-red-500/30 text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 mx-auto rounded-full bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-white">Access Denied / Tournament Not Found</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            You do not have permission to manage this tournament, or the tournament does not exist.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/admin"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs uppercase tracking-wider hover:bg-emerald-400 transition shadow-lg shadow-emerald-500/20"
            >
              Go to My Tournaments
            </Link>
            <Link
              href="/admin/tournaments/new"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 text-slate-200 border border-slate-700 font-bold text-xs uppercase tracking-wider hover:bg-slate-700 transition"
            >
              Create Tournament
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-emerald-500 selection:text-black">
      {/* ------------------------------------------------------------------- */}
      {/* 1. ADMIN HEADER WITH TOURNAMENT SWITCHER & PROFILE                  */}
      {/* ------------------------------------------------------------------- */}
      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            {/* Logo & Platform Name */}
            <div className="flex items-center gap-3">
              <Link href="/" className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-emerald-400 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-emerald-500/20">
                  <Trophy className="w-5 h-5 fill-slate-950" />
                </div>
                <div>
                  <div className="font-black text-sm tracking-wide text-white leading-tight">ShuttlePro</div>
                  <div className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider">Admin Console</div>
                </div>
              </Link>

              <span className="hidden sm:inline-block w-px h-6 bg-slate-800 mx-2" />

              {/* Multi-Tournament Switcher Dropdown */}
              <div className="relative">
                <select
                  value={slug}
                  onChange={(e) => router.push(`/admin/tournaments/${e.target.value}`)}
                  className="appearance-none bg-slate-950 border border-slate-700/80 hover:border-emerald-500/60 rounded-xl py-2 pl-3.5 pr-9 text-xs sm:text-sm font-bold text-white focus:outline-none focus:ring-1 focus:ring-emerald-400 transition cursor-pointer max-w-[220px] sm:max-w-[320px] truncate"
                >
                  {switcherList.map((t) => (
                    <option key={t.id} value={t.slug} className="bg-slate-900 text-white">
                      🏸 {t.title} ({t.status})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Header Right Actions */}
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => loadDashboard(true)}
                disabled={refreshing}
                title="Refresh Live Analytics"
                className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-emerald-400 hover:border-slate-700 transition"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-400' : ''}`} />
              </button>

              <Link
                href={`/t/${slug}`}
                target="_blank"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-emerald-400 hover:border-emerald-500/40 transition"
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                Storefront
              </Link>

              {/* Organizer Login / Profile status */}
              {authToken && organizerEmail && (
                <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
                  <div className="hidden lg:block text-right">
                    <div className="text-xs font-bold text-white leading-tight">Organizer Account</div>
                    <div className="text-[10px] text-slate-400 truncate max-w-[140px]">{organizerEmail}</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    title="Logout from Admin"
                    className="p-2 rounded-xl bg-slate-800 hover:bg-red-500/20 text-slate-300 hover:text-red-400 transition"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {actionSuccessToast && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs shadow-2xl flex items-center gap-2 animate-bounce">
          <CheckCircle2 className="w-5 h-5" />
          <span>{actionSuccessToast}</span>
        </div>
      )}

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Tournament Info Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border border-slate-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                {tournament.status}
              </span>
              <span className="text-xs text-slate-400">Cutoff: {tournament.age_cutoff_date}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white">{tournament.title}</h1>
            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-amber-400" /> {tournament.venue}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/tournaments/${slug}/draws`}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              Knockout Draws
            </Link>
            <Link
              href={`/t/${slug}`}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider transition flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              Public View
            </Link>
          </div>
        </div>

        {/* Export & Printable Reports Center */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center border border-cyan-500/20">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                Official Admin Reports &amp; Printable Exports
                <span className="text-[10px] px-2 py-0.2 rounded bg-cyan-500/10 text-cyan-300 font-mono font-bold">CSV / Excel</span>
              </div>
              <div className="text-[11px] text-slate-400">
                1-Click match-day audit logs, catering inventory, and financial UTR reconciliation.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportReport('meals_and_refreshments')}
              className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-bold transition flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-amber-400" />
              Catering &amp; Meals (CSV)
            </button>

            <button
              type="button"
              onClick={() => handleExportReport('player_audit')}
              className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-bold transition flex items-center gap-1.5"
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
              Player DOB Audit (CSV)
            </button>

            <button
              type="button"
              onClick={() => handleExportReport('financial')}
              className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-bold transition flex items-center gap-1.5"
            >
              <DollarSign className="w-3.5 h-3.5 text-cyan-400" />
              Financial &amp; UTRs (CSV)
            </button>
          </div>
        </div>



        {/* ----------------------------------------------------------------- */}
        {/* 2. LIVE ANALYTICS CARDS                                           */}
        {/* ----------------------------------------------------------------- */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Fees Collected (Approved vs Pending) */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3 relative overflow-hidden">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase tracking-wider">
              <span>Total Fees</span>
              <DollarSign className="w-4 h-4 text-emerald-400" />
            </div>

            <div>
              <div className="text-2xl sm:text-3xl font-black text-white">
                {formatCurrency(analytics.total_approved_fees)}
              </div>
              <div className="text-xs text-amber-300 font-semibold mt-0.5">
                + {formatCurrency(analytics.total_pending_fees)} Pending Verification
              </div>
            </div>

            {/* Progress bar of Approved vs Pending */}
            <div className="space-y-1">
              <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full transition-all duration-500"
                  style={{ width: `${approvedPct}%` }}
                />
                <div
                  className="bg-amber-400 h-full transition-all duration-500"
                  style={{ width: `${100 - approvedPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                <span>{approvedPct}% Verified</span>
                <span>{100 - approvedPct}% Pending</span>
              </div>
            </div>
          </div>

          {/* Card 2: Confirmed Players Count */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase tracking-wider">
              <span>Confirmed Players</span>
              <Users className="w-4 h-4 text-cyan-400" />
            </div>

            <div>
              <div className="text-2xl sm:text-3xl font-black text-white">
                {analytics.total_confirmed_players}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Across {analytics.total_confirmed_entries} Confirmed Entries
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
              <span>Pending Entries:</span>
              <span className="font-bold text-amber-300 px-2 py-0.5 rounded bg-amber-400/10">
                {analytics.total_pending_entries} Teams
              </span>
            </div>
          </div>

          {/* Card 3: Total Tournament Entries & Teams */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase tracking-wider">
              <span>Total Registrations</span>
              <Award className="w-4 h-4 text-amber-400" />
            </div>

            <div>
              <div className="text-2xl sm:text-3xl font-black text-white">
                {analytics.total_confirmed_entries + analytics.total_pending_entries}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {analytics.total_confirmed_entries} Confirmed • {analytics.total_pending_entries} Pending
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
              <span>Confirmed Teams:</span>
              <span className="font-bold text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/10">
                {analytics.total_confirmed_entries} Teams
              </span>
            </div>
          </div>

          {/* Card 4: Category Alert Badges Overview */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase tracking-wider">
              <span>Category Health</span>
              <AlertCircle className="w-4 h-4 text-emerald-400" />
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between p-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300">
                <span className="flex items-center gap-1.5 font-bold">
                  <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />
                  &lt;4 Cancellation Risk:
                </span>
                <span className="font-black text-white">{analytics.category_alerts.cancellation_risk_count}</span>
              </div>

              <div className="flex items-center justify-between p-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-300">
                <span className="font-bold">8-15 Tier 1 Unlocked:</span>
                <span className="font-black text-white">{analytics.category_alerts.tier_1_unlocked_count}</span>
              </div>

              <div className="flex items-center justify-between p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                <span className="font-bold">16+ Tier 2 Unlocked:</span>
                <span className="font-black text-white">{analytics.category_alerts.tier_2_unlocked_count}</span>
              </div>
            </div>
          </div>
        </section>

        {/* ----------------------------------------------------------------- */}
        {/* 3. NAVIGATION TABS (Overview, Categories, Entries, Payments)       */}
        {/* ----------------------------------------------------------------- */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('OVERVIEW')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'OVERVIEW'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <TrendingUp className="w-4 h-4" /> Live Overview
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('CATEGORIES')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'CATEGORIES'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" /> Category Breakdown ({category_breakdown.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ENTRIES')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'ENTRIES'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" /> Category Entries ({dashboardData?.entries.length || 0})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('PAYMENTS')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 relative ${
              activeTab === 'PAYMENTS'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <CreditCard className="w-4 h-4" /> UPI Verification Queue
            {analytics.total_pending_entries > 0 && (
              <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black flex items-center justify-center">
                {dashboardData?.payments_queue.filter((p) => p.verification_status === 'PENDING').length || 0}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('COURTS');
              loadCourtMatches();
            }}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'COURTS'
                ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/20'
                : 'bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <Flame className="w-4 h-4 text-amber-500 fill-amber-500" /> Court Control &amp; Scoring
            {courtMatches.filter((m) => m.status === 'ON_COURT').length > 0 && (
              <span className="w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center animate-pulse">
                {courtMatches.filter((m) => m.status === 'ON_COURT').length}
              </span>
            )}
          </button>

          <Link
            href={`/admin/tournaments/${slug}/players`}
            className="px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-500/30"
          >
            Players &amp; Fees Roster
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* TAB 1 & 2: CATEGORY-WISE ENTRY BREAKDOWN & ALERT BADGES           */}
        {/* ----------------------------------------------------------------- */}
        {(activeTab === 'OVERVIEW' || activeTab === 'CATEGORIES') && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  Category Entry Health & Prize Tiers
                </h2>
                <p className="text-xs text-slate-400">
                  Track cancellation risk (&lt;4 teams) and unlocked prize brackets (8-15 and 16+ teams).
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-500/10 text-red-300 font-bold border border-red-500/30">
                  Risk (&lt;4)
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/10 text-cyan-300 font-bold border border-cyan-500/30">
                  Tier 1 (8-15)
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-300 font-bold border border-emerald-500/30">
                  Tier 2 (16+)
                </span>
              </div>
            </div>

            {/* Category Table */}
            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-bold uppercase tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Code</th>
                      <th className="py-3 px-4">Category Name</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4 text-center">Confirmed</th>
                      <th className="py-3 px-4 text-center">Pending</th>
                      <th className="py-3 px-4 text-center">Total / Draw</th>
                      <th className="py-3 px-4">Alert Status</th>
                      <th className="py-3 px-4 text-right">Fee</th>
                      <th className="py-3 px-4 text-center">Knockout Draw</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-medium">
                    {category_breakdown.map((cat) => {
                      let badgeClass = 'bg-slate-800 text-slate-300';
                      if (cat.alert_badge === 'RISK') {
                        badgeClass = 'bg-red-500/20 text-red-300 border border-red-500/40';
                      } else if (cat.alert_badge === 'TIER_2') {
                        badgeClass = 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
                      } else if (cat.alert_badge === 'TIER_1') {
                        badgeClass = 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40';
                      }

                      return (
                        <tr key={cat.code} className="hover:bg-slate-800/40 transition">
                          <td className="py-3 px-4 font-black text-white">{cat.code}</td>
                          <td className="py-3 px-4 text-slate-200">
                            <div>{cat.name}</div>
                            {cat.min_combined_age && (
                              <span className="text-[10px] text-amber-300">
                                Combined min: {cat.min_combined_age}+
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-400">{cat.event_type}</td>
                          <td className="py-3 px-4 text-center font-bold text-emerald-400">
                            {cat.confirmed_count}
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-amber-400">
                            {cat.pending_count}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="font-bold text-white">
                              {cat.total_count} / {cat.draw_size}
                            </div>
                            <div className="w-16 bg-slate-950 h-1 rounded-full mx-auto mt-1 overflow-hidden">
                              <div
                                className="bg-emerald-500 h-full"
                                style={{ width: `${cat.fill_percentage}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-block px-2.5 py-1 rounded-lg text-[10px] font-bold ${badgeClass}`}>
                              {cat.alert_label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-200">
                            {formatCurrency(cat.entry_fee)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleGenerateDraw(cat)}
                                disabled={generatingDrawCatCode === cat.code}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-emerald-500/40 hover:bg-emerald-500/10 text-emerald-400 hover:text-emerald-300 font-bold text-xs transition disabled:opacity-50"
                              >
                                {generatingDrawCatCode === cat.code ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Layers className="w-3.5 h-3.5" />
                                )}
                                Generate
                              </button>
                              <Link
                                href={`/admin/tournaments/${slug}/draws/${cat.id || cat.code}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 text-slate-300 hover:text-white font-bold text-xs transition"
                                title="Open Drag-and-Drop Draw Builder"
                              >
                                <GripVertical className="w-3.5 h-3.5 text-emerald-400" />
                                Draw Editor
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
        {/* ----------------------------------------------------------------- */}
        {/* TAB 3: CATEGORY ENTRIES VIEW (Filterable Table)                   */}
        {/* ----------------------------------------------------------------- */}
        {(activeTab === 'OVERVIEW' || activeTab === 'ENTRIES') && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-white">Category Entries & Player Roster</h2>
                <p className="text-xs text-slate-400">
                  Assign Seeds 1-4, customize pool/club groups for separation, and generate knockout draws.
                </p>
              </div>

              {/* Filters Bar */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search player, club, city..."
                    value={entrySearchQuery}
                    onChange={(e) => setEntrySearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Category Filter */}
                <select
                  value={entryCategoryFilter}
                  onChange={(e) => setEntryCategoryFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="ALL">All Categories</option>
                  {category_breakdown.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>

                {/* Status Filter */}
                <select
                  value={entryStatusFilter}
                  onChange={(e) => setEntryStatusFilter(e.target.value as any)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="ALL">All Status</option>
                  <option value="CONFIRMED">Confirmed</option>
                  <option value="PENDING">Pending</option>
                </select>
              </div>
            </div>

            {/* Category Quick Action Banner when specific category is filtered */}
            {entryCategoryFilter !== 'ALL' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900 border border-emerald-500/30 shadow-lg">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white">
                      Selected Category: <strong className="text-emerald-400">{entryCategoryFilter}</strong>
                    </span>
                    <div className="text-[11px] text-slate-400">
                      {filteredEntries.filter((e) => e.status === 'CONFIRMED').length} Confirmed •{' '}
                      {filteredEntries.filter((e) => e.status === 'PENDING').length} Pending •{' '}
                      Seeds 1-4 uniqueness active
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const cat = category_breakdown.find((c) => c.code === entryCategoryFilter);
                    if (cat) handleGenerateDraw(cat);
                  }}
                  disabled={generatingDrawCatCode === entryCategoryFilter}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider transition disabled:opacity-50 shadow-md shadow-emerald-500/20"
                >
                  {generatingDrawCatCode === entryCategoryFilter ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Layers className="w-3.5 h-3.5" />
                  )}
                  Generate Knockout Draw
                </button>
              </div>
            )}

            {/* Entries Table */}
            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-bold uppercase tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3">Primary Player</th>
                      <th className="py-3 px-3">Partner (Doubles)</th>
                      <th className="py-3 px-3">Age</th>
                      <th className="py-3 px-3">Seed Rank (1-4)</th>
                      <th className="py-3 px-3">Pool / Club Separation</th>
                      <th className="py-3 px-3">City</th>
                      <th className="py-3 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-medium">
                    {filteredEntries.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-500">
                          {(dashboardData?.entries.length || 0) === 0
                            ? 'No registrations yet.'
                            : 'No registrations match the filter criteria.'}
                        </td>
                      </tr>
                    ) : (
                      filteredEntries.map((e) => (
                        <tr key={e.id} className="hover:bg-slate-800/40 transition">
                          <td className="py-3 px-3 font-black text-white">{e.category_code}</td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-white">{e.player1_name}</div>
                            <div className="text-[11px] text-slate-400">
                              Age: {e.player1_age}y • {e.player1_phone}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {e.event_type !== 'SINGLES' && e.partner_confirmed === false ? (
                              <div className="space-y-1.5">
                                <div className="font-semibold text-amber-300">
                                  {e.player2_name || `Partner of ${e.player1_name}`}
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                                    Unconfirmed Partner
                                  </span>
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
                                        defaultGender: e.category_code.startsWith('WD') ? 'FEMALE' : 'MALE',
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold transition"
                                  >
                                    <UserPlus className="w-3 h-3" />
                                    Add Partner Details
                                  </button>
                                </div>
                              </div>
                            ) : e.player2_name ? (
                              <div>
                                <div className="font-semibold text-slate-200">{e.player2_name}</div>
                                <div className="text-[11px] text-slate-400">
                                  Age: {e.player2_age}y
                                  {e.player2_phone ? ` • ${e.player2_phone}` : ''}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            {e.combined_age ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 font-bold text-[11px]">
                                {e.combined_age}y
                              </span>
                            ) : (
                              <span className="text-slate-400">{e.player1_age}y</span>
                            )}
                          </td>

                          {/* 1. Seed Rank Interactive Dropdown (Uniqueness Enforced) */}
                          <td className="py-3 px-3">
                            <div className="relative inline-block">
                              <select
                                value={e.seed_rank ? String(e.seed_rank) : ''}
                                onChange={(evt) => {
                                  const val = evt.target.value ? parseInt(evt.target.value, 10) : null;
                                  handleSeedChange(e.id, e.category_code, val);
                                }}
                                className={`appearance-none text-xs font-bold rounded-lg py-1 pl-2.5 pr-7 border transition cursor-pointer focus:outline-none focus:ring-1 ${
                                  e.seed_rank === 1
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/60 focus:ring-amber-400'
                                    : e.seed_rank === 2
                                    ? 'bg-slate-300/20 text-slate-200 border-slate-400/60 focus:ring-slate-300'
                                    : e.seed_rank === 3 || e.seed_rank === 4
                                    ? 'bg-amber-700/20 text-amber-400 border-amber-600/50 focus:ring-amber-500'
                                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700 focus:ring-emerald-500'
                                }`}
                              >
                                <option value="" className="bg-slate-900 text-slate-400">Unseeded</option>
                                <option value="1" className="bg-slate-900 text-amber-300 font-bold">🥇 1st Seed</option>
                                <option value="2" className="bg-slate-900 text-slate-200 font-bold">🥈 2nd Seed</option>
                                <option value="3" className="bg-slate-900 text-amber-400 font-bold">🥉 3rd Seed</option>
                                <option value="4" className="bg-slate-900 text-amber-500 font-bold">🎖️ 4th Seed</option>
                              </select>
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            </div>
                          </td>

                          {/* 2. Club / Pool Group Editable Tag (Separation in opposite halves) */}
                          <td className="py-3 px-3">
                            {editingClubEntryId === e.id ? (
                              <div className="flex items-center gap-1.5 min-w-[170px]">
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingClubValue}
                                  onChange={(evt) => setEditingClubValue(evt.target.value)}
                                  onKeyDown={(evt) => {
                                    if (evt.key === 'Enter') handleClubGroupSave(e.id, editingClubValue);
                                    if (evt.key === 'Escape') setEditingClubEntryId(null);
                                  }}
                                  placeholder={e.player1_city || 'City / Club'}
                                  className="w-full px-2 py-1 text-xs rounded-lg bg-slate-950 border border-emerald-500 text-white focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleClubGroupSave(e.id, editingClubValue)}
                                  className="p-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition"
                                  title="Save Pool Group"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingClubEntryId(null)}
                                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                                  title="Cancel"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div
                                onClick={() => {
                                  setEditingClubEntryId(e.id);
                                  setEditingClubValue(e.club_or_pool_group || e.player1_city || '');
                                }}
                                className="group flex items-center gap-1.5 cursor-pointer"
                                title="Click to edit pool / academy group for draw separation"
                              >
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-950 border border-slate-800 group-hover:border-emerald-500/50 text-[11px] font-semibold text-slate-300 transition">
                                  <Tag className="w-3 h-3 text-emerald-400" />
                                  {e.club_or_pool_group || e.player1_city || 'General'}
                                </span>
                                <Edit3 className="w-3 h-3 text-slate-500 opacity-0 group-hover:opacity-100 transition" />
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3">
                            <div className="text-slate-300 font-medium">{e.player1_city || '—'}</div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                e.status === 'CONFIRMED'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                  : 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                              }`}
                            >
                              {e.status}
                            </span>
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
        {/* ----------------------------------------------------------------- */}
        {/* TAB 4: UPI PAYMENT VERIFICATION QUEUE                             */}
        {/* ----------------------------------------------------------------- */}
        {(activeTab === 'OVERVIEW' || activeTab === 'PAYMENTS') && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-emerald-400" />
                  UPI Payment Verification Queue
                </h2>
                <p className="text-xs text-slate-400">
                  Inspect 12-digit UTR, review payment screenshot, and click 1-Click Approve to confirm entries.
                </p>
              </div>

              {/* Status Filter */}
              <div className="flex gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
                {(['PENDING', 'PARTIALLY_APPROVED', 'APPROVED', 'REJECTED', 'ALL'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setPaymentStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      paymentStatusFilter === st
                        ? 'bg-emerald-500 text-slate-950 font-black'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Payments Table */}
            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-bold uppercase tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Primary Player</th>
                      <th className="py-3 px-4">Categories</th>
                      <th className="py-3 px-4">Expected Fee</th>
                      <th className="py-3 px-4">12-Digit UTR</th>
                      <th className="py-3 px-4 text-center">Screenshot</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Verification Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-medium">
                    {filteredPayments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          {paymentStatusFilter === 'PENDING' && (dashboardData?.payments_queue.length || 0) === 0
                            ? 'No pending payments.'
                            : (dashboardData?.payments_queue.length || 0) === 0
                            ? 'No pending payments or submissions yet.'
                            : 'No payment submissions match the current status filter.'}
                        </td>
                      </tr>
                    ) : (
                      filteredPayments.map((p) => {
                        const isProcessing = processingPaymentId === p.id;
                        return (
                          <tr key={p.id} className="hover:bg-slate-800/40 transition">
                            <td className="py-3 px-4">
                              <div className="font-bold text-white">{p.primary_player_name}</div>
                              <div className="text-[11px] text-slate-400">{p.primary_phone}</div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex flex-wrap gap-1 max-w-[200px]">
                                {p.categories && p.categories.length > 0 ? (
                                  p.categories.map((c) => (
                                    <span
                                      key={c.code}
                                      className="px-2 py-0.5 rounded bg-slate-800 text-emerald-400 text-[10px] font-bold"
                                    >
                                      {c.code}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-slate-400">Multiple Events</span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-black text-white text-sm">
                              {formatCurrency(p.expected_amount)}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5 font-mono text-slate-200">
                                <span>{p.utr_number}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(p.utr_number);
                                    setActionSuccessToast(`Copied UTR: ${p.utr_number}`);
                                    setTimeout(() => setActionSuccessToast(null), 2500);
                                  }}
                                  title="Copy UTR"
                                  className="text-slate-500 hover:text-emerald-400"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center">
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
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] transition"
                              >
                                <Eye className="w-3 h-3 text-cyan-400" /> View
                              </button>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                  p.verification_status === 'APPROVED'
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    : p.verification_status === 'REJECTED'
                                    ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                                    : p.verification_status === 'PARTIALLY_APPROVED'
                                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                                    : 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                                }`}
                              >
                                {p.verification_status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              {p.verification_status !== 'APPROVED' ||
                              (p.entries || []).some((e) => e.payment_status !== 'APPROVED') ? (
                                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() => setReviewModalPayment(p)}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 font-bold text-xs transition disabled:opacity-50"
                                  >
                                    Review
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() => handleApprovePayment(p.id)}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs uppercase transition disabled:opacity-50 flex items-center gap-1 shadow-sm"
                                  >
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                    Approve All
                                  </button>
                                  {p.verification_status === 'PENDING' && (
                                    <button
                                      type="button"
                                      disabled={isProcessing}
                                      onClick={() => setReviewModalPayment(p)}
                                      title="Reject with Comment / Per-Category Review"
                                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-300 hover:text-red-400 text-xs font-semibold transition disabled:opacity-50"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] text-emerald-400 font-semibold">
                                  ✓ Verified
                                </span>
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

        {/* ----------------------------------------------------------------- */}
        {/* TAB 4: COURT CONTROL & MATCH-DAY LIVE SCORING                      */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'COURTS' && (
          <section className="space-y-6">
            {/* Top Stat Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-gradient-to-br from-red-500/10 to-amber-500/5 border border-red-500/30">
                <div className="flex items-center justify-between text-xs font-bold text-red-400">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                    Active On Court
                  </span>
                  <Flame className="w-4 h-4 text-red-400" />
                </div>
                <div className="text-2xl font-black text-white mt-1">
                  {courtMatches.filter((m) => m.status === 'ON_COURT').length}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Live matches in play</div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                <div className="flex items-center justify-between text-xs font-bold text-amber-400">
                  <span>Scheduled Next</span>
                  <Clock className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-2xl font-black text-white mt-1">
                  {courtMatches.filter((m) => m.status === 'SCHEDULED' || !m.status).length}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Awaiting court assignment</div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-400">
                  <span>Completed</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-black text-white mt-1">
                  {courtMatches.filter((m) => m.status === 'COMPLETED').length}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Winners auto-advanced</div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                <div className="flex items-center justify-between text-xs font-bold text-cyan-400">
                  <span>Total Matches</span>
                  <Layers className="w-4 h-4 text-cyan-400" />
                </div>
                <div className="text-2xl font-black text-white mt-1">{courtMatches.length}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">Across all generated draws</div>
              </div>
            </div>

            {/* Filter Bar: Court selector + Status selector */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
              {/* Court Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
                <span className="text-slate-400 font-bold mr-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-400" /> Court:
                </span>
                {['ALL', 'Court 1', 'Court 2', 'Court 3', 'Court 4', 'Court 5', 'Court 6'].map((court) => (
                  <button
                    key={court}
                    type="button"
                    onClick={() => setCourtFilter(court)}
                    className={`px-3 py-1.5 rounded-xl font-bold transition flex-shrink-0 ${
                      courtFilter === court
                        ? 'bg-amber-400 text-slate-950 font-black shadow-md'
                        : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                    }`}
                  >
                    {court}
                  </button>
                ))}
              </div>

              {/* Status Pills & Refresh */}
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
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
                      className={`px-2.5 py-1 rounded-lg font-bold transition ${
                        courtStatusFilter === s.val
                          ? 'bg-slate-800 text-emerald-400 font-black'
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
                  className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition"
                  title="Refresh Match List"
                >
                  <RefreshCw className={`w-4 h-4 ${courtMatchesLoading ? 'animate-spin text-emerald-400' : ''}`} />
                </button>
              </div>
            </div>

            {/* Matches Grid */}
            {courtMatchesLoading ? (
              <div className="p-12 text-center rounded-2xl bg-slate-900 border border-slate-800 text-slate-400">
                <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin mx-auto mb-3" />
                <p className="text-sm font-medium">Loading live court matches...</p>
              </div>
            ) : courtMatches.length === 0 ? (
              <div className="p-12 text-center rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <Flame className="w-10 h-10 text-slate-600 mx-auto" />
                <h3 className="text-base font-bold text-white">No Matches Found for Filter</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Either no matches match the selected court/status filter, or draws have not been generated yet.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('CATEGORIES')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs uppercase tracking-wider transition"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Go to Category Breakdown
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {courtMatches.map((m) => {
                  const isOnCourt = m.status === 'ON_COURT';
                  const isCompleted = m.status === 'COMPLETED';
                  const winnerId = m.winner_entry_id || m.winner_entry?.id;
                  const isWinnerA = !!winnerId && winnerId === m.slot_a_entry?.id;
                  const isWinnerB = !!winnerId && winnerId === m.slot_b_entry?.id;

                  return (
                    <div
                      key={m.id}
                      className={`rounded-2xl border transition p-4 bg-slate-900/90 shadow-lg flex flex-col justify-between gap-4 ${
                        isOnCourt
                          ? 'border-red-500/50 ring-2 ring-red-500/20 bg-gradient-to-b from-red-950/20 to-slate-900'
                          : isCompleted
                          ? 'border-emerald-500/30'
                          : 'border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {/* Match Header */}
                      <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-black text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                            M{m.match_number}
                          </span>
                          <span className="text-xs font-bold text-white truncate max-w-[120px]">
                            {m.category_name || m.category_code}
                          </span>
                        </div>

                        {/* Status Badge */}
                        {isOnCourt ? (
                          <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full border border-red-500/30 animate-pulse">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                            ON COURT
                          </span>
                        ) : isCompleted ? (
                          <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30">
                            <Check className="w-3 h-3" />
                            COMPLETED
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-950 px-2 py-0.5 rounded-full border border-slate-800">
                            SCHEDULED
                          </span>
                        )}
                      </div>

                      {/* Teams & Score Box */}
                      <div className="space-y-2">
                        {/* Team A */}
                        <div
                          className={`p-2.5 rounded-xl border transition flex items-center justify-between ${
                            isWinnerA
                              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-bold'
                              : 'bg-slate-950/80 border-slate-800/80 text-slate-200'
                          }`}
                        >
                          <div className="truncate max-w-[190px]">
                            <div className="flex items-center gap-1.5">
                              {m.slot_a_entry?.seed_rank && (
                                <span className="text-[9px] px-1 rounded bg-amber-400 text-slate-950 font-black">
                                  #{m.slot_a_entry.seed_rank}
                                </span>
                              )}
                              <span className="font-bold text-xs truncate">
                                {m.slot_a_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                              </span>
                            </div>
                            {m.slot_a_entry?.player2_name && (
                              <div className="text-[10px] text-slate-400 truncate">
                                + {m.slot_a_entry.player2_name}
                              </div>
                            )}
                            {m.slot_a_entry?.club_or_pool_group && (
                              <div className="text-[9px] text-slate-400 flex items-center gap-0.5 mt-0.5 truncate">
                                <Tag className="w-2.5 h-2.5 text-emerald-400" />
                                {m.slot_a_entry.club_or_pool_group}
                              </div>
                            )}
                          </div>
                          {isWinnerA && <Trophy className="w-4 h-4 text-emerald-400 flex-shrink-0" />}
                        </div>

                        {/* VS / Score Divider */}
                        <div className="flex items-center justify-between px-2 text-[11px] font-mono">
                          <span className="text-slate-500 font-bold">VS</span>
                          {m.score_text ? (
                            <span className="font-bold text-amber-300 bg-slate-950 px-2 py-0.5 rounded border border-amber-500/20">
                              {m.score_text}
                            </span>
                          ) : (
                            <span className="text-slate-600 text-[10px]">Sets: 0-0</span>
                          )}
                          <span className="text-slate-500 text-[10px]">Best of 3 (15 pts)</span>
                        </div>

                        {/* Team B */}
                        <div
                          className={`p-2.5 rounded-xl border transition flex items-center justify-between ${
                            isWinnerB
                              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-bold'
                              : 'bg-slate-950/80 border-slate-800/80 text-slate-200'
                          }`}
                        >
                          <div className="truncate max-w-[190px]">
                            <div className="flex items-center gap-1.5">
                              {m.slot_b_entry?.seed_rank && (
                                <span className="text-[9px] px-1 rounded bg-amber-400 text-slate-950 font-black">
                                  #{m.slot_b_entry.seed_rank}
                                </span>
                              )}
                              <span className="font-bold text-xs truncate">
                                {m.slot_b_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                              </span>
                            </div>
                            {m.slot_b_entry?.player2_name && (
                              <div className="text-[10px] text-slate-400 truncate">
                                + {m.slot_b_entry.player2_name}
                              </div>
                            )}
                            {m.slot_b_entry?.club_or_pool_group && (
                              <div className="text-[9px] text-slate-400 flex items-center gap-0.5 mt-0.5 truncate">
                                <Tag className="w-2.5 h-2.5 text-emerald-400" />
                                {m.slot_b_entry.club_or_pool_group}
                              </div>
                            )}
                          </div>
                          {isWinnerB && <Trophy className="w-4 h-4 text-emerald-400 flex-shrink-0" />}
                        </div>
                      </div>

                      {/* Card Footer: Court Selector + Open Umpire Button */}
                      <div className="space-y-2 pt-2 border-t border-slate-800/80">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <label className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-amber-400" /> Court:
                          </label>
                          <select
                            value={m.court_number || ''}
                            onChange={(e) => handleInlineCourtAssign(m.id, e.target.value)}
                            className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-amber-400 font-bold"
                          >
                            <option value="">Select Court</option>
                            {['Court 1', 'Court 2', 'Court 3', 'Court 4', 'Court 5', 'Court 6'].map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Open Mobile Scoring Modal Button */}
                        <button
                          type="button"
                          onClick={() => handleOpenScoring(m)}
                          className={`w-full py-2.5 px-3 rounded-xl font-black text-xs uppercase tracking-wider transition flex items-center justify-center gap-1.5 shadow-md ${
                            isOnCourt
                              ? 'bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-400 hover:to-amber-400 text-slate-950'
                              : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          }`}
                        >
                          <PlayCircle className="w-4 h-4" />
                          {isOnCourt ? 'Open Courtside Umpire (Live)' : 'Score Match & Umpire'}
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

      {/* ------------------------------------------------------------------- */}
      {/* 4. MODAL: PAYMENT SCREENSHOT PREVIEW MODAL                          */}
      {/* ------------------------------------------------------------------- */}
      {previewScreenshot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
          <div className={`relative w-full ${screenshotZoomed ? 'max-w-3xl' : 'max-w-lg'} p-6 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl space-y-4 transition-all`}>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Payment Screenshot Preview</h3>
                <p className="text-xs text-slate-400">
                  {previewScreenshot.playerName} • UTR: <span className="font-mono text-emerald-300">{previewScreenshot.utr}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {previewScreenshot.url && (
                  <>
                    <button
                      type="button"
                      onClick={() => setScreenshotZoomed((prev) => !prev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
                      title={screenshotZoomed ? 'Reset Zoom' : 'Zoom In Receipt'}
                    >
                      {screenshotZoomed ? <ZoomOut className="w-3.5 h-3.5 text-cyan-400" /> : <ZoomIn className="w-3.5 h-3.5 text-cyan-400" />}
                      {screenshotZoomed ? 'Fit' : 'Zoom'}
                    </button>
                    <a
                      href={previewScreenshot.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
                      title="Open original image in new tab"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                    </a>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setScreenshotZoomed(false);
                    setPreviewScreenshot(null);
                  }}
                  className="text-slate-400 hover:text-white p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Screenshot Display with Click-to-Zoom */}
            <div
              onClick={() => {
                if (previewScreenshot.url) setScreenshotZoomed((prev) => !prev);
              }}
              className={`rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center ${
                previewScreenshot.url ? 'cursor-zoom-in' : ''
              } ${screenshotZoomed ? 'max-h-[70vh] overflow-auto cursor-zoom-out p-2' : 'max-h-[380px] overflow-hidden'}`}
              title={previewScreenshot.url ? 'Click to toggle zoom' : undefined}
            >
              {previewScreenshot.url && !screenshotLoadError ? (
                <img
                  src={previewScreenshot.url}
                  alt="Payment Screenshot"
                  className={
                    screenshotZoomed
                      ? 'w-auto max-w-none min-w-full h-auto object-contain rounded'
                      : 'w-full h-auto max-h-[380px] object-contain'
                  }
                  onError={() => setScreenshotLoadError(true)}
                />
              ) : previewScreenshot.url && screenshotLoadError ? (
                <div className="py-12 px-4 text-center space-y-1.5 text-xs text-slate-400">
                  <div className="font-bold text-amber-300">Receipt image unavailable in storage</div>
                  <p className="text-[11px] text-slate-500">
                    Could not load screenshot from storage. Verify this entry using the UTR reference above.
                  </p>
                </div>
              ) : (
                <div className="py-12 px-4 text-center text-xs text-slate-500">
                  No payment screenshot was uploaded with this UTR submission.
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-400">Expected Total:</span>
              <span className="font-black text-emerald-400 text-sm">
                {formatCurrency(previewScreenshot.amount)}
              </span>
            </div>

            {/* 1-Click Action Buttons inside Modal */}
            {previewScreenshot.status !== 'APPROVED' && (
              <div className="flex gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    const found = dashboardData?.payments_queue.find((q) => q.id === previewScreenshot.paymentId);
                    setPreviewScreenshot(null);
                    if (found) setReviewModalPayment(found);
                  }}
                  className="py-2.5 px-4 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 font-bold text-xs uppercase transition"
                >
                  Review Categories
                </button>
                <button
                  type="button"
                  onClick={() => handleApprovePayment(previewScreenshot.paymentId)}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider transition"
                >
                  ✓ Approve All
                </button>
                <button
                  type="button"
                  onClick={() => handleRejectPayment(previewScreenshot.paymentId)}
                  className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-red-500/20 text-red-400 font-bold text-xs uppercase transition"
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        </div>

        


      )}

      {/* ------------------------------------------------------------------- */}
      {/* 5. MODAL: ORGANIZER JWT SIGN-IN MODAL                               */}
      {/* ------------------------------------------------------------------- */}
      {showLoginModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-md p-6 sm:p-8 rounded-2xl bg-slate-900 border border-emerald-500/30 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-bold text-white">Organizer Authentication</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLoginModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                  Organizer Email
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              {loginError && (
                <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider transition shadow-lg shadow-emerald-500/20"
              >
                {loginLoading ? 'Authenticating...' : 'Sign In to Admin Console'}
              </button>
            </form>
          </div>
        </div>

        


      )}

      {/* ------------------------------------------------------------------- */}
      {/* 6. MODAL: KNOCKOUT DRAW GENERATION RESULTS MODAL                   */}
      {/* ------------------------------------------------------------------- */}
      {drawModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-lg p-6 sm:p-7 rounded-2xl bg-slate-900 border border-emerald-500/40 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">Knockout Draw Generated</h3>
                  <p className="text-xs text-slate-400">
                    {drawModalData.categoryName} ({drawModalData.categoryCode})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawModalData(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Bracket Size</div>
                <div className="text-xl font-black text-emerald-400">{drawModalData.bracketSize} Slots</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Confirmed Teams</div>
                <div className="text-xl font-black text-white">{drawModalData.totalEntries}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">BYEs Allocated</div>
                <div className="text-xl font-black text-amber-400">{drawModalData.byesCount}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Rounds</div>
                <div className="text-xl font-black text-cyan-400">{drawModalData.roundsCount}</div>
              </div>
            </div>

            {/* Seed Anchor Positions Summary */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
              <div className="text-xs font-bold text-slate-200 flex items-center justify-between">
                <span>Standard BWF Seed Anchors</span>
                <span className="text-[10px] font-semibold text-emerald-400">Top/Bottom Half Balance</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {drawModalData.seedAnchors.map((sa) => (
                  <div
                    key={sa.seed}
                    className="flex items-center justify-between p-2 rounded-lg bg-slate-900/90 border border-slate-800"
                  >
                    <span className="font-bold text-amber-300">
                      {sa.seed === 1
                        ? '🥇 1st Seed'
                        : sa.seed === 2
                        ? '🥈 2nd Seed'
                        : sa.seed === 3
                        ? '🥉 3rd Seed'
                        : '🎖️ 4th Seed'}
                      :
                    </span>
                    <span className="text-slate-300 truncate max-w-[120px] font-medium">{sa.player}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-400 font-mono text-[10px] font-bold">
                      Slot {sa.slot}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Pool Separation Note */}
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span>
                <strong>Pool Separation Applied:</strong> Players and pairs sharing the same academy or club group
                tag have been systematically distributed into opposite halves and quarters.
              </span>
            </div>

            {/* Modal Actions */}
            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-800">
              <Link
                href={`/admin/tournaments/${slug}/draws/${drawModalData.categoryId || drawModalData.categoryCode}`}
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider transition text-center flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20"
              >
                <GripVertical className="w-4 h-4" />
                Open Draw Editor & Builder
                <ArrowUpRight className="w-4 h-4" />
              </Link>
              <Link
                href={`/t/${slug}/draws?category=${drawModalData.categoryCode}`}
                target="_blank"
                className="py-3 px-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 font-bold text-xs uppercase tracking-wider transition text-center flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4 text-emerald-400" />
                Public View
              </Link>
              <button
                type="button"
                onClick={() => setDrawModalData(null)}
                className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs uppercase transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>

        


      )}

      {/* ------------------------------------------------------------------- */}
      {/* 7. MODAL: COURTSIDE LIVE UMPIRE MOBILE SCOREBOARD                   */}
      {/* ------------------------------------------------------------------- */}
      {activeScoringMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/90 backdrop-blur-md animate-fadeIn overflow-y-auto">
          <div className="relative w-full max-w-xl p-5 sm:p-7 rounded-3xl bg-slate-900 border border-amber-500/40 shadow-2xl space-y-5 my-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-500 to-amber-500 text-slate-950 flex items-center justify-center font-black shadow-md">
                  <Flame className="w-5 h-5 fill-slate-950" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-white">Courtside Live Umpire</h3>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black">
                      M{activeScoringMatch.match_number}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate max-w-xs">
                    {activeScoringMatch.category_name || activeScoringMatch.category_code}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveScoringMatch(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Court Selector & Set Tabs */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950 p-3 rounded-2xl border border-slate-800">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-400 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-400" /> Court:
                </span>
                <select
                  value={scoringCourtNumber}
                  onChange={(e) => setScoringCourtNumber(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-white focus:outline-none focus:border-amber-400"
                >
                  {['Court 1', 'Court 2', 'Court 3', 'Court 4', 'Court 5', 'Court 6'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Set Tabs (Best of 3 to 15) */}
              <div className="flex items-center gap-1.5">
                {[
                  { num: 1 as const, label: 'Set 1', scoreA: set1A, scoreB: set1B },
                  { num: 2 as const, label: 'Set 2', scoreA: set2A, scoreB: set2B },
                  { num: 3 as const, label: 'Set 3 (Decider)', scoreA: set3A, scoreB: set3B },
                ].map((s) => (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => setActiveSetNum(s.num)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
                      activeSetNum === s.num
                        ? 'bg-amber-400 text-slate-950 font-black shadow-md'
                        : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
                    }`}
                  >
                    <span>{s.label}</span>
                    <span className="font-mono text-[10px] opacity-80">
                      ({s.scoreA}-{s.scoreB})
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Large Mobile Scoreboard for Active Set */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {/* Team A Scoring Column */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-between text-center space-y-3">
                <div className="w-full">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 mb-0.5">
                    Team A
                  </div>
                  <div className="font-black text-sm text-white truncate w-full">
                    {activeScoringMatch.slot_a_entry?.player1_name || 'Team A'}
                  </div>
                  {activeScoringMatch.slot_a_entry?.player2_name && (
                    <div className="text-[11px] text-slate-400 truncate">
                      + {activeScoringMatch.slot_a_entry.player2_name}
                    </div>
                  )}
                  {activeScoringMatch.slot_a_entry?.seed_rank && (
                    <span className="inline-block mt-1 text-[9px] px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 font-bold border border-amber-400/30">
                      Seed #{activeScoringMatch.slot_a_entry.seed_rank}
                    </span>
                  )}
                </div>

                {/* Score Big Display */}
                <div className="text-6xl font-black text-white font-mono tracking-tight my-2">
                  {activeSetNum === 1 ? set1A : activeSetNum === 2 ? set2A : set3A}
                </div>

                {/* Large Tap Buttons for Mobile Phone Thumbs */}
                <div className="w-full space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeSetNum === 1) setSet1A((v) => v + 1);
                      else if (activeSetNum === 2) setSet2A((v) => v + 1);
                      else setSet3A((v) => v + 1);
                    }}
                    className="w-full h-16 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-black text-2xl transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
                  >
                    <Plus className="w-7 h-7 stroke-[3]" />
                    <span>+1</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (activeSetNum === 1) setSet1A((v) => Math.max(0, v - 1));
                        else if (activeSetNum === 2) setSet2A((v) => Math.max(0, v - 1));
                        else setSet3A((v) => Math.max(0, v - 1));
                      }}
                      className="h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-sm transition flex items-center justify-center gap-1"
                    >
                      <Minus className="w-4 h-4" /> -1
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeSetNum === 1) setSet1A(15);
                        else if (activeSetNum === 2) setSet2A(15);
                        else setSet3A(15);
                      }}
                      className="h-11 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 font-black text-xs uppercase transition"
                    >
                      15 (Set)
                    </button>
                  </div>
                </div>
              </div>

              {/* Team B Scoring Column */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-between text-center space-y-3">
                <div className="w-full">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 mb-0.5">
                    Team B
                  </div>
                  <div className="font-black text-sm text-white truncate w-full">
                    {activeScoringMatch.slot_b_entry?.player1_name || 'Team B'}
                  </div>
                  {activeScoringMatch.slot_b_entry?.player2_name && (
                    <div className="text-[11px] text-slate-400 truncate">
                      + {activeScoringMatch.slot_b_entry.player2_name}
                    </div>
                  )}
                  {activeScoringMatch.slot_b_entry?.seed_rank && (
                    <span className="inline-block mt-1 text-[9px] px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 font-bold border border-amber-400/30">
                      Seed #{activeScoringMatch.slot_b_entry.seed_rank}
                    </span>
                  )}
                </div>

                {/* Score Big Display */}
                <div className="text-6xl font-black text-white font-mono tracking-tight my-2">
                  {activeSetNum === 1 ? set1B : activeSetNum === 2 ? set2B : set3B}
                </div>

                {/* Large Tap Buttons for Mobile Phone Thumbs */}
                <div className="w-full space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeSetNum === 1) setSet1B((v) => v + 1);
                      else if (activeSetNum === 2) setSet2B((v) => v + 1);
                      else setSet3B((v) => v + 1);
                    }}
                    className="w-full h-16 rounded-2xl bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-950 font-black text-2xl transition flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20"
                  >
                    <Plus className="w-7 h-7 stroke-[3]" />
                    <span>+1</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (activeSetNum === 1) setSet1B((v) => Math.max(0, v - 1));
                        else if (activeSetNum === 2) setSet2B((v) => Math.max(0, v - 1));
                        else setSet3B((v) => Math.max(0, v - 1));
                      }}
                      className="h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-sm transition flex items-center justify-center gap-1"
                    >
                      <Minus className="w-4 h-4" /> -1
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeSetNum === 1) setSet1B(15);
                        else if (activeSetNum === 2) setSet2B(15);
                        else setSet3B(15);
                      }}
                      className="h-11 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 font-black text-xs uppercase transition"
                    >
                      15 (Set)
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Score Summary Preview */}
            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-400 font-semibold">Match Score Preview:</span>
              <span className="font-mono font-black text-amber-300 text-sm">
                {getCurrentScoreString()}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (activeSetNum === 1) {
                    setSet1A(0);
                    setSet1B(0);
                  } else if (activeSetNum === 2) {
                    setSet2A(0);
                    setSet2B(0);
                  } else {
                    setSet3A(0);
                    setSet3B(0);
                  }
                }}
                className="text-[10px] text-slate-500 hover:text-red-400 uppercase font-bold"
              >
                Reset Set {activeSetNum}
              </button>
            </div>

            {/* Winner Selection (Optional override before completing) */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Match Winner (Auto-detected or override):
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedWinnerId(activeScoringMatch.slot_a_entry?.id || null)}
                  className={`p-2.5 rounded-xl border text-xs font-bold transition truncate ${
                    selectedWinnerId === activeScoringMatch.slot_a_entry?.id
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  🏆 Winner: {activeScoringMatch.slot_a_entry?.player1_name || 'Team A'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedWinnerId(activeScoringMatch.slot_b_entry?.id || null)}
                  className={`p-2.5 rounded-xl border text-xs font-bold transition truncate ${
                    selectedWinnerId === activeScoringMatch.slot_b_entry?.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  🏆 Winner: {activeScoringMatch.slot_b_entry?.player1_name || 'Team B'}
                </button>
              </div>
            </div>

            {/* Action Buttons: Mark ON COURT vs Save Score vs COMPLETED & Auto-Advance */}
            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                disabled={savingScore}
                onClick={() => handleSaveMatchScore('ON_COURT')}
                className="flex-1 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs uppercase tracking-wider transition text-center flex items-center justify-center gap-1.5"
              >
                <Radio className="w-4 h-4 text-amber-400 animate-pulse" />
                Mark ON COURT ({scoringCourtNumber})
              </button>

              <button
                type="button"
                disabled={savingScore}
                onClick={() => handleSaveMatchScore('COMPLETED')}
                className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 text-slate-950 font-black text-xs uppercase tracking-wider transition text-center flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/25"
              >
                <Sparkles className="w-4 h-4" />
                {savingScore ? 'Saving...' : 'Mark COMPLETED & Advance Winner'}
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
            setActionSuccessToast('✓ Confirmed partner details linked to entry!');
            setTimeout(() => setActionSuccessToast(null), 4000);
            loadDashboard(true);
          }}
        />
      )}

      {reviewModalPayment && (
        <ReviewPaymentModal
          payment={reviewModalPayment}
          onClose={() => setReviewModalPayment(null)}
          onReviewed={async (message) => {
            setActionSuccessToast(`✓ ${message}`);
            setTimeout(() => setActionSuccessToast(null), 4000);
            await loadDashboard(true);
          }}
        />
      )}
    </div>
  );
}
