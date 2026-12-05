'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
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

export interface RetryPaymentModalContext {
  tournamentTitle: string;
  tournamentSlug: string;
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

  if (!context) return null;

  const toggleEntry = (entryId: string) => {
    setSelectedIds((prev) =>
      prev.includes(entryId) ? prev.filter((id) => id !== entryId) : [...prev, entryId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      setError('Select at least one pending category to pay for.');
      return;
    }
    const cleanUtr = utrNumber.trim();
    if (cleanUtr.length < 6) {
      setError('Please enter a valid 6-64 character UTR / UPI transaction reference.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await resubmitMultiEntryPayment({
        entry_ids: selectedIds,
        utr_number: cleanUtr,
        upi_id_used: qrData?.upi_id || '',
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
      setError(err?.message || 'Failed to submit payment UTR');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl">
        <div className="sticky top-0 z-10 px-5 py-4 bg-slate-900/95 backdrop-blur border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-white">Retry Payment / Submit New UTR</h3>
            <p className="text-xs text-slate-400 mt-0.5">{context.tournamentTitle}</p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs font-semibold text-rose-300">
              {error}
            </div>
          )}

          {/* Category Checkboxes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300">
                Select Rejected / Pending Categories ({selectedIds.length} selected)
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
                  className="text-emerald-400 hover:underline font-bold"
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
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 text-[10px] font-mono font-bold">
                            {item.category_code}
                          </span>
                          <span className="text-xs font-bold text-white truncate">
                            {item.category_name}
                          </span>
                        </div>
                        <span className="text-xs font-black text-amber-300 shrink-0">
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

          {/* Dynamic Total & UPI QR Code */}
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex flex-col sm:flex-row items-center gap-4">
            <div className="shrink-0 w-28 h-28 rounded-xl bg-white p-1.5 flex items-center justify-center">
              {qrLoading ? (
                <div className="text-[10px] text-slate-600 font-semibold text-center">
                  Generating QR...
                </div>
              ) : qrData?.qr_code_data_uri ? (
                <img
                  src={qrData.qr_code_data_uri}
                  alt="UPI Payment QR Code"
                  className="w-full h-full object-contain"
                />
              ) : (
                <QrCode className="w-10 h-10 text-slate-400" />
              )}
            </div>

            <div className="flex-1 text-center sm:text-left space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pay Exact Amount via UPI
              </div>
              <div className="text-2xl font-black text-emerald-400">
                ₹{totalAmount.toLocaleString('en-IN')}
              </div>
              {qrData?.upi_id && (
                <div className="text-xs font-mono text-slate-300">
                  UPI ID: <span className="text-white font-bold">{qrData.upi_id}</span>
                </div>
              )}
              {qrData?.upi_link && (
                <a
                  href={qrData.upi_link}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-400 hover:underline"
                >
                  Open UPI App <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-300">
              New 12-Digit UTR / UPI Reference Number *
            </label>
            <input
              type="text"
              required
              value={utrNumber}
              onChange={(e) => setUtrNumber(e.target.value)}
              placeholder="e.g., 432198765432"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm font-mono text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-300">
              Upload Fresh Payment Screenshot (Optional)
            </label>
            <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-950 border border-dashed border-slate-700 hover:border-emerald-500/60 px-3.5 py-3 cursor-pointer transition">
              <div className="flex items-center gap-2.5 min-w-0">
                <ImagePlus className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-xs text-slate-300 truncate">
                  {screenshotFile ? screenshotFile.name : 'Choose JPG, PNG, or WEBP receipt'}
                </span>
              </div>
              <span className="text-[11px] font-bold text-emerald-400 shrink-0">Browse</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setScreenshotFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 px-3 py-2 text-[11px] text-sky-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <span>
              Submitting this UTR updates selected categories to{' '}
              <strong>Payment Done (Under Review)</strong> for organizer confirmation.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || selectedIds.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black disabled:opacity-60"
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
