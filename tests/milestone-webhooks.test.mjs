import test from 'node:test';
import assert from 'node:assert/strict';
import {
  signWebhookPayload,
  verifyWebhookSignature,
  MilestoneWebhookDispatcher,
} from '../server/webhooks.js';

test('signWebhookPayload and verifyWebhookSignature validate HMAC-SHA256 headers', () => {
  const secret = 'test-secret-key';
  const body = JSON.stringify({ event: 'project.vote_milestone', projectId: 'p-1', votesCount: 10 });
  const signed = signWebhookPayload(body, secret, 1733680000000);

  assert.equal(verifyWebhookSignature(body, signed.header, secret), true);
  assert.equal(verifyWebhookSignature(body, signed.header, 'wrong-secret'), false);
  assert.equal(verifyWebhookSignature(`${body} `, signed.header, secret), false);
});

test('MilestoneWebhookDispatcher dispatches signed webhook on vote threshold crossing without duplicates', async () => {
  const calls = [];
  const dispatcher = new MilestoneWebhookDispatcher({
    webhookUrl: 'https://hooks.example.test/dart',
    webhookSecret: 'hook-secret-123',
    thresholds: [5, 10],
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200 };
    },
  });

  const projects = [
    { id: 'p-1', name: 'Alpha', publicVotesCount: 5 },
    { id: 'p-2', name: 'Beta', publicVotesCount: 8 },
  ];

  const events = dispatcher.evaluateEvents({
    project: projects[0],
    projects,
    previousVotesCount: 4,
  });

  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'project.vote_milestone');
  assert.equal(events[0].threshold, 5);

  const delivery = await dispatcher.sendEvent(events[0]);
  assert.equal(delivery.delivered, true);
  assert.equal(calls.length, 1);
  assert.equal(
    verifyWebhookSignature(calls[0].init.body, calls[0].init.headers['X-Dart-Signature'], 'hook-secret-123'),
    true,
  );

  // Re-evaluating same threshold does not fire duplicate alert
  const repeat = dispatcher.evaluateEvents({
    project: projects[0],
    projects,
    previousVotesCount: 4,
  });
  assert.equal(repeat.length, 0);
});

test('MilestoneWebhookDispatcher emits rank_one_claimed when a project overtakes #1', () => {
  const dispatcher = new MilestoneWebhookDispatcher({ thresholds: [50] });

  const first = dispatcher.evaluateEvents({
    project: { id: 'p-1', name: 'Alpha', publicVotesCount: 10 },
    projects: [
      { id: 'p-1', name: 'Alpha', publicVotesCount: 10 },
      { id: 'p-2', name: 'Beta', publicVotesCount: 9 },
    ],
    previousVotesCount: 9,
  });
  assert.equal(first.length, 1);
  assert.equal(first[0].event, 'project.rank_one_claimed');
  assert.equal(first[0].projectId, 'p-1');

  const overtake = dispatcher.evaluateEvents({
    project: { id: 'p-2', name: 'Beta', publicVotesCount: 11 },
    projects: [
      { id: 'p-1', name: 'Alpha', publicVotesCount: 10 },
      { id: 'p-2', name: 'Beta', publicVotesCount: 11 },
    ],
    previousVotesCount: 9,
  });
  assert.equal(overtake.length, 1);
  assert.equal(overtake[0].event, 'project.rank_one_claimed');
  assert.equal(overtake[0].projectId, 'p-2');
  assert.equal(overtake[0].previousLeaderId, 'p-1');
});

test('MilestoneWebhookDispatcher isolates network failures without throwing', async () => {
  const dispatcher = new MilestoneWebhookDispatcher({
    webhookUrl: 'https://unreachable.example.test/hook',
    webhookSecret: 'sec',
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });

  const result = await dispatcher.sendEvent({
    event: 'project.vote_milestone',
    projectId: 'p-1',
    votesCount: 10,
  });

  assert.equal(result.delivered, false);
  assert.ok(result.error.includes('ECONNREFUSED'));
});
