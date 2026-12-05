'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  IndianRupee,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AdminPaymentQueueItem, bulkApproveEntries, reviewPayment } from '@/lib/api';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

function resolveMediaUrl(url?: string | null): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

interface ReviewPaymentModalProps {
  payment: AdminPaymentQueueItem | null;
  onClose: () => void;
  onReviewed: (message: string) => Promise<void> | void;
}

const QUICK_REASONS = [
  'Partial payment — fee received only for selected categories',
  'UTR not matching bank statement',
  'Unclear / cropped payment screenshot',
];

export default function ReviewPaymentModal({
  payment,
  onClose,
  onReviewed,
}: ReviewPaymentModalProps) {
  const [decisions, setDecisions] = useState<Record<string, 'APPROVE' | 'REJECT'>>({});
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoomReceipt, setZoomReceipt] = useState(false);
  const [imgError, setImgError] = useState(false);

  const entries = useMemo(() => payment?.entries || [], [payment]);

  useEffect(() => {
    if (!payment) return;
    const init: Record<string, 'APPROVE' | 'REJECT'> = {};
    for (const entry of payment.entries || []) {
      init[entry.id] = entry.payment_status === 'PAYMENT_PENDING' ? 'REJECT' : 'APPROVE';
    }
    setDecisions(init);
    setComment(payment.reviewer_comment || '');
    setError(null);
    setZoomReceipt(false);
    setImgError(false);
  }, [payment]);

  if (!payment) return null;

  const approvedEntries = entries.filter((e) => decisions[e.id] !== 'REJECT');
  const rejectedEntries = entries.filter((e) => decisions[e.id] === 'REJECT');

  const approvedTotal = approvedEntries.reduce((acc, e) => acc + Number(e.entry_fee || 0), 0);
  const rejectedTotal = rejectedEntries.reduce((acc, e) => acc + Number(e.entry_fee || 0), 0);
  const receiptUrl = resolveMediaUrl(payment.screenshot_url);

  const handleToggleAll = (choice: 'APPROVE' | 'REJECT') => {
    const next: Record<string, 'APPROVE' | 'REJECT'> = {};
    for (const e of entries) next[e.id] = choice;
    setDecisions(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (entries.length === 0) {
      setError('No category entries are linked to this payment submission.');
      return;
    }
    if (rejectedEntries.length > 0 && !comment.trim()) {
      setError('Please enter an organizer comment explaining why the rejected category payment is incomplete.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await reviewPayment(payment.id, {
        approved_entry_ids: approvedEntries.map((x) => x.id),
        rejected_entry_ids: rejectedEntries.map((x) => x.id),
        comment: comment.trim() || null,
      });

      const summaryText =
        rejectedEntries.length === 0
          ? `Approved all ${approvedEntries.length} category entries for ${payment.primary_player_name}.`
          : approvedEntries.length === 0
          ? `Marked ${rejectedEntries.length} entries as Payment Pending (registration preserved) with comment.`
          : `Partially approved ${approvedEntries.length} entries and marked ${rejectedEntries.length} as Payment Pending.`;

      await onReviewed(summaryText);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save payment review');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveAllNow = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await reviewPayment(payment.id, {
        approve_all: true,
        approved_entry_ids: [],
        rejected_entry_ids: [],
        comment: null,
      });
      await onReviewed(`Approved all category entries for ${payment.primary_player_name}.`);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to approve all entries');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveSelectedNow = async () => {
    if (approvedEntries.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      await bulkApproveEntries(approvedEntries.map((x) => x.id));
      await onReviewed(`Approved ${approvedEntries.length} selected category entries.`);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to approve selected entries');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl">
        <div className="sticky top-0 z-10 px-6 py-4 bg-slate-900/95 backdrop-blur border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-white">Review Bundled Category Payment</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {payment.primary_player_name} ({payment.primary_phone}) &bull; UTR:{' '}
              <span className="font-mono text-emerald-300 font-bold">{payment.utr_number}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs font-semibold text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Receipt Preview Bar */}
          {receiptUrl && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-300">Uploaded Payment Receipt</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setZoomReceipt((z) => !z)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                  >
                    {zoomReceipt ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                    {zoomReceipt ? 'Shrink' : 'Expand'}
                  </button>
                  <a
                    href={receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Full Tab
                  </a>
                </div>
              </div>
              <div className="flex justify-center bg-slate-900 rounded-lg p-2 overflow-auto max-h-80">
                {imgError ? (
                  <div className="py-8 px-4 text-center space-y-1.5 text-xs text-slate-400">
                    <AlertCircle className="w-6 h-6 text-amber-400 mx-auto" />
                    <div className="font-semibold text-slate-300">Receipt image unavailable in storage</div>
                    <div className="text-[11px] text-slate-500">
                      This receipt URL could not be loaded (file missing or bucket unreachable).
                    </div>
                  </div>
                ) : (
                  <img
                    src={receiptUrl}
                    alt="Payment receipt"
                    onClick={() => setZoomReceipt((z) => !z)}
                    onError={() => setImgError(true)}
                    className={`rounded-lg object-contain cursor-pointer transition-all ${
                      zoomReceipt ? 'max-h-none w-full' : 'max-h-44'
                    }`}
                  />
                )}
              </div>
            </div>
          )}

          {/* Per-Category Entries Checklist */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Bundled Category Entries ({entries.length})
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleAll('APPROVE')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] font-bold text-emerald-300"
                >
                  Approve All
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleAll('REJECT')}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] font-bold text-rose-300"
                >
                  Reject All
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/70 overflow-hidden">
              {entries.map((entry) => {
                const choice = decisions[entry.id] || 'APPROVE';
                return (
                  <div
                    key={entry.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-emerald-300 font-black text-xs">
                          {entry.category_code}
                        </span>
                        <span className="text-sm font-bold text-white truncate">
                          {entry.category_name}
                        </span>
                        <span className="text-xs font-black text-amber-300">
                          ₹{Number(entry.entry_fee || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400">
                        Player: <span className="text-slate-200">{entry.player1_name}</span>
                        {entry.player2_name ? (
                          <>
                            {' '}
                            &amp; <span className="text-slate-200">{entry.player2_name}</span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setDecisions((prev) => ({ ...prev, [entry.id]: 'APPROVE' }))}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                          choice === 'APPROVE'
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
                            : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecisions((prev) => ({ ...prev, [entry.id]: 'REJECT' }))}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                          choice === 'REJECT'
                            ? 'bg-rose-500 text-white border-rose-400 shadow-sm'
                            : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                        }`}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Expected vs Approved Financial Summary */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
              <div className="text-[11px] font-semibold text-slate-400">Expected UTR Total</div>
              <div className="mt-1 text-base font-black text-white flex items-center gap-1">
                <IndianRupee className="w-3.5 h-3.5 text-slate-400" />
                {Number(payment.expected_amount || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3">
              <div className="text-[11px] font-semibold text-emerald-300">Approved Now</div>
              <div className="mt-1 text-base font-black text-emerald-300">
                ₹{approvedTotal.toLocaleString('en-IN')}{' '}
                <span className="text-xs font-semibold">({approvedEntries.length})</span>
              </div>
            </div>
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3">
              <div className="text-[11px] font-semibold text-rose-300">Marked Payment Pending</div>
              <div className="mt-1 text-base font-black text-rose-300">
                ₹{rejectedTotal.toLocaleString('en-IN')}{' '}
                <span className="text-xs font-semibold">({rejectedEntries.length})</span>
              </div>
            </div>
          </div>

          {/* Organizer Comment */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-300">
              Organizer Comment {rejectedEntries.length > 0 ? '(Required for Rejected Categories)' : '(Optional)'}
            </label>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="e.g., Received ₹1000 only — please submit UTR for the remaining category"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            {rejectedEntries.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setComment(reason)}
                    className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 transition"
                  >
                    + {reason}
                  </button>
                ))}
              </div>
            )}
          </div>

          {rejectedEntries.length > 0 && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 text-xs text-amber-200">
              Rejected category entries stay <strong>REGISTERED</strong> (not cancelled/deleted) with status{' '}
              <strong>Payment Pending</strong>, allowing the player to submit a corrected UTR from their dashboard.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
            <div className="flex items-center gap-2">
              {approvedEntries.length > 0 && rejectedEntries.length > 0 && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleApproveSelectedNow}
                  className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-xs font-bold disabled:opacity-60"
                >
                  Approve Selected ({approvedEntries.length})
                </button>
              )}
              <button
                type="button"
                disabled={submitting}
                onClick={handleApproveAllNow}
                className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-black disabled:opacity-60"
              >
                ✓ Approve All
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black disabled:opacity-60"
              >
                {submitting ? 'Saving Review...' : 'Confirm Payment Review'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
