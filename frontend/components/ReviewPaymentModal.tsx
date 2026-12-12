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
import InlineAlert from '@/components/InlineAlert';
import { formatFriendlyError } from '@/lib/utils';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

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
  'Unclear or cropped payment screenshot',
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
      setError('No category entries linked to this payment.');
      return;
    }
    if (rejectedEntries.length > 0 && !comment.trim()) {
      setError('Add a brief comment explaining why payment is rejected.');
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
          ? `Approved ${approvedEntries.length} entries for ${payment.primary_player_name}.`
          : approvedEntries.length === 0
          ? `Marked ${rejectedEntries.length} entries as Payment Pending.`
          : `Approved ${approvedEntries.length} and marked ${rejectedEntries.length} as Payment Pending.`;

      await onReviewed(summaryText);
      onClose();
    } catch (err: any) {
      setError(formatFriendlyError(err, 'Could not save payment review.'));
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
      await onReviewed(`Approved all entries for ${payment.primary_player_name}.`);
      onClose();
    } catch (err: any) {
      setError(formatFriendlyError(err, 'Could not approve all entries.'));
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
      await onReviewed(`Approved ${approvedEntries.length} selected entries.`);
      onClose();
    } catch (err: any) {
      setError(formatFriendlyError(err, 'Could not approve selected entries.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl">
        <div className="sticky top-0 z-10 px-5 py-4 bg-slate-900/95 backdrop-blur border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">Review Payment</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {payment.primary_player_name} ({payment.primary_phone}) • UTR:{' '}
              <span className="font-mono text-emerald-300 font-semibold">{payment.utr_number}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {error && <InlineAlert variant="error">{error}</InlineAlert>}

          {receiptUrl && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">Payment Receipt</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setZoomReceipt((z) => !z)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
                  >
                    {zoomReceipt ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                    {zoomReceipt ? 'Fit' : 'Zoom'}
                  </button>
                  <a
                    href={receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open
                  </a>
                </div>
              </div>
              <div className="flex justify-center bg-slate-900 rounded-lg p-2 overflow-auto max-h-72">
                {imgError ? (
                  <div className="py-6 px-4 text-center space-y-1 text-xs text-slate-400">
                    <AlertCircle className="w-6 h-6 text-amber-400 mx-auto" />
                    <div className="font-semibold text-slate-300">Receipt unavailable</div>
                    <div className="text-[11px] text-slate-500">Verify using the UTR reference above.</div>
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

          {/* Category Entries */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-300">
                Category Entries ({entries.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleAll('APPROVE')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-300"
                >
                  Select All Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleAll('REJECT')}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold text-rose-300"
                >
                  Select All Reject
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
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-emerald-300 font-bold text-xs">
                          {entry.category_code}
                        </span>
                        <span className="text-sm font-semibold text-white truncate">
                          {entry.category_name}
                        </span>
                        <span className="text-xs font-bold text-amber-300">
                          ₹{Number(entry.entry_fee || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400">
                        {entry.player1_name}
                        {entry.player2_name ? ` & ${entry.player2_name}` : ''}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setDecisions((prev) => ({ ...prev, [entry.id]: 'APPROVE' }))}
                        className={`min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                          choice === 'APPROVE'
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold'
                            : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecisions((prev) => ({ ...prev, [entry.id]: 'REJECT' }))}
                        className={`min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                          choice === 'REJECT'
                            ? 'bg-rose-500 text-white border-rose-400 font-bold'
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

          {/* Summary Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Expected</div>
              <div className="mt-0.5 text-sm sm:text-base font-bold text-white flex items-center gap-1">
                <IndianRupee className="w-3.5 h-3.5 text-slate-400" />
                {Number(payment.expected_amount || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3">
              <div className="text-[11px] text-emerald-300">Approved</div>
              <div className="mt-0.5 text-sm sm:text-base font-bold text-emerald-300">
                ₹{approvedTotal.toLocaleString('en-IN')} ({approvedEntries.length})
              </div>
            </div>
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3">
              <div className="text-[11px] text-rose-300">Pending Retry</div>
              <div className="mt-0.5 text-sm sm:text-base font-bold text-rose-300">
                ₹{rejectedTotal.toLocaleString('en-IN')} ({rejectedEntries.length})
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-300">
              Organizer Comment {rejectedEntries.length > 0 ? '(Required)' : '(Optional)'}
            </label>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="e.g., Received partial amount — remaining category fee pending"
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
            <InlineAlert variant="warning">
              Rejected entries stay active as <strong>Payment Pending</strong> so the player can submit a new UTR.
            </InlineAlert>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
            <div className="flex items-center gap-2">
              {approvedEntries.length > 0 && rejectedEntries.length > 0 && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleApproveSelectedNow}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-xs font-semibold disabled:opacity-60"
                >
                  Approve Selected ({approvedEntries.length})
                </button>
              )}
              <button
                type="button"
                disabled={submitting}
                onClick={handleApproveAllNow}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold disabled:opacity-60"
              >
                Approve All
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold disabled:opacity-60"
              >
                {submitting ? 'Saving...' : 'Save Review'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
