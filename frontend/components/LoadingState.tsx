'use client';

import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

interface LoadingStateProps {
  label?: string;
  wakingHint?: string;
  fullScreen?: boolean;
  className?: string;
}

export default function LoadingState({
  label = 'Loading...',
  wakingHint = 'Waking up server — this can take a few seconds on first load.',
  fullScreen = false,
  className,
}: LoadingStateProps) {
  const [showWaking, setShowWaking] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setShowWaking(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center px-4',
        fullScreen ? 'min-h-[70vh] bg-slate-950 text-white' : 'py-14',
        className
      )}
      role="status"
      aria-live="polite"
    >
      <div className="w-10 h-10 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin mb-3" />
      <p className="text-sm font-medium text-slate-300">{label}</p>
      {showWaking && (
        <p className="text-xs text-slate-400 mt-1.5 max-w-xs leading-relaxed">
          {wakingHint}
        </p>
      )}
    </div>
  );
}
