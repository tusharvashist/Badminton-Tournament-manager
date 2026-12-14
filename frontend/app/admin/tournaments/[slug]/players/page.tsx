'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  IndianRupee,
  RefreshCw,
  Search,
  Trophy,
  Users,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AdminPlayersRosterEntry,
  AdminPlayersRosterResponse,
  bulkApproveEntries,
  fetchAdminPlayersRoster,
  reviewPayment,
} from '@/lib/api';
import { EntryPaymentStatusBadge, PartnerStatusBadge } from '@/components/StatusBadge';
import InlineAlert from '@/components/InlineAlert';
import LoadingState from '@/components/LoadingState';
import { formatFriendlyError } from '@/lib/utils';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

function resolveMediaUrl(url?: string | null): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

export default function AdminPlayersRosterPage() {
  const params = useParams();
  const slug =
    (typeof params?.slug === 'string'
      ? params.slug
      : Array.isArray(params?.slug)
      ? params.slug[0]
      : '') || '';

  const [data, setData] = useState<AdminPlayersRosterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [receiptModal, setReceiptModal] = useState<{
    url: string;
    playerName: string;
    utr: string;
  } | null>(null);
  const [receiptZoomed, setReceiptZoomed] = useState(false);
  const [receiptLoadError, setReceiptLoadError] = useState(false);

  const [rejectModalEntry, setRejectModalEntry] = useState<AdminPlayersRosterEntry | null>(null);
  const [rejectComment, setRejectComment] = useState('');

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadRoster = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const token =
        typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') || undefined : undefined;
      const res = await fetchAdminPlayersRoster(
        slug,
        {
          category_id: categoryFilter || undefined,
          payment_status: statusFilter,
          search: searchQuery.trim() || undefined,
        },
        token
      );
      setData(res);
    } catch (err: any) {
      setError(formatFriendlyError(err, 'Could not load players roster.'));
    } finally {
      setLoading(false);
    }
  }, [slug, categoryFilter, statusFilter, searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadRoster();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadRoster]);

  const handleQuickApprove = async (entry: AdminPlayersRosterEntry) => {
    if (!entry.payment_id) {
      showToast('error', 'No payment submission linked to this entry.');
      return;
    }
    setActionBusyId(entry.entry_id);
    try {
      await reviewPayment(entry.payment_id, {
        approved_entry_ids: [entry.entry_id],
        rejected_entry_ids: [],
        comment: null,
      });
      showToast('success', `Accepted payment for ${entry.player1_name} (${entry.category_code}).`);
      await loadRoster();
    } catch (err: any) {
      showToast('error', err?.message || 'Could not approve payment.');
    } finally {
      setActionBusyId(null);
    }
  };

  const nonApprovedEntries = useMemo(
    () => (data?.entries || []).filter((e) => e.payment_status !== 'APPROVED' && Boolean(e.payment_id)),
    [data]
  );

  const toggleSelectEntry = (entryId: string) => {
    setSelectedEntryIds((prev) =>
      prev.includes(entryId) ? prev.filter((id) => id !== entryId) : [...prev, entryId]
    );
  };

  const handleBulkApproveSelected = async (idsToApprove: string[]) => {
    if (idsToApprove.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await bulkApproveEntries(idsToApprove);
      showToast('success', `Approved ${res.approved_count} entries.`);
      setSelectedEntryIds([]);
      await loadRoster();
    } catch (err: any) {
      showToast('error', err?.message || 'Bulk approval failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalEntry?.payment_id) return;
    setActionBusyId(rejectModalEntry.entry_id);
    try {
      await reviewPayment(rejectModalEntry.payment_id, {
        approved_entry_ids: [],
        rejected_entry_ids: [rejectModalEntry.entry_id],
        comment: rejectComment.trim() || 'Payment incomplete / rejected by organizer',
      });
      showToast(
        'success',
        `Marked ${rejectModalEntry.category_code} as Payment Pending for ${rejectModalEntry.player1_name}.`
      );
      setRejectModalEntry(null);
      setRejectComment('');
      await loadRoster();
    } catch (err: any) {
      showToast('error', err?.message || 'Could not update entry payment.');
    } finally {
      setActionBusyId(null);
    }
  };

  const summary = useMemo(
    () =>
      data?.summary || {
        total_unique_players: 0,
        total_entries: 0,
        filtered_entries: 0,
        total_collected_fees: 0,
        total_pending_fees: 0,
        approved_entries_count: 0,
        payment_done_entries_count: 0,
        payment_pending_entries_count: 0,
      },
    [data]
  );

  const openReceipt = (entry: AdminPlayersRosterEntry) => {
    setReceiptZoomed(false);
    setReceiptLoadError(false);
    setReceiptModal({
      url: resolveMediaUrl(entry.screenshot_url),
      playerName: entry.player1_name,
      utr: entry.utr_number || '',
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div className="space-y-1 min-w-0">
            <Link
              href={`/admin/tournaments/${slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Console
            </Link>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white truncate">
              Players &amp; Fees Roster — {data?.tournament?.title || slug}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/t/${slug}`}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 transition"
            >
              Storefront
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={loadRoster}
              disabled={loading}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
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

        {/* Summary Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Players</span>
              <Users className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-white">
              {summary.total_unique_players}
            </div>
          </div>

          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Entries</span>
              <Trophy className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-white">
              {summary.total_entries}
              <span className="text-xs font-normal text-slate-400 ml-1.5">
                ({summary.filtered_entries} shown)
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-900/80 border border-emerald-500/25 p-4">
            <div className="flex items-center justify-between text-xs text-emerald-300">
              <span>Collected</span>
              <IndianRupee className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-emerald-300">
              ₹{summary.total_collected_fees.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {summary.approved_entries_count} approved
            </div>
          </div>

          <div className="rounded-2xl bg-slate-900/80 border border-amber-500/25 p-4">
            <div className="flex items-center justify-between text-xs text-amber-300">
              <span>Pending / Unpaid Dues</span>
              <AlertCircle className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-amber-300">
              ₹{summary.total_pending_fees.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {summary.payment_done_entries_count} verify UTR •{' '}
              {summary.unpaid_pay_later_count ?? 0} pay later •{' '}
              {summary.rejected_entries_count ?? 0} rejected
            </div>
          </div>
        </section>

        {/* Filter Bar */}
        <section className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex gap-2.5">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-semibold text-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="">All Categories</option>
              {(data?.categories || []).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.code} — {cat.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by payment status"
              className="min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-semibold text-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="ALL">All Payment Statuses</option>
              <option value="APPROVED">Payment Accepted</option>
              <option value="PAYMENT_DONE">Paid — Verify UTR</option>
              <option value="PAY_LATER">Payment Pending (Pay Later)</option>
              <option value="REJECTED">Payment Rejected — Action Needed</option>
              <option value="PAYMENT_PENDING">All Unpaid / Rejected</option>
            </select>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, or UTR..."
              className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </section>

        {/* Bulk Action Bar */}
        {(selectedEntryIds.length > 0 || nonApprovedEntries.length > 0) && (
          <section className="rounded-2xl bg-slate-900/90 border border-emerald-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              {selectedEntryIds.length > 0 ? (
                <span>
                  <strong className="text-emerald-300">{selectedEntryIds.length}</strong> selected
                </span>
              ) : (
                <span>
                  <strong className="text-amber-300">{nonApprovedEntries.length}</strong> entries awaiting approval
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedEntryIds.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkApproveSelected(selectedEntryIds)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve Selected ({selectedEntryIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEntryIds([])}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300"
                  >
                    Clear
                  </button>
                </>
              )}
              {nonApprovedEntries.length > 0 && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => handleBulkApproveSelected(nonApprovedEntries.map((e) => e.entry_id))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold transition disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve All ({nonApprovedEntries.length})
                </button>
              )}
            </div>
          </section>
        )}

        {/* Roster List / Table */}
        <section className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
          {error ? (
            <div className="p-8 text-center space-y-3">
              <InlineAlert variant="error" className="max-w-md mx-auto">
                {error}
              </InlineAlert>
              <button
                type="button"
                onClick={loadRoster}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
              >
                Retry
              </button>
            </div>
          ) : loading && !data ? (
            <LoadingState label="Loading tournament roster..." />
          ) : (data?.entries?.length || 0) === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <Users className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="text-sm font-bold text-slate-300">No entries match your filters</div>
              <p className="text-xs text-slate-500">Adjust category, payment status, or search text.</p>
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-slate-800">
                {data?.entries.map((entry) => {
                  const isDoubles =
                    entry.event_type === 'DOUBLES' || entry.event_type === 'MIXED_DOUBLES';
                  const isBusy = actionBusyId === entry.entry_id;
                  return (
                    <div key={entry.entry_id} className="p-4 space-y-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {entry.payment_status !== 'APPROVED' && entry.payment_id ? (
                            <input
                              type="checkbox"
                              aria-label={`Select ${entry.player1_name} ${entry.category_code}`}
                              checked={selectedEntryIds.includes(entry.entry_id)}
                              onChange={() => toggleSelectEntry(entry.entry_id)}
                              className="mt-1 h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500"
                            />
                          ) : entry.payment_status === 'APPROVED' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500/70 mt-1 shrink-0" />
                          ) : (
                            <span className="w-4 h-4 mt-1 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">{entry.player1_name}</div>
                            <div className="text-slate-400 font-mono">{entry.player1_phone}</div>
                          </div>
                        </div>
                        <span className="font-bold text-white shrink-0">
                          ₹{entry.entry_fee.toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-emerald-300 font-bold">
                          {entry.category_code}
                        </span>
                        <EntryPaymentStatusBadge
                          status={entry.payment_status}
                          rejectionComment={entry.rejection_comment}
                          reviewLabel="Paid — Verify UTR"
                        />
                        {isDoubles && <PartnerStatusBadge confirmed={entry.partner_confirmed} />}
                      </div>

                      {isDoubles && (
                        <div className="text-slate-300">
                          Partner: <strong>{entry.player2_name || 'TBA'}</strong>
                          {entry.player2_phone ? ` (${entry.player2_phone})` : ''}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400">
                        <span className="font-mono">UTR: {entry.utr_number || '—'}</span>
                        {entry.screenshot_url && (
                          <button
                            type="button"
                            onClick={() => openReceipt(entry)}
                            className="inline-flex items-center gap-1 text-cyan-300 font-semibold hover:underline"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View Receipt
                          </button>
                        )}
                      </div>

                      {entry.rejection_comment && (
                        <InlineAlert variant="error">{entry.rejection_comment}</InlineAlert>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        {entry.payment_status !== 'APPROVED' && entry.payment_id && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickApprove(entry)}
                            className="min-h-[44px] flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition disabled:opacity-50"
                          >
                            Approve
                          </button>
                        )}
                        {entry.payment_status === 'PAYMENT_PENDING' && !entry.payment_id && (
                          <span className="text-[11px] text-amber-300/90 font-medium">
                            Awaiting player UPI payment
                          </span>
                        )}
                        {entry.payment_status !== 'PAYMENT_PENDING' && entry.payment_id && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectModalEntry(entry);
                              setRejectComment(entry.rejection_comment || '');
                            }}
                            className="min-h-[44px] flex-1 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold transition disabled:opacity-50"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-3 px-3 w-10">
                        <input
                          type="checkbox"
                          aria-label="Select all non-approved entries"
                          checked={
                            nonApprovedEntries.length > 0 &&
                            nonApprovedEntries.every((e) => selectedEntryIds.includes(e.entry_id))
                          }
                          onChange={(e) =>
                            setSelectedEntryIds(
                              e.target.checked ? nonApprovedEntries.map((x) => x.entry_id) : []
                            )
                          }
                          className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500"
                        />
                      </th>
                      <th className="py-3 px-4">Player</th>
                      <th className="py-3 px-4">Partner</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Fee</th>
                      <th className="py-3 px-4">UTR &amp; Receipt</th>
                      <th className="py-3 px-4">Payment Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-xs">
                    {data?.entries.map((entry) => {
                      const isDoubles =
                        entry.event_type === 'DOUBLES' || entry.event_type === 'MIXED_DOUBLES';
                      const isBusy = actionBusyId === entry.entry_id;
                      return (
                        <tr key={entry.entry_id} className="hover:bg-slate-800/30 transition">
                          <td className="py-3.5 px-3 align-top">
                            {entry.payment_status !== 'APPROVED' && entry.payment_id ? (
                              <input
                                type="checkbox"
                                aria-label={`Select ${entry.player1_name} ${entry.category_code}`}
                                checked={selectedEntryIds.includes(entry.entry_id)}
                                onChange={() => toggleSelectEntry(entry.entry_id)}
                                className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500 mt-0.5"
                              />
                            ) : entry.payment_status === 'APPROVED' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500/60 mt-0.5" />
                            ) : null}
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <div className="font-bold text-white">{entry.player1_name}</div>
                            <div className="text-slate-400 font-mono text-[11px]">
                              {entry.player1_phone}
                            </div>
                            {entry.player1_city && (
                              <div className="text-[11px] text-slate-500">{entry.player1_city}</div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            {isDoubles ? (
                              <div className="space-y-1">
                                <div className="font-semibold text-slate-200">
                                  {entry.player2_name || 'Partner TBA'}
                                </div>
                                <PartnerStatusBadge confirmed={entry.partner_confirmed} />
                              </div>
                            ) : (
                              <span className="text-slate-500">Singles</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <span className="inline-block px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-bold text-[11px] border border-slate-700">
                              {entry.category_code}
                            </span>
                            <div className="mt-1 text-slate-400">{entry.category_name}</div>
                          </td>

                          <td className="py-3.5 px-4 align-top font-bold text-white whitespace-nowrap">
                            ₹{entry.entry_fee.toLocaleString('en-IN')}
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <div className="font-mono text-slate-200">{entry.utr_number || '—'}</div>
                            {entry.screenshot_url && (
                              <button
                                type="button"
                                onClick={() => openReceipt(entry)}
                                className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300 hover:underline"
                              >
                                <Eye className="w-3 h-3" />
                                Receipt
                              </button>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top space-y-1.5">
                            <EntryPaymentStatusBadge
                              status={entry.payment_status}
                              rejectionComment={entry.rejection_comment}
                              reviewLabel="Paid — Verify UTR"
                            />
                            {entry.rejection_comment && (
                              <div className="text-[11px] text-rose-300 max-w-xs">
                                {entry.rejection_comment}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {entry.payment_status !== 'APPROVED' && entry.payment_id && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleQuickApprove(entry)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] transition disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Approve
                                </button>
                              )}
                              {entry.payment_status === 'PAYMENT_PENDING' && !entry.payment_id && (
                                <span className="text-[11px] text-amber-300/90 font-medium">
                                  Awaiting UPI
                                </span>
                              )}
                              {entry.payment_status !== 'PAYMENT_PENDING' && entry.payment_id && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setRejectModalEntry(entry);
                                    setRejectComment(entry.rejection_comment || '');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold text-[11px] transition disabled:opacity-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Reject
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </main>

      {/* Receipt Modal */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700 overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-white">{receiptModal.playerName}</div>
                <div className="text-xs font-mono text-slate-400">UTR: {receiptModal.utr || 'N/A'}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReceiptZoomed((z) => !z)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                >
                  {receiptZoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                  {receiptZoomed ? 'Fit' : 'Zoom'}
                </button>
                <a
                  href={receiptModal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-emerald-300"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open
                </a>
                <button
                  type="button"
                  onClick={() => setReceiptModal(null)}
                  aria-label="Close modal"
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-950 max-h-[75vh] overflow-auto flex items-center justify-center">
              {receiptLoadError ? (
                <div className="py-10 px-6 text-center space-y-1.5 text-xs text-slate-400">
                  <AlertCircle className="w-7 h-7 text-amber-400 mx-auto" />
                  <div className="text-sm font-bold text-slate-200">Receipt image unavailable</div>
                  <p className="text-slate-500">Verify using the UTR reference above.</p>
                </div>
              ) : (
                <img
                  src={receiptModal.url}
                  alt={`Payment receipt for ${receiptModal.playerName}`}
                  onError={() => setReceiptLoadError(true)}
                  className={`rounded-xl border border-slate-800 object-contain transition-transform ${
                    receiptZoomed ? 'scale-150 cursor-zoom-out' : 'max-h-[65vh] cursor-zoom-in'
                  }`}
                  onClick={() => setReceiptZoomed((z) => !z)}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModalEntry && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReject}
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">Mark Payment Pending</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {rejectModalEntry.player1_name} • {rejectModalEntry.category_code} (₹
                  {rejectModalEntry.entry_fee})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalEntry(null)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <InlineAlert variant="warning">
              Entry stays active so the player can resubmit a new UTR from their dashboard.
            </InlineAlert>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-300">
                Reason for Rejection *
              </label>
              <textarea
                rows={3}
                required
                value={rejectComment}
                onChange={(e) => setRejectComment(e.target.value)}
                placeholder="e.g., Partial payment received — fee for this category is due"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setRejectModalEntry(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusyId === rejectModalEntry.entry_id}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold disabled:opacity-50"
              >
                {actionBusyId === rejectModalEntry.entry_id ? 'Saving...' : 'Confirm Rejection'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
