import React, { useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { BackendHealthSnapshot } from '../lib/backendHealth';

interface BackendStatusBannerProps {
  health: BackendHealthSnapshot;
  onRetry: () => Promise<void>;
}

export const BackendStatusBanner: React.FC<BackendStatusBannerProps> = ({
  health,
  onRetry
}) => {
  const [retrying, setRetrying] = useState(false);

  if (health.status !== 'degraded') {
    return null;
  }

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full border-b border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-xs sm:text-sm"
    >
      <div className="motion-container flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div className="flex items-start sm:items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <strong>Read-only degraded mode:</strong>{' '}
            {health.message || 'Backend is temporarily unavailable.'}{' '}
            Cached projects, leaderboard, and audit logs remain browsable; voting and submissions are paused until connectivity is restored.
          </span>
        </div>
        <button
          type="button"
          onClick={handleRetry}
          disabled={retrying}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 font-semibold text-xs transition-colors disabled:opacity-60 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
          {retrying ? 'Checking...' : 'Retry'}
        </button>
      </div>
    </div>
  );
};
