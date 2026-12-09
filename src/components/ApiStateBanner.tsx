import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface InlineErrorBannerProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export const InlineErrorBanner: React.FC<InlineErrorBannerProps> = ({
  message,
  onRetry,
  retryLabel = 'Retry',
  className = '',
}) => (
  <div
    role="alert"
    aria-live="assertive"
    className={`rounded-2xl border border-red-500/30 bg-red-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm ${className}`}
  >
    <div className="flex items-start gap-2.5 text-red-600 dark:text-red-300">
      <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-700 dark:text-red-200 font-semibold text-xs transition-colors self-start sm:self-auto"
      >
        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{retryLabel}</span>
      </button>
    )}
  </div>
);

interface LoadingSkeletonGridProps {
  variant?: 'cards' | 'rows';
  count?: number;
  label?: string;
}

export const LoadingSkeletonGrid: React.FC<LoadingSkeletonGridProps> = ({
  variant = 'cards',
  count = 3,
  label = 'Loading data...',
}) => {
  const items = Array.from({ length: count });

  if (variant === 'rows') {
    return (
      <div role="status" aria-busy="true" aria-label={label} className="space-y-3">
        {items.map((_, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl border border-slate-200/60 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.03] animate-pulse flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3 flex-1">
              <div className="w-10 h-10 rounded-xl bg-slate-300/60 dark:bg-white/10" />
              <div className="space-y-2 flex-1 max-w-xs">
                <div className="h-4 w-3/4 rounded bg-slate-300/60 dark:bg-white/10" />
                <div className="h-3 w-1/2 rounded bg-slate-300/40 dark:bg-white/5" />
              </div>
            </div>
            <div className="h-6 w-20 rounded-full bg-slate-300/60 dark:bg-white/10" />
          </div>
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
    >
      {items.map((_, idx) => (
        <div
          key={idx}
          className="p-6 rounded-3xl border border-slate-200/60 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.03] animate-pulse space-y-4 min-h-[240px]"
        >
          <div className="flex items-center justify-between">
            <div className="w-12 h-12 rounded-2xl bg-slate-300/60 dark:bg-white/10" />
            <div className="h-6 w-20 rounded-full bg-slate-300/60 dark:bg-white/10" />
          </div>
          <div className="space-y-2">
            <div className="h-5 w-2/3 rounded bg-slate-300/60 dark:bg-white/10" />
            <div className="h-3.5 w-full rounded bg-slate-300/40 dark:bg-white/5" />
            <div className="h-3.5 w-5/6 rounded bg-slate-300/40 dark:bg-white/5" />
          </div>
          <div className="pt-3 flex items-center justify-between">
            <div className="h-8 w-24 rounded-xl bg-slate-300/50 dark:bg-white/10" />
            <div className="h-8 w-24 rounded-xl bg-slate-300/60 dark:bg-white/10" />
          </div>
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
};
