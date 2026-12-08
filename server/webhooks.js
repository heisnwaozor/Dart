import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

export const DEFAULT_MILESTONE_THRESHOLDS = [10, 25, 50, 100];

/**
 * Computes an HMAC-SHA256 signature header (`t=<ts>,v1=<hex>`) for outbound webhooks.
 */
export function signWebhookPayload(payloadString, secret, timestamp = Date.now()) {
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${payloadString}`)
    .digest('hex');
  return {
    timestamp,
    signature: sig,
    header: `t=${timestamp},v1=${sig}`,
  };
}

/**
 * Verifies an `X-Dart-Signature` header against the raw request body and shared secret.
 */
export function verifyWebhookSignature(payloadString, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;
  const parts = Object.fromEntries(
    String(signatureHeader)
      .split(',')
      .map((entry) => entry.trim().split('=')),
  );
  if (!parts.t || !parts.v1) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${parts.t}.${payloadString}`)
    .digest('hex');

  try {
    return crypto.timingSafeEqual(Buffer.from(parts.v1, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

function parseThresholds(raw) {
  if (!raw) return [...DEFAULT_MILESTONE_THRESHOLDS];
  const parsed = String(raw)
    .split(',')
    .map((v) => Number.parseInt(v.trim(), 10))
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b);
  return parsed.length > 0 ? parsed : [...DEFAULT_MILESTONE_THRESHOLDS];
}

/**
 * Evaluates vote milestones and #1 rank changes, emitting internal events and
 * dispatching signed outbound webhooks asynchronously without blocking voting latency.
 */
export class MilestoneWebhookDispatcher extends EventEmitter {
  constructor(options = {}) {
    super();
    this.webhookUrl = options.webhookUrl ?? process.env.MILESTONE_WEBHOOK_URL ?? '';
    this.webhookSecret = options.webhookSecret ?? process.env.MILESTONE_WEBHOOK_SECRET ?? 'dart-webhook-secret';
    this.thresholds = Array.isArray(options.thresholds)
      ? [...options.thresholds].sort((a, b) => a - b)
      : parseThresholds(process.env.MILESTONE_VOTE_THRESHOLDS);
    this.timeoutMs = options.timeoutMs ?? 5000;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.deliveredKeys = new Set();
    this.currentLeaderId = null;
  }

  /**
   * Determines which milestone events should fire after a vote is cast.
   */
  evaluateEvents({ project, projects = [], previousVotesCount }) {
    const events = [];
    const currentVotes = Number(project.publicVotesCount ?? project.public_votes_count ?? 0);
    const prevVotes = typeof previousVotesCount === 'number' ? previousVotesCount : Math.max(0, currentVotes - 1);

    for (const threshold of this.thresholds) {
      const key = `threshold:${project.id}:${threshold}`;
      if (prevVotes < threshold && currentVotes >= threshold && !this.deliveredKeys.has(key)) {
        this.deliveredKeys.add(key);
        events.push({
          event: 'project.vote_milestone',
          projectId: project.id,
          projectName: project.name,
          threshold,
          votesCount: currentVotes,
          occurredAt: new Date().toISOString(),
        });
      }
    }

    if (Array.isArray(projects) && projects.length > 0) {
      const sorted = [...projects].sort(
        (a, b) =>
          Number(b.publicVotesCount ?? b.public_votes_count ?? 0) -
          Number(a.publicVotesCount ?? a.public_votes_count ?? 0),
      );
      const leader = sorted[0];
      const leaderVotes = Number(leader.publicVotesCount ?? leader.public_votes_count ?? 0);
      if (leader && leader.id === project.id && leaderVotes > 0 && this.currentLeaderId !== leader.id) {
        const previousLeaderId = this.currentLeaderId;
        this.currentLeaderId = leader.id;
        events.push({
          event: 'project.rank_one_claimed',
          projectId: leader.id,
          projectName: leader.name,
          votesCount: leaderVotes,
          previousLeaderId,
          occurredAt: new Date().toISOString(),
        });
      }
    }

    return events;
  }

  async sendEvent(payload) {
    this.emit(payload.event, payload);
    this.emit('milestone', payload);

    if (!this.webhookUrl || typeof this.fetchImpl !== 'function') {
      return { delivered: false, skipped: true, event: payload.event };
    }

    const body = JSON.stringify(payload);
    const signed = signWebhookPayload(body, this.webhookSecret);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(this.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Dart-Event': payload.event,
          'X-Dart-Signature': signed.header,
        },
        body,
        signal: controller.signal,
      });

      return {
        delivered: response.ok,
        status: response.status,
        event: payload.event,
        signatureHeader: signed.header,
      };
    } catch (err) {
      return {
        delivered: false,
        error: err instanceof Error ? err.message : String(err),
        event: payload.event,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Non-blocking fire-and-forget hook invoked after a vote is persisted.
   */
  notifyVoteCastAsync(context) {
    const events = this.evaluateEvents(context);
    if (events.length === 0) return [];

    setImmediate(() => {
      for (const ev of events) {
        void this.sendEvent(ev);
      }
    });
    return events;
  }
}

export const defaultMilestoneDispatcher = new MilestoneWebhookDispatcher();
