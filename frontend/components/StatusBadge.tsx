'use client';

import React from 'react';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Trophy,
  Radio,
  ShieldAlert,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type BadgeTone = 'emerald' | 'amber' | 'rose' | 'sky' | 'slate' | 'cyan';

const TONE_CLASSES: Record<BadgeTone, string> = {
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  sky: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  slate: 'bg-slate-800/80 text-slate-300 border-slate-700',
};

interface StatusBadgeProps {
  tone?: BadgeTone;
  label: string;
  icon?: React.ReactNode;
  className?: string;
}

export function StatusBadge({ tone = 'slate', label, icon, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap leading-tight',
        TONE_CLASSES[tone],
        className
      )}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
}

export function TournamentStatusBadge({ status }: { status: string }) {
  if (status === 'OPEN') {
    return (
      <StatusBadge
        tone="emerald"
        label="Registration Open"
        icon={<span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
      />
    );
  }
  if (status === 'DRAWS_LIVE') {
    return (
      <StatusBadge
        tone="rose"
        label="Draws Live"
        icon={<Radio className="w-3 h-3 text-rose-400" />}
      />
    );
  }
  if (status === 'COMPLETED') {
    return (
      <StatusBadge
        tone="amber"
        label="Completed"
        icon={<Trophy className="w-3 h-3 text-amber-400" />}
      />
    );
  }
  return <StatusBadge tone="slate" label={status ? status.replace(/_/g, ' ') : 'Draft'} />;
}

export function EntryPaymentStatusBadge({
  status,
  rejectionComment,
  reviewLabel = 'Payment Done (Under Review)',
}: {
  status?: string | null;
  rejectionComment?: string | null;
  reviewLabel?: string;
}) {
  if (status === 'APPROVED') {
    return (
      <StatusBadge
        tone="emerald"
        label="Payment Accepted"
        icon={<CheckCircle2 className="w-3 h-3" />}
      />
    );
  }
  if (status === 'PAYMENT_PENDING') {
    if (rejectionComment && rejectionComment.trim()) {
      return (
        <StatusBadge
          tone="rose"
          label="Payment Rejected — Action Needed"
          icon={<ShieldAlert className="w-3 h-3" />}
        />
      );
    }
    return (
      <StatusBadge
        tone="amber"
        label="Payment Pending (Pay Later)"
        icon={<Clock className="w-3 h-3" />}
      />
    );
  }
  return (
    <StatusBadge
      tone="sky"
      label={reviewLabel}
      icon={<Clock className="w-3 h-3" />}
    />
  );
}

export function PaymentVerificationBadge({ status }: { status: string }) {
  if (status === 'APPROVED') {
    return (
      <StatusBadge
        tone="emerald"
        label="Approved"
        icon={<CheckCircle2 className="w-3 h-3" />}
      />
    );
  }
  if (status === 'REJECTED') {
    return (
      <StatusBadge
        tone="rose"
        label="Rejected"
        icon={<AlertCircle className="w-3 h-3" />}
      />
    );
  }
  if (status === 'PARTIALLY_APPROVED') {
    return (
      <StatusBadge
        tone="cyan"
        label="Partially Approved"
        icon={<Clock className="w-3 h-3" />}
      />
    );
  }
  return (
    <StatusBadge
      tone="amber"
      label="Pending Review"
      icon={<Clock className="w-3 h-3" />}
    />
  );
}

export function MatchStatusBadge({
  status,
  courtNumber,
  isBye,
}: {
  status?: string | null;
  courtNumber?: string | null;
  isBye?: boolean;
}) {
  if (isBye || status === 'BYE') {
    return <StatusBadge tone="slate" label="BYE" />;
  }
  if (status === 'ON_COURT') {
    return (
      <StatusBadge
        tone="rose"
        label={courtNumber ? `On ${courtNumber}` : 'On Court'}
        icon={<Radio className="w-3 h-3 text-rose-400" />}
      />
    );
  }
  if (status === 'COMPLETED') {
    return (
      <StatusBadge
        tone="emerald"
        label="Completed"
        icon={<CheckCircle2 className="w-3 h-3" />}
      />
    );
  }
  return (
    <StatusBadge
      tone="slate"
      label={courtNumber || 'Scheduled'}
      icon={<Clock className="w-3 h-3 text-slate-400" />}
    />
  );
}

export function PartnerStatusBadge({ confirmed }: { confirmed?: boolean }) {
  if (confirmed === false) {
    return (
      <StatusBadge
        tone="amber"
        label="Unconfirmed Partner"
        icon={<UserPlus className="w-3 h-3" />}
      />
    );
  }
  return (
    <StatusBadge
      tone="emerald"
      label="Partner Confirmed"
      icon={<UserCheck className="w-3 h-3" />}
    />
  );
}

export function EntryStatusBadge({ status }: { status?: string | null }) {
  if (status === 'CONFIRMED') {
    return <StatusBadge tone="emerald" label="Confirmed" />;
  }
  if (status === 'CANCELLED') {
    return <StatusBadge tone="rose" label="Cancelled" />;
  }
  if (status === 'REGISTERED') {
    return <StatusBadge tone="sky" label="Registered" />;
  }
  return <StatusBadge tone="amber" label={status || 'Pending'} />;
}
