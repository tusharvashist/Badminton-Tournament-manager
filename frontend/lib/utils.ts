import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number | string): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function formatFriendlyError(err: any, fallback = 'Something went wrong. Please try again.'): string {
  const status = typeof err?.status === 'number' ? err.status : undefined;
  const rawDetail =
    typeof err?.detail === 'string' && err.detail.trim()
      ? err.detail.trim()
      : typeof err?.message === 'string' && err.message.trim()
      ? err.message.trim()
      : '';

  if (status === 502 || status === 503 || status === 504) {
    return 'Server is waking up or temporarily busy. Please try again in a few seconds.';
  }

  const lower = rawDetail.toLowerCase();
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('aborted')
  ) {
    return 'Unable to reach the server right now. It may be waking up — please retry in a moment.';
  }

  if (rawDetail) {
    return rawDetail;
  }

  return fallback;
}
