import { useEffect, useRef } from 'react';

export interface RealtimeVoteEvent {
  projectId: string;
  projectName?: string;
  voterWallet?: string;
  emittedAt?: string;
}

interface UseRealtimeVotesOptions {
  enabled?: boolean;
  streamUrl?: string;
  onVoteUpdate: (event: RealtimeVoteEvent) => void;
}

/**
 * Subscribes to the backend SSE vote stream with bounded exponential-backoff reconnects.
 */
export function useRealtimeVotes({
  enabled = true,
  streamUrl = '/api/votes/stream',
  onVoteUpdate,
}: UseRealtimeVotesOptions) {
  const onUpdateRef = useRef(onVoteUpdate);
  onUpdateRef.current = onVoteUpdate;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return;
    }

    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      source = new EventSource(streamUrl);

      source.addEventListener('connected', () => {
        attempt = 0;
      });

      source.addEventListener('vote_updated', (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data) as RealtimeVoteEvent;
          onUpdateRef.current(parsed);
        } catch {
          // Ignore malformed SSE payloads
        }
      });

      source.onerror = () => {
        source?.close();
        source = null;
        if (disposed) return;
        const delayMs = Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5));
        attempt += 1;
        reconnectTimer = setTimeout(connect, delayMs);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [enabled, streamUrl]);
}
