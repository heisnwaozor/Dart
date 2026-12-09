import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { VoteEventBus, formatSseEvent } from '../server/vote-stream.js';

function createMockSseResponse() {
  const emitter = new EventEmitter();
  const chunks = [];
  let statusCode = null;
  let headers = null;

  return Object.assign(emitter, {
    writableEnded: false,
    destroyed: false,
    writeHead(code, hdrs) {
      statusCode = code;
      headers = hdrs;
    },
    write(chunk) {
      chunks.push(String(chunk));
      return true;
    },
    getChunks: () => chunks,
    getStatus: () => statusCode,
    getHeaders: () => headers,
  });
}

test('formatSseEvent emits spec-compliant SSE frame with id, event, and JSON data', () => {
  const frame = formatSseEvent('vote_updated', { projectId: 'proj_1' }, 42);
  assert.equal(frame, 'id: 42\nevent: vote_updated\ndata: {"projectId":"proj_1"}\n\n');
});

test('VoteEventBus broadcasts vote updates to all connected subscribers and cleans up on close', () => {
  const bus = new VoteEventBus();
  const res1 = createMockSseResponse();
  const res2 = createMockSseResponse();

  bus.subscribe(res1);
  bus.subscribe(res2);
  assert.equal(bus.getSubscriberCount(), 2);
  assert.equal(res1.getStatus(), 200);
  assert.equal(res1.getHeaders()['Content-Type'], 'text/event-stream');

  const delivery = bus.broadcastVoteUpdate({ projectId: 'proj_stellar', voterWallet: 'GDQ3Z...' });
  assert.equal(delivery.sequence, 1);
  assert.equal(delivery.delivered, 2);
  assert.match(res1.getChunks()[1], /event: vote_updated/);
  assert.match(res2.getChunks()[1], /"projectId":"proj_stellar"/);

  res1.emit('close');
  assert.equal(bus.getSubscriberCount(), 1);

  const delivery2 = bus.broadcastVoteUpdate({ projectId: 'proj_2' });
  assert.equal(delivery2.delivered, 1);
});

test('VoteEventBus evicts broken sockets cleanly during broadcast', () => {
  const bus = new VoteEventBus();
  const broken = createMockSseResponse();
  bus.subscribe(broken);
  broken.write = () => {
    throw new Error('EPIPE');
  };

  const res = bus.broadcastVoteUpdate({ projectId: 'proj_err' });
  assert.equal(res.delivered, 0);
  assert.equal(bus.getSubscriberCount(), 0);
});
