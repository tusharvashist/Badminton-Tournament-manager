'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Trophy,
  ArrowLeft,
  Layers,
  RefreshCw,
  Printer,
  Radio,
  GripVertical,
  ArrowUpDown,
  ExternalLink,
  Check,
  Lock,
} from 'lucide-react';
import {
  fetchAdminDashboard,
  fetchCategoryBracket,
  generateCategoryDraw,
  swapDrawSlots,
  publishCategoryDraw,
  Tournament,
  Category,
  DrawBracketResponse,
  EntryResponse,
} from '@/lib/api';
import PrintableDrawSheet from '@/components/PrintableDrawSheet';
import { StatusBadge } from '@/components/StatusBadge';
import InlineAlert from '@/components/InlineAlert';
import LoadingState from '@/components/LoadingState';
import { formatFriendlyError } from '@/lib/utils';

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
  const [, setSwapping] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  const [draggedSlotIndex, setDraggedSlotIndex] = useState<number | null>(null);
  const [dragOverSlotIndex, setDragOverSlotIndex] = useState<number | null>(null);
  const [manualSwapSource, setManualSwapSource] = useState<number | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const token = typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null;
        if (!token) {
          router.replace(
            `/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}/draws/${categoryId}`)}`
          );
          return;
        }
        setAuthToken(token);

        const adminData = await fetchAdminDashboard(slug, token);
        const tourneyData = adminData.tournament;
        setTournament(tourneyData as any);

        const decodedParam = decodeURIComponent(categoryId);
        const categoriesList = tourneyData.categories || (adminData as any).category_breakdown || [];
        const matchedCat = categoriesList.find(
          (c: any) =>
            String(c.id) === categoryId ||
            String(c.id) === decodedParam ||
            c.code?.toLowerCase() === categoryId.toLowerCase() ||
            c.code?.toLowerCase() === decodedParam.toLowerCase()
        );
        if (matchedCat) setCategory(matchedCat as any);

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
        setIsPublished(bracketData.is_published ?? tourneyData.status === 'DRAWS_LIVE');
        setAccessDenied(false);
      } catch (err: any) {
        if (
          err.status === 401 ||
          err.message?.includes('401') ||
          err.message?.toLowerCase().includes('credentials') ||
          err.message?.toLowerCase().includes('not authenticated')
        ) {
          router.replace(
            `/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}/draws/${categoryId}`)}`
          );
          return;
        }
        if (
          err.status === 403 ||
          err.status === 404 ||
          err.message?.includes('403') ||
          err.message?.includes('404')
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

  const slotRows: SlotRow[] = useMemo(() => {
    if (!bracket || !bracket.rounds || bracket.rounds.length === 0) return [];
    const r1 = bracket.rounds[0];
    const rows: SlotRow[] = [];

    r1.matches.forEach((m, mIdx) => {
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
        courtNumber: m.court_number,
      });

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
        courtNumber: m.court_number,
      });
    });

    return rows;
  }, [bracket]);

  const handleSlotSwap = async (slotA: number, slotB: number) => {
    if (slotA === slotB) return;
    const targetCatId = category?.id ? String(category.id) : decodeURIComponent(categoryId);

    const nameA = slotRows[slotA]?.name || `Slot ${slotA + 1}`;
    const nameB = slotRows[slotB]?.name || `Slot ${slotB + 1}`;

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
      } catch {
        // Ignore optimistic update issues
      }
    }

    try {
      setSwapping(true);
      const updatedBracket = await swapDrawSlots(targetCatId, slotA, slotB, authToken || undefined, slug);
      try {
        const freshBracket = await fetchCategoryBracket(targetCatId, authToken || undefined, slug);
        setBracket(freshBracket);
      } catch {
        setBracket(updatedBracket);
      }

      setToastError(null);
      setToastMessage(`Swapped Slot ${slotA + 1} (${nameA}) with Slot ${slotB + 1} (${nameB}).`);
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err: any) {
      if (previousBracket) setBracket(previousBracket);
      setToastError(formatFriendlyError(err, 'Could not swap slots.'));
      setTimeout(() => setToastError(null), 6000);
    } finally {
      setSwapping(false);
      setDraggedSlotIndex(null);
      setDragOverSlotIndex(null);
      setManualSwapSource(null);
    }
  };

  const handleTogglePublish = async () => {
    const targetCatId = category?.id ? String(category.id) : decodeURIComponent(categoryId);
    const nextState = !isPublished;
    try {
      setPublishing(true);
      await publishCategoryDraw(targetCatId, nextState, authToken || undefined, slug);
      setIsPublished(nextState);
      setToastMessage(nextState ? 'Draws published live.' : 'Draws set to draft.');
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err: any) {
      setToastError(err.message || 'Could not update publish status.');
    } finally {
      setPublishing(false);
    }
  };

  const handleRegenerate = async () => {
    if (!confirm('Reset draw to standard BWF seed positions? Manual swaps will be cleared.')) return;
    const targetCatId = category?.id ? String(category.id) : decodeURIComponent(categoryId);
    try {
      setLoading(true);
      const newBracket = await generateCategoryDraw(targetCatId, authToken || undefined, slug);
      setBracket(newBracket);
      setToastMessage('Draw reset with seed anchors.');
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err: any) {
      setToastError(err.message || 'Could not reset draw.');
    } finally {
      setLoading(false);
    }
  };

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white px-4">
        <div className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-rose-500/30 text-center space-y-3">
          <Lock className="w-8 h-8 text-rose-400 mx-auto" />
          <h1 className="text-lg font-bold text-white">Access Denied</h1>
          <p className="text-xs text-slate-400">
            You do not have permission to edit this draw, or the tournament was not found.
          </p>
          <Link
            href="/admin"
            className="inline-block px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
          >
            Back to My Tournaments
          </Link>
        </div>
      </div>
    );
  }

  if (loading && !bracket) {
    return <LoadingState label="Loading draw editor..." fullScreen />;
  }

  const categoryTitle = category?.name || bracket?.category_name || 'Category Draw';
  const categoryCode = category?.code || bracket?.category_code || 'DRAW';
  const bracketSize = bracket?.bracket_size || slotRows.length || 16;
  const numByes = slotRows.filter((s) => s.isBye).length;
  const numPlayers = slotRows.length - numByes;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 print:min-h-0 print:bg-white print:text-black">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5 print:hidden">
        {/* Top Bar */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                href={`/admin/tournaments/${slug}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-white transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Console
              </Link>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-xs font-bold border border-emerald-500/30">
                {categoryCode}
              </span>
              <StatusBadge
                tone={isPublished ? 'emerald' : 'amber'}
                label={isPublished ? 'Published Live' : 'Draft'}
              />
            </div>
            <h1 className="text-xl font-extrabold text-white truncate">{categoryTitle}</h1>
            <p className="text-xs text-slate-400">
              {bracketSize} Slots • {numPlayers} Players • {numByes} BYEs
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRegenerate}
              className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-200 text-xs font-semibold transition inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
              Reset Draw
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-slate-200 text-xs font-semibold transition inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-400" />
              Print / PDF
            </button>

            <button
              type="button"
              onClick={handleTogglePublish}
              disabled={publishing}
              className={`min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 ${
                isPublished
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              {isPublished ? 'Published' : 'Publish Live'}
            </button>

            <Link
              href={`/t/${slug}/draws?category=${categoryCode}`}
              target="_blank"
              className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/40 text-emerald-400 transition"
              title="Public View"
            >
              <ExternalLink className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {toastMessage && (
          <InlineAlert variant="success" onDismiss={() => setToastMessage(null)}>
            {toastMessage}
          </InlineAlert>
        )}

        {toastError && (
          <InlineAlert variant="error" onDismiss={() => setToastError(null)}>
            {toastError}
          </InlineAlert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Round 1 Slot Table */}
          <section className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <GripVertical className="w-4 h-4 text-emerald-400" />
                  Round 1 Slots
                </h2>
                <p className="text-xs text-slate-400">Drag rows or tap Swap to reorder slots.</p>
              </div>
              {manualSwapSource !== null && (
                <button
                  type="button"
                  onClick={() => setManualSwapSource(null)}
                  className="text-xs text-amber-400 hover:underline font-semibold"
                >
                  Cancel Swap
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
              {/* Mobile Slot Cards */}
              <div className="md:hidden divide-y divide-slate-800">
                {slotRows.map((row) => {
                  const isSelectedForSwap = manualSwapSource === row.slotIndex;
                  const isMatchBoundary = row.slotIndex % 2 === 1;
                  return (
                    <div
                      key={`m-${row.slotIndex}`}
                      className={`p-3.5 flex items-center justify-between gap-3 ${
                        isMatchBoundary ? 'border-b-2 border-slate-700' : ''
                      } ${isSelectedForSwap ? 'bg-amber-500/15' : ''}`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-300">
                            Slot {row.slotNumber}
                          </span>
                          <span className="text-[11px] text-slate-500">M{row.matchNumber}</span>
                          {row.seedRank && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[10px]">
                              Seed #{row.seedRank}
                            </span>
                          )}
                        </div>
                        {row.isBye ? (
                          <div className="text-xs font-semibold text-slate-400">BYE</div>
                        ) : (
                          <div>
                            <div className="text-sm font-bold text-white truncate">{row.name}</div>
                            {row.partnerName && (
                              <div className="text-xs text-slate-400 truncate">+ {row.partnerName}</div>
                            )}
                            <div className="text-[11px] text-slate-500 truncate">
                              {row.clubOrPoolGroup}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="shrink-0">
                        {manualSwapSource === null ? (
                          <button
                            type="button"
                            onClick={() => setManualSwapSource(row.slotIndex)}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <ArrowUpDown className="w-3.5 h-3.5 text-emerald-400" />
                            Swap
                          </button>
                        ) : manualSwapSource === row.slotIndex ? (
                          <button
                            type="button"
                            onClick={() => setManualSwapSource(null)}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold"
                          >
                            Cancel
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSlotSwap(manualSwapSource, row.slotIndex)}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
                          >
                            Swap Here
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-950 text-slate-400 font-bold uppercase border-b border-slate-800 text-[11px]">
                    <tr>
                      <th className="py-2.5 px-3">Slot</th>
                      <th className="py-2.5 px-3">Player / Pair</th>
                      <th className="py-2.5 px-3">Club</th>
                      <th className="py-2.5 px-3 text-right">Swap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {slotRows.map((row) => {
                      const isDragged = draggedSlotIndex === row.slotIndex;
                      const isDragOver = dragOverSlotIndex === row.slotIndex;
                      const isSelectedForSwap = manualSwapSource === row.slotIndex;
                      const isMatchBoundary = row.slotIndex % 2 === 1;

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
                            if (dragOverSlotIndex === row.slotIndex) setDragOverSlotIndex(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (draggedSlotIndex !== null) {
                              handleSlotSwap(draggedSlotIndex, row.slotIndex);
                            }
                          }}
                          className={`cursor-grab active:cursor-grabbing transition ${
                            isMatchBoundary ? 'border-b-2 border-slate-800' : ''
                          } ${
                            isDragged
                              ? 'opacity-40 bg-slate-800/60'
                              : isDragOver
                              ? 'bg-emerald-500/20'
                              : isSelectedForSwap
                              ? 'bg-amber-500/20'
                              : 'hover:bg-slate-800/30'
                          }`}
                        >
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono font-bold text-slate-300">S{row.slotNumber}</span>
                            {row.seedRank && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[10px]">
                                #{row.seedRank}
                              </span>
                            )}
                          </td>

                          <td className="py-2.5 px-3">
                            {row.isBye ? (
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-semibold text-[11px]">
                                BYE
                              </span>
                            ) : (
                              <div>
                                <div className="font-semibold text-white">{row.name}</div>
                                {row.partnerName && (
                                  <div className="text-[11px] text-slate-400">+ {row.partnerName}</div>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-3 text-slate-400 truncate max-w-[110px]">
                            {row.isBye ? '—' : row.clubOrPoolGroup}
                          </td>

                          <td className="py-2.5 px-3 text-right">
                            {manualSwapSource === null ? (
                              <button
                                type="button"
                                onClick={() => setManualSwapSource(row.slotIndex)}
                                title="Swap slot"
                                className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-slate-400 hover:text-emerald-300 transition"
                              >
                                <ArrowUpDown className="w-3.5 h-3.5" />
                              </button>
                            ) : manualSwapSource === row.slotIndex ? (
                              <span className="text-[11px] font-bold text-amber-400">Pick target</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSlotSwap(manualSwapSource, row.slotIndex)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] transition"
                              >
                                Swap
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
          </section>

          {/* Bracket Preview */}
          <section className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-emerald-400" />
                Bracket Preview
              </h2>
              <span className="text-xs text-slate-400">{bracket?.rounds?.length || 0} rounds</span>
            </div>

            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 overflow-x-auto">
              <div className="flex gap-5 min-w-[680px] pb-2">
                {bracket?.rounds?.map((round) => (
                  <div key={round.round_number} className="flex-1 flex flex-col min-w-[185px]">
                    <div className="text-center pb-2.5 mb-3 border-b border-slate-800">
                      <div className="text-xs font-bold uppercase text-emerald-400">
                        {round.round_name}
                      </div>
                    </div>

                    <div className="flex-1 flex flex-col justify-around gap-3.5">
                      {round.matches.map((m) => {
                        const isAWinner =
                          m.winner_entry_id && m.winner_entry_id === m.slot_a_entry_id;
                        const isBWinner =
                          m.winner_entry_id && m.winner_entry_id === m.slot_b_entry_id;

                        return (
                          <div
                            key={m.id}
                            className="rounded-xl border border-slate-800 p-2.5 bg-slate-950/80 space-y-1"
                          >
                            <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                              <span>M{m.match_number}</span>
                              <span>{m.court_number || 'Court TBD'}</span>
                            </div>

                            <div
                              className={`flex items-center justify-between p-1.5 rounded-lg text-xs ${
                                isAWinner
                                  ? 'bg-emerald-500/20 text-emerald-300 font-bold'
                                  : m.slot_a_entry
                                  ? 'bg-slate-900 text-slate-200'
                                  : 'bg-slate-900/40 text-slate-500'
                              }`}
                            >
                              <span className="truncate max-w-[130px]">
                                {m.slot_a_entry?.seed_rank ? `[${m.slot_a_entry.seed_rank}] ` : ''}
                                {m.slot_a_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                              </span>
                              {isAWinner && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                            </div>

                            <div
                              className={`flex items-center justify-between p-1.5 rounded-lg text-xs ${
                                isBWinner
                                  ? 'bg-emerald-500/20 text-emerald-300 font-bold'
                                  : m.slot_b_entry
                                  ? 'bg-slate-900 text-slate-200'
                                  : 'bg-slate-900/40 text-slate-500'
                              }`}
                            >
                              <span className="truncate max-w-[130px]">
                                {m.slot_b_entry?.seed_rank ? `[${m.slot_b_entry.seed_rank}] ` : ''}
                                {m.slot_b_entry?.player1_name || (m.is_bye ? 'BYE' : 'TBD')}
                              </span>
                              {isBWinner && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                            </div>

                            {m.score_text && (
                              <div className="text-center text-[10px] font-mono font-bold text-amber-400">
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

      <PrintableDrawSheet
        tournament={tournament}
        categoryTitle={categoryTitle}
        categoryCode={categoryCode}
        bracket={bracket}
      />
    </div>
  );
}
