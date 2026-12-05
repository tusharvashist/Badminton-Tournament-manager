'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Trophy,
  ArrowLeft,
  Calendar,
  Layers,
  Sparkles,
  RefreshCw,
  Users,
  Shield,
  Medal,
  CheckCircle2,
  Printer,
  Radio,
  GripVertical,
  ArrowUpDown,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Info,
  Check,
  X,
  Share2,
  Lock,
  Tag,
  AlertCircle
} from 'lucide-react';
import {
  fetchTournamentBySlug,
  fetchAdminDashboard,
  fetchCategoryBracket,
  generateCategoryDraw,
  swapDrawSlots,
  publishCategoryDraw,
  Tournament,
  Category,
  DrawBracketResponse,
  DrawMatchResponse,
  BracketRound,
  EntryResponse
} from '@/lib/api';
import PrintableDrawSheet from '@/components/PrintableDrawSheet';

interface SlotRow {
  slotIndex: number;
  slotNumber: number;
  matchNumber: number;
  isSlotA: boolean;
  matchId: string;
  entry: EntryResponse | null;
  isBye: boolean;
  seedRank?: number | null;
  name: string;
  partnerName?: string | null;
  clubOrPoolGroup: string;
  city: string;
  courtNumber?: string | null;
}

export default function AdminDrawEditorPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params?.slug as string;
  const categoryId = params?.categoryId as string;

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [bracket, setBracket] = useState<DrawBracketResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  // Drag and drop state
  const [draggedSlotIndex, setDraggedSlotIndex] = useState<number | null>(null);
  const [dragOverSlotIndex, setDragOverSlotIndex] = useState<number | null>(null);

  // Manual slot selector modal / picker
  const [manualSwapSource, setManualSwapSource] = useState<number | null>(null);

  // 1. Fetch Tournament and Category Draw with strict ownership check
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const token = typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null;
        if (!token) {
          router.replace(`/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}/draws/${categoryId}`)}`);
          return;
        }
        setAuthToken(token);

        // Verify tournament ownership and fetch admin details
        const adminData = await fetchAdminDashboard(slug, token);
        const tourneyData = adminData.tournament;
        setTournament(tourneyData as any);

        // Find current category
        const decodedParam = decodeURIComponent(categoryId);
        const categoriesList = tourneyData.categories || (adminData as any).category_breakdown || [];
        const matchedCat = categoriesList.find(
          (c: any) =>
            String(c.id) === categoryId ||
            String(c.id) === decodedParam ||
            c.code?.toLowerCase() === categoryId.toLowerCase() ||
            c.code?.toLowerCase() === decodedParam.toLowerCase()
        );
        if (matchedCat) {
          setCategory(matchedCat as any);
        }

        // Fetch bracket
        const targetId = matchedCat?.id ? String(matchedCat.id) : decodedParam;
        let bracketData: DrawBracketResponse;
        try {
          bracketData = await fetchCategoryBracket(targetId, token, slug);
          if (!bracketData.rounds || bracketData.rounds.length === 0) {
            bracketData = await generateCategoryDraw(targetId, token, slug);
          }
        } catch {
          bracketData = await generateCategoryDraw(targetId, token, slug);
        }

        setBracket(bracketData);
        setIsPublished(bracketData.is_published ?? (tourneyData.status === 'DRAWS_LIVE'));
        setAccessDenied(false);
      } catch (err: any) {
        console.error('Failed to load draw data:', err);
        if (
          err.status === 401 ||
          err.message?.includes('401') ||
          err.message?.toLowerCase().includes('credentials') ||
          err.message?.toLowerCase().includes('not authenticated')
        ) {
          router.replace(`/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}/draws/${categoryId}`)}`);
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
      } finally {
        setLoading(false);
      }
    }

    if (slug && categoryId) {
      loadData();
    }
  }, [slug, categoryId, router]);

  // 3. Extract Round 1 Slot Rows for Google Sheets / Table layout
  const slotRows: SlotRow[] = useMemo(() => {
    if (!bracket || !bracket.rounds || bracket.rounds.length === 0) return [];
    const r1 = bracket.rounds[0];
    const rows: SlotRow[] = [];

    r1.matches.forEach((m, mIdx) => {
      // Slot A (even slot index)
      const slotIndexA = mIdx * 2;
      rows.push({
        slotIndex: slotIndexA,
        slotNumber: slotIndexA + 1,
        matchNumber: m.match_number,
        isSlotA: true,
        matchId: m.id,
        entry: m.slot_a_entry || null,
        isBye: !m.slot_a_entry_id,
        seedRank: m.slot_a_entry?.seed_rank,
        name: m.slot_a_entry?.player1_name || 'BYE',
        partnerName: m.slot_a_entry?.player2_name,
        clubOrPoolGroup: m.slot_a_entry?.club_or_pool_group || m.slot_a_entry?.player1_city || '—',
        city: m.slot_a_entry?.player1_city || '—',
        courtNumber: m.court_number
      });

      // Slot B (odd slot index)
      const slotIndexB = mIdx * 2 + 1;
      rows.push({
        slotIndex: slotIndexB,
        slotNumber: slotIndexB + 1,
        matchNumber: m.match_number,
        isSlotA: false,
        matchId: m.id,
        entry: m.slot_b_entry || null,
        isBye: !m.slot_b_entry_id,
        seedRank: m.slot_b_entry?.seed_rank,
        name: m.slot_b_entry?.player1_name || 'BYE',
        partnerName: m.slot_b_entry?.player2_name,
        clubOrPoolGroup: m.slot_b_entry?.club_or_pool_group || m.slot_b_entry?.player1_city || '—',
        city: m.slot_b_entry?.player1_city || '—',
        courtNumber: m.court_number
      });
    });

    return rows;
  }, [bracket]);

  // 4. Handle Slot Swap (via Drag & Drop or Manual Selection)
  const handleSlotSwap = async (slotA: number, slotB: number) => {
    if (slotA === slotB) return;
    const targetCatId = category?.id ? String(category.id) : decodeURIComponent(categoryId);

    const nameA = slotRows[slotA]?.name || `Slot #${slotA + 1}`;
    const nameB = slotRows[slotB]?.name || `Slot #${slotB + 1}`;

    // Optimistically update the UI bracket
    const previousBracket = bracket;
    if (bracket && bracket.rounds && bracket.rounds.length > 0) {
      try {
        const optimisticBracket = JSON.parse(JSON.stringify(bracket));
        const r1 = optimisticBracket.rounds[0];
        const flatSlots: Array<{ id: string | null; entry: any }> = [];
        r1.matches.forEach((m: any) => {
          flatSlots.push({ id: m.slot_a_entry_id, entry: m.slot_a_entry });
          flatSlots.push({ id: m.slot_b_entry_id, entry: m.slot_b_entry });
        });

        if (slotA < flatSlots.length && slotB < flatSlots.length) {
          const temp = flatSlots[slotA];
          flatSlots[slotA] = flatSlots[slotB];
          flatSlots[slotB] = temp;

          r1.matches.forEach((m: any, mIdx: number) => {
            const slotAData = flatSlots[mIdx * 2];
            const slotBData = flatSlots[mIdx * 2 + 1];
            m.slot_a_entry_id = slotAData.id;
            m.slot_a_entry = slotAData.entry;
            m.slot_b_entry_id = slotBData.id;
            m.slot_b_entry = slotBData.entry;

            const isBye = (!slotAData.id && !!slotBData.id) || (!!slotAData.id && !slotBData.id);
            m.is_bye = isBye;
            if (isBye) {
              m.winner_entry_id = slotAData.id || slotBData.id;
              m.winner_entry = slotAData.entry || slotBData.entry;
              m.score_text = 'BYE';
              m.status = 'COMPLETED';
            } else {
              m.winner_entry_id = null;
              m.winner_entry = null;
              m.score_text = null;
              m.status = 'SCHEDULED';
            }
          });

          // Propagate to Round 2 feeder matches in optimistic view
          if (optimisticBracket.rounds.length > 1) {
            const r2 = optimisticBracket.rounds[1];
            r1.matches.forEach((m: any) => {
              const targetIdx = Math.ceil(m.match_number / 2) - 1;
              if (targetIdx >= 0 && targetIdx < r2.matches.length) {
                const r2Match = r2.matches[targetIdx];
                const advId = m.is_bye ? m.winner_entry_id : null;
                const advEntry = m.is_bye ? m.winner_entry : null;
                if (m.match_number % 2 !== 0) {
                  r2Match.slot_a_entry_id = advId;
                  r2Match.slot_a_entry = advEntry;
                } else {
                  r2Match.slot_b_entry_id = advId;
                  r2Match.slot_b_entry = advEntry;
                }
              }
            });
          }

          setBracket(optimisticBracket);
        }
      } catch (optErr) {
        console.warn('Optimistic draw update skipped:', optErr);
      }
    }

    try {
      setSwapping(true);
      const updatedBracket = await swapDrawSlots(targetCatId, slotA, slotB, authToken || undefined, slug);

      // Re-fetch category bracket after a successful swap to ensure full sync
      try {
        const freshBracket = await fetchCategoryBracket(targetCatId, authToken || undefined, slug);
        setBracket(freshBracket);
      } catch {
        setBracket(updatedBracket);
      }

      setToastError(null);
      setToastMessage(`✓ Swapped Slot #${slotA + 1} (${nameA}) ⇄ Slot #${slotB + 1} (${nameB})`);
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err: any) {
      console.error('Draw slot swap error:', err);
      if (previousBracket) {
        setBracket(previousBracket);
      }
      const errorDetail = err?.detail || err?.message || 'Failed to swap draw slots';
      setToastError(`Slot swap error: ${errorDetail}`);
      setTimeout(() => setToastError(null), 6000);
    } finally {
      setSwapping(false);
      setDraggedSlotIndex(null);
      setDragOverSlotIndex(null);
      setManualSwapSource(null);
    }
  };

  // 5. Handle Publish Draws Toggle
  const handleTogglePublish = async () => {
    const targetCatId = category?.id ? String(category.id) : decodeURIComponent(categoryId);
    const nextState = !isPublished;
    try {
      setPublishing(true);
      await publishCategoryDraw(targetCatId, nextState, authToken || undefined, slug);
      setIsPublished(nextState);
      setToastMessage(
        nextState
          ? '🚀 Draws PUBLISHED LIVE! Public bracket is now accessible.'
          : 'Draws un-published to DRAFT status.'
      );
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err: any) {
      alert(`Publish error: ${err.message}`);
    } finally {
      setPublishing(false);
    }
  };

  // 6. Handle Print / Export PDF
  const handlePrint = () => {
    window.print();
  };

  // 7. Handle Re-Generate Clean Draw
  const handleRegenerate = async () => {
    if (!confirm('Re-generate knockout draw from scratch? Any manual swaps will be reset to standard BWF seed anchor order.')) return;
    const targetCatId = category?.id ? String(category.id) : decodeURIComponent(categoryId);
    try {
      setLoading(true);
      const newBracket = await generateCategoryDraw(targetCatId, authToken || undefined, slug);
      setBracket(newBracket);
      setToastMessage('✓ Draw re-generated with fresh BWF seed anchors and pool separation.');
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err: any) {
      alert(`Re-generation error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white px-4">
        <div className="max-w-md w-full p-8 rounded-2xl bg-slate-900 border border-red-500/30 text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 mx-auto rounded-full bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-white">Access Denied / Tournament Not Found</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            You do not have permission to view or manage this tournament draw, or the tournament does not exist.
            Redirecting you back to your organizer dashboard...
          </p>
        </div>
      </div>
    );
  }

  if (loading && !bracket) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin mb-4" />
        <p className="text-slate-400 text-sm font-medium">Loading Knockout Draw Editor...</p>
      </div>
    );
  }

  const categoryTitle = category?.name || bracket?.category_name || 'Men’s Doubles Combined 80+';
  const categoryCode = category?.code || bracket?.category_code || 'MD80+';
  const bracketSize = bracket?.bracket_size || slotRows.length || 16;
  const numByes = slotRows.filter((s) => s.isBye).length;
  const numPlayers = slotRows.length - numByes;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-emerald-500 selection:text-black print:min-h-0 print:bg-white print:text-black">
      {/* ------------------------------------------------------------------- */}
      {/* TOP NAV BAR & ACTIONS                                               */}
      {/* ------------------------------------------------------------------- */}
      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3">
            {/* Back link & Title */}
            <div className="flex items-center gap-3">
              <Link
                href={`/admin/tournaments/${slug}`}
                className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition"
                title="Back to Admin Dashboard"
              >
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 text-[10px] font-black border border-emerald-500/30">
                    {categoryCode}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">Draw Builder & Seeding Editor</span>
                </div>
                <h1 className="text-base sm:text-lg font-black text-white truncate max-w-[280px] sm:max-w-md">
                  {categoryTitle}
                </h1>
              </div>
            </div>

            {/* Actions: Re-generate, PDF/Print, Publish Live Toggle */}
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <button
                type="button"
                onClick={handleRegenerate}
                title="Reset to automated BWF seed anchors"
                className="p-2 sm:px-3 sm:py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white text-xs font-bold transition flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                <span className="hidden sm:inline">Reset Anchors</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-slate-300 hover:text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
              >
                <Printer className="w-3.5 h-3.5 text-emerald-400" />
                Export Draw PDF
              </button>

              {/* Publish Draws Toggle */}
              <button
                type="button"
                onClick={handleTogglePublish}
                disabled={publishing}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center gap-2 shadow-lg ${
                  isPublished
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${isPublished ? 'animate-pulse text-slate-950' : 'text-slate-400'}`} />
                {isPublished ? 'Draws Live (Public)' : 'Draft (Unpublished)'}
              </button>

              <Link
                href={`/t/${slug}/draws?category=${categoryCode}`}
                target="_blank"
                className="p-2 sm:px-3 sm:py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/40 text-emerald-400 text-xs font-bold transition flex items-center gap-1"
                title="Open Public Viewer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Public View</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs shadow-2xl flex items-center gap-2 animate-bounce print:hidden">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Error Toast Notification */}
      {toastError && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-xl bg-red-600 text-white font-black text-xs shadow-2xl flex items-center gap-2 print:hidden border border-red-400">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span className="max-w-md">{toastError}</span>
          <button
            type="button"
            onClick={() => setToastError(null)}
            className="ml-2 hover:opacity-80 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 print:hidden">
        {toastError && (
          <div className="p-4 rounded-xl bg-red-950/80 border border-red-500/50 text-red-200 text-xs font-bold flex items-center justify-between gap-3 print:hidden">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
              <span>{toastError}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastError(null)}
              className="px-2 py-1 rounded bg-red-900/60 hover:bg-red-800/80 text-white text-[11px] font-bold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Draw Meta Summary Card */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-white">{categoryCode} Knockout Bracket</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                  {bracketSize} Slots
                </span>
                {isPublished ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" /> Live
                  </span>
                ) : (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    Draft
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {numPlayers} Players / Pairs • {numByes} BYEs • Drag any row to swap slots or assign a player to a BYE position.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <div className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-300">
              <span className="text-slate-500">Seed 1:</span> <strong className="text-amber-300">Slot 1</strong>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-300">
              <span className="text-slate-500">Seed 2:</span> <strong className="text-slate-200">Slot {bracketSize}</strong>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-300">
              <span className="text-slate-500">Seed 3/4:</span> <strong className="text-amber-400">Slots {bracketSize / 2} & {(bracketSize / 2) + 1}</strong>
            </div>
          </div>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* SPLIT VIEW: SPREADSHEET (LEFT) + VISUAL BRACKET PREVIEW (RIGHT)   */}
        {/* ----------------------------------------------------------------- */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* =============================================================== */}
          {/* LEFT: SPREADSHEET / DRAG-AND-DROP SLOT TABLE (7 Cols)           */}
          {/* =============================================================== */}
          <section className="lg:col-span-6 xl:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                  <GripVertical className="w-4 h-4 text-emerald-400" />
                  Round 1 Draw Order (Spreadsheet Layout)
                </h2>
                <p className="text-[11px] text-slate-400">
                  Drag and drop any row to swap slots or move into a BYE.
                </p>
              </div>

              {manualSwapSource !== null && (
                <button
                  type="button"
                  onClick={() => setManualSwapSource(null)}
                  className="text-[11px] text-amber-400 hover:underline"
                >
                  Cancel Swap
                </button>
              )}
            </div>

            {/* Google Sheets / Spreadsheet Style Table */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-950 text-slate-400 font-bold uppercase tracking-wider border-b border-slate-800 text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3 w-8 text-center">#</th>
                      <th className="py-2.5 px-2 w-10 text-center">Move</th>
                      <th className="py-2.5 px-3">Slot & Seed</th>
                      <th className="py-2.5 px-3">Player / Partner</th>
                      <th className="py-2.5 px-3">Club / Pool</th>
                      <th className="py-2.5 px-2 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-medium">
                    {slotRows.map((row, idx) => {
                      const isDragged = draggedSlotIndex === row.slotIndex;
                      const isDragOver = dragOverSlotIndex === row.slotIndex;
                      const isSelectedForSwap = manualSwapSource === row.slotIndex;
                      const isMatchBoundary = row.slotIndex % 2 === 1;

                      // Seed Rank styling
                      let seedBadge = null;
                      if (row.seedRank === 1) {
                        seedBadge = <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-black text-[10px]">🥇 #1</span>;
                      } else if (row.seedRank === 2) {
                        seedBadge = <span className="px-1.5 py-0.5 rounded bg-slate-300/20 text-slate-200 border border-slate-400/40 font-black text-[10px]">🥈 #2</span>;
                      } else if (row.seedRank === 3) {
                        seedBadge = <span className="px-1.5 py-0.5 rounded bg-amber-700/20 text-amber-400 border border-amber-700/40 font-black text-[10px]">🥉 #3</span>;
                      } else if (row.seedRank === 4) {
                        seedBadge = <span className="px-1.5 py-0.5 rounded bg-amber-600/20 text-amber-400 border border-amber-600/40 font-black text-[10px]">🎖️ #4</span>;
                      }

                      return (
                        <tr
                          key={row.slotIndex}
                          draggable={true}
                          onDragStart={() => setDraggedSlotIndex(row.slotIndex)}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragOverSlotIndex(row.slotIndex);
                          }}
                          onDragLeave={() => {
                            if (dragOverSlotIndex === row.slotIndex) {
                              setDragOverSlotIndex(null);
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (draggedSlotIndex !== null) {
                              handleSlotSwap(draggedSlotIndex, row.slotIndex);
                            }
                          }}
                          className={`transition cursor-grab active:cursor-grabbing select-none ${
                            isMatchBoundary ? 'border-b-2 border-slate-800' : ''
                          } ${
                            isDragged
                              ? 'opacity-40 bg-slate-800/60'
                              : isDragOver
                              ? 'bg-emerald-500/20 ring-2 ring-emerald-400 ring-inset'
                              : isSelectedForSwap
                              ? 'bg-amber-500/20 ring-2 ring-amber-400 ring-inset'
                              : row.isBye
                              ? 'bg-slate-950/40 hover:bg-slate-800/30'
                              : 'hover:bg-slate-800/40'
                          }`}
                        >
                          {/* Row Index */}
                          <td className="py-2.5 px-3 text-center text-slate-500 font-mono text-[11px]">
                            {row.slotNumber}
                          </td>

                          {/* Drag Handle */}
                          <td className="py-2.5 px-2 text-center text-slate-500 group-hover:text-slate-300">
                            <GripVertical className="w-4 h-4 mx-auto text-slate-600 hover:text-emerald-400 transition" />
                          </td>

                          {/* Slot # & Seed Rank */}
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-slate-300">
                                S{row.slotNumber}
                              </span>
                              {seedBadge}
                              <span className="text-[10px] text-slate-500 font-mono">
                                (M{row.matchNumber})
                              </span>
                            </div>
                          </td>

                          {/* Player / Partner Name */}
                          <td className="py-2.5 px-3">
                            {row.isBye ? (
                              <span className="inline-block px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-bold text-[10px] uppercase tracking-wider">
                                ⚪ BYE Slot
                              </span>
                            ) : (
                              <div>
                                <div className="font-bold text-white text-xs leading-tight">
                                  {row.name}
                                </div>
                                {row.partnerName && (
                                  <div className="text-[11px] text-slate-400 leading-tight">
                                    + {row.partnerName}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Club / Pool Group */}
                          <td className="py-2.5 px-3">
                            {row.isBye ? (
                              <span className="text-slate-600 text-[11px]">—</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-semibold text-slate-300 truncate max-w-[120px]">
                                <Tag className="w-2.5 h-2.5 text-emerald-400 flex-shrink-0" />
                                {row.clubOrPoolGroup}
                              </span>
                            )}
                          </td>

                          {/* Action (Manual Swap Selector) */}
                          <td className="py-2.5 px-2 text-center">
                            {manualSwapSource === null ? (
                              <button
                                type="button"
                                onClick={() => setManualSwapSource(row.slotIndex)}
                                title="Swap with another slot"
                                className="p-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-slate-400 hover:text-emerald-300 transition"
                              >
                                <ArrowUpDown className="w-3.5 h-3.5" />
                              </button>
                            ) : manualSwapSource === row.slotIndex ? (
                              <span className="text-[10px] font-black text-amber-400 animate-pulse">
                                Pick Target
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSlotSwap(manualSwapSource, row.slotIndex)}
                                className="px-2 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[10px] uppercase transition shadow"
                              >
                                Swap Here
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-400 flex items-start gap-2">
              <Info className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span>
                <strong>How it works:</strong> Click & drag any row onto another slot to immediately swap players or assign a player to a BYE. All subsequent rounds update automatically.
              </span>
            </div>
          </section>

          {/* =============================================================== */}
          {/* RIGHT: LIVE INTERACTIVE KNOCKOUT BRACKET PREVIEW (5-7 Cols)     */}
          {/* =============================================================== */}
          <section className="lg:col-span-6 xl:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-emerald-400" />
                  Live Knockout Bracket Tree
                </h2>
                <p className="text-[11px] text-slate-400">
                  Reflects Round 1 swaps and BYE advancements in real-time.
                </p>
              </div>

              <span className="text-[10px] font-mono font-bold text-slate-400 px-2 py-0.5 rounded bg-slate-900 border border-slate-800">
                {bracket?.rounds?.length || 4} Rounds
              </span>
            </div>

            {/* Bracket Scroll Container */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 overflow-x-auto shadow-2xl">
              <div className="flex gap-6 sm:gap-8 min-w-[720px] pb-4">
                {bracket?.rounds?.map((round, rIdx) => (
                  <div key={round.round_number} className="flex-1 flex flex-col min-w-[190px]">
                    {/* Round Header */}
                    <div className="text-center pb-3 mb-3 border-b border-slate-800">
                      <div className="text-[11px] font-black uppercase tracking-wider text-emerald-400">
                        {round.round_name}
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium">
                        {round.matches.length} {round.matches.length === 1 ? 'Match' : 'Matches'}
                      </div>
                    </div>

                    {/* Round Matches Column */}
                    <div className="flex-1 flex flex-col justify-around gap-4">
                      {round.matches.map((m) => {
                        const isA_winner = m.winner_entry_id && m.winner_entry_id === m.slot_a_entry_id;
                        const isB_winner = m.winner_entry_id && m.winner_entry_id === m.slot_b_entry_id;

                        return (
                          <div
                            key={m.id}
                            className={`rounded-xl border transition p-2.5 bg-slate-950/80 shadow-md ${
                              m.is_bye
                                ? 'border-slate-800/70'
                                : 'border-slate-800 hover:border-emerald-500/50'
                            }`}
                          >
                            {/* Match Header: Court & Number */}
                            <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono mb-1.5">
                              <span>M{m.match_number}</span>
                              <span>{m.court_number || `Court ${(m.match_number % 4) + 1}`}</span>
                            </div>

                            {/* Slot A Team */}
                            <div
                              className={`flex items-center justify-between p-1.5 rounded-lg mb-1 transition text-xs ${
                                isA_winner
                                  ? 'bg-emerald-500/20 text-emerald-300 font-bold'
                                  : m.slot_a_entry
                                  ? 'bg-slate-900 text-slate-200'
                                  : 'bg-slate-900/40 text-slate-500'
                              }`}
                            >
                              <div className="truncate max-w-[130px] flex items-center gap-1">
                                {m.slot_a_entry?.seed_rank && (
                                  <span className="text-[9px] px-1 rounded bg-amber-500/20 text-amber-300 font-bold">
                                    #{m.slot_a_entry.seed_rank}
                                  </span>
                                )}
                                <span className="truncate">
                                  {m.slot_a_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                                </span>
                              </div>
                              {isA_winner && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                            </div>

                            {/* Slot B Team */}
                            <div
                              className={`flex items-center justify-between p-1.5 rounded-lg transition text-xs ${
                                isB_winner
                                  ? 'bg-emerald-500/20 text-emerald-300 font-bold'
                                  : m.slot_b_entry
                                  ? 'bg-slate-900 text-slate-200'
                                  : 'bg-slate-900/40 text-slate-500'
                              }`}
                            >
                              <div className="truncate max-w-[130px] flex items-center gap-1">
                                {m.slot_b_entry?.seed_rank && (
                                  <span className="text-[9px] px-1 rounded bg-amber-500/20 text-amber-300 font-bold">
                                    #{m.slot_b_entry.seed_rank}
                                  </span>
                                )}
                                <span className="truncate">
                                  {m.slot_b_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                                </span>
                              </div>
                              {isB_winner && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                            </div>

                            {/* Match Status / Score */}
                            {m.score_text && (
                              <div className="mt-1.5 text-center text-[10px] font-mono font-bold text-amber-400">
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
          </section>
        </div>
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
