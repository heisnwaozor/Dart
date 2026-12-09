/**
 * Server-Sent Events (SSE) broadcaster for real-time vote count and leaderboard updates.
 */

export function formatSseEvent(eventName, payload, id) {
  const lines = [];
  if (id !== undefined && id !== null) {
    lines.push(`id: ${id}`);
  }
  lines.push(`event: ${eventName}`);
  lines.push(`data: ${JSON.stringify(payload)}`);
  return `${lines.join('\n')}\n\n`;
}

export class VoteEventBus {
  constructor() {
    this.subscribers = new Set();
    this.sequence = 0;
  }

  subscribe(res) {
    if (typeof res.writeHead === 'function') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });
    }
    this.subscribers.add(res);
    this.safeWrite(
      res,
      formatSseEvent('connected', { status: 'subscribed', subscribers: this.subscribers.size })
    );

    const unsubscribe = () => {
      this.subscribers.delete(res);
    };
    if (typeof res.on === 'function') {
      res.on('close', unsubscribe);
    }
    return unsubscribe;
  }

  broadcastVoteUpdate(payload) {
    this.sequence += 1;
    const frame = formatSseEvent(
      'vote_updated',
      {
        ...payload,
        emittedAt: new Date().toISOString(),
      },
      this.sequence
    );

    let delivered = 0;
    for (const res of [...this.subscribers]) {
      if (this.safeWrite(res, frame)) {
        delivered += 1;
      } else {
        this.subscribers.delete(res);
      }
    }
    return { sequence: this.sequence, delivered };
  }

  safeWrite(res, chunk) {
    try {
      if (res.writableEnded || res.destroyed) return false;
      res.write(chunk);
      return true;
    } catch {
      return false;
    }
  }

  getSubscriberCount() {
    return this.subscribers.size;
  }
}

export const voteEventBus = new VoteEventBus();
