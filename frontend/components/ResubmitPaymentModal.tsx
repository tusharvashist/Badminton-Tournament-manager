'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  ImagePlus,
  QrCode,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  PlayerRegistrationItem,
  fetchTournamentQrCode,
  resubmitMultiEntryPayment,
} from '@/lib/api';
import InlineAlert from '@/components/InlineAlert';
import { formatFriendlyError } from '@/lib/utils';

export interface RetryPaymentModalContext {
  tournamentTitle: string;
  tournamentSlug: string;
  upiIds?: string[];
  pendingEntries: PlayerRegistrationItem[];
  initialSelectedIds: string[];
}

interface ResubmitPaymentModalProps {
  context: RetryPaymentModalContext | null;
  onClose: () => void;
  onSuccess: (updated: {
    entry_ids: string[];
    payment_id: string;
    utr_number: string;
    screenshot_url?: string | null;
  }) => Promise<void> | void;
}

export default function ResubmitPaymentModal({
  context,
  onClose,
  onSuccess,
}: ResubmitPaymentModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [utrNumber, setUtrNumber] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [qrData, setQrData] = useState<{
    upi_id: string;
    upi_link: string;
    qr_code_data_uri: string;
  } | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!context) return;
    setSelectedIds(
      context.initialSelectedIds.length > 0
        ? context.initialSelectedIds
        : context.pendingEntries.map((e) => e.entry_id)
    );
    setUtrNumber('');
    setScreenshotFile(null);
    setError(null);
    setQrData(null);
  }, [context]);

  const selectedEntries = useMemo(() => {
    if (!context) return [];
    const selectedSet = new Set(selectedIds);
    return context.pendingEntries.filter((e) => selectedSet.has(e.entry_id));
  }, [context, selectedIds]);

  const totalAmount = useMemo(
    () => selectedEntries.reduce((acc, e) => acc + Number(e.entry_fee || 0), 0),
    [selectedEntries]
  );

  useEffect(() => {
    if (!context || totalAmount <= 0) {
      setQrData(null);
      return;
    }
    let cancelled = false;
    setQrLoading(true);
    fetchTournamentQrCode(context.tournamentSlug, totalAmount)
      .then((res) => {
        if (!cancelled) {
          setQrData({
            upi_id: res.upi_id,
            upi_link: res.upi_link,
            qr_code_data_uri: res.qr_code_data_uri,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setQrData(null);
      })
      .finally(() => {
        if (!cancelled) setQrLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [context, totalAmount]);

  const hasAnyRejection = useMemo(
    () => context?.pendingEntries.some((e) => Boolean(e.rejection_comment && e.rejection_comment.trim())) ?? false,
    [context]
  );

  const fallbackUpiId = useMemo(() => {
    if (!context) return '';
    return (
      context.upiIds?.[0] ||
      context.pendingEntries.find((e) => e.primary_upi_id)?.primary_upi_id ||
      context.pendingEntries.find((e) => e.tournament_upi_ids && e.tournament_upi_ids.length > 0)
        ?.tournament_upi_ids?.[0] ||
      ''
    );
  }, [context]);

  const effectiveUpiId = qrData?.upi_id || fallbackUpiId;
  const effectiveUpiLink =
    qrData?.upi_link ||
    (effectiveUpiId && totalAmount > 0 && context
      ? `upi://pay?pa=${encodeURIComponent(effectiveUpiId)}&pn=${encodeURIComponent(
          context.tournamentTitle.slice(0, 30)
        )}&am=${totalAmount}&cu=INR&tn=Tournament+Dues`
      : '');
  const effectiveQrSrc =
    qrData?.qr_code_data_uri ||
    (effectiveUpiLink
      ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
          effectiveUpiLink
        )}`
      : '');

  if (!context) return null;

  const toggleEntry = (entryId: string) => {
    setSelectedIds((prev) =>
      prev.includes(entryId) ? prev.filter((id) => id !== entryId) : [...prev, entryId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      setError('Select at least one pending category.');
      return;
    }
    const cleanUtr = utrNumber.trim();
    if (cleanUtr.length < 6) {
      setError('Enter a valid UTR / transaction reference (6+ characters).');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
        const res = await resubmitMultiEntryPayment({
          entry_ids: selectedIds,
          utr_number: cleanUtr,
          upi_id_used: effectiveUpiId,
          screenshotFile,
        });
      await onSuccess({
        entry_ids: res.entry_ids || selectedIds,
        payment_id: res.payment_id,
        utr_number: res.utr_number,
        screenshot_url: res.screenshot_url,
      });
      onClose();
    } catch (err: any) {
      setError(formatFriendlyError(err, 'Could not submit UTR.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl">
        <div className="sticky top-0 z-10 px-5 py-4 bg-slate-900/95 backdrop-blur border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">
              {hasAnyRejection ? 'Retry Payment / Submit New UTR' : 'Pay Dues / Submit UTR'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{context.tournamentTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-400 hover:text-white p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && <InlineAlert variant="error">{error}</InlineAlert>}

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-300">
                Categories to pay ({selectedIds.length} selected)
              </span>
              {context.pendingEntries.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      selectedIds.length === context.pendingEntries.length
                        ? []
                        : context.pendingEntries.map((e) => e.entry_id)
                    )
                  }
                  className="text-emerald-400 hover:underline font-semibold"
                >
                  {selectedIds.length === context.pendingEntries.length ? 'Clear All' : 'Select All'}
                </button>
              )}
            </div>

            <div className="space-y-2">
              {context.pendingEntries.map((item) => {
                const checked = selectedIds.includes(item.entry_id);
                return (
                  <label
                    key={item.entry_id}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                      checked
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEntry(item.entry_id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 text-[11px] font-mono font-bold">
                            {item.category_code}
                          </span>
                          <span className="text-xs font-semibold text-white truncate">
                            {item.category_name}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-amber-300 shrink-0">
                          ₹{Number(item.entry_fee || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      {item.rejection_comment && (
                        <div className="mt-1.5 text-[11px] text-rose-300 flex items-start gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{item.rejection_comment}</span>
                        </div>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex flex-col sm:flex-row items-center gap-4">
            <div className="shrink-0 w-28 h-28 rounded-xl bg-white p-1.5 flex items-center justify-center">
              {qrLoading && !effectiveQrSrc ? (
                <div className="text-[11px] text-slate-600 font-semibold text-center">Loading QR...</div>
              ) : effectiveQrSrc ? (
                <img
                  src={effectiveQrSrc}
                  alt="UPI Payment QR Code"
                  className="w-full h-full object-contain"
                />
              ) : (
                <QrCode className="w-10 h-10 text-slate-400" />
              )}
            </div>

            <div className="flex-1 text-center sm:text-left space-y-1.5">
              <div className="text-xs font-semibold text-slate-400">Amount Payable</div>
              <div className="text-2xl font-extrabold text-emerald-400">
                ₹{totalAmount.toLocaleString('en-IN')}
              </div>
              {effectiveUpiId && (
                <div className="text-xs font-mono text-slate-300">
                  UPI: <span className="text-white font-semibold">{effectiveUpiId}</span>
                </div>
              )}
              {effectiveUpiLink && (
                <a
                  href={effectiveUpiLink}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-xs font-bold text-cyan-300 transition"
                >
                  Open UPI App to Pay <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-300">
              12-Digit UTR / Reference Number *
            </label>
            <input
              type="text"
              required
              value={utrNumber}
              onChange={(e) => setUtrNumber(e.target.value)}
              placeholder="e.g., 432198765432"
              className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm font-mono text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-300">
              Payment Screenshot (Optional)
            </label>
            <label className="min-h-[44px] flex items-center justify-between gap-3 rounded-xl bg-slate-950 border border-dashed border-slate-700 hover:border-emerald-500/60 px-3.5 py-2.5 cursor-pointer transition">
              <div className="flex items-center gap-2.5 min-w-0">
                <ImagePlus className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-xs text-slate-300 truncate">
                  {screenshotFile ? screenshotFile.name : 'Choose JPG, PNG, or WEBP'}
                </span>
              </div>
              <span className="text-xs font-semibold text-emerald-400 shrink-0">Browse</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setScreenshotFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <InlineAlert variant="info">
            Submitted categories move to <strong>Payment Done (Under Review)</strong> for organizer verification.
          </InlineAlert>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || selectedIds.length === 0}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold disabled:opacity-60"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              {submitting
                ? 'Submitting...'
                : `Submit UTR for ${selectedIds.length} ${selectedIds.length === 1 ? 'Category' : 'Categories'}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
