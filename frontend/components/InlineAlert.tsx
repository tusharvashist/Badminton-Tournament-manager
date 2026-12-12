'use client';

import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AlertVariant = 'error' | 'success' | 'warning' | 'info';

const VARIANT_STYLES: Record<AlertVariant, string> = {
  error: 'bg-rose-500/10 border-rose-500/30 text-rose-200',
  success: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200',
  warning: 'bg-amber-500/10 border-amber-500/30 text-amber-200',
  info: 'bg-sky-500/10 border-sky-500/30 text-sky-200',
};

const VARIANT_ICONS: Record<AlertVariant, React.ReactNode> = {
  error: <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />,
  success: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />,
  warning: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
  info: <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />,
};

interface InlineAlertProps {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

export default function InlineAlert({
  variant = 'info',
  title,
  children,
  onDismiss,
  className,
}: InlineAlertProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : undefined}
      className={cn(
        'rounded-xl border px-3.5 py-2.5 text-xs flex items-start justify-between gap-2.5',
        VARIANT_STYLES[variant],
        className
      )}
    >
      <div className="flex items-start gap-2 min-w-0">
        {VARIANT_ICONS[variant]}
        <div className="min-w-0 leading-relaxed">
          {title && <span className="font-bold mr-1">{title}:</span>}
          {children}
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="text-current opacity-70 hover:opacity-100 p-0.5 shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
