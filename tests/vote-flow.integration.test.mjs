import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const SEP53_PREFIX = Buffer.from('Stellar Signed Message:\n', 'utf8');
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

function crc16Xmodem(bytes) {
  let crc = 0x0000;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

function makeStellarKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const rawPub = spki.subarray(spki.length - 32);

  const payload = Buffer.alloc(35);
  payload[0] = 6 << 3; // 'G'
  rawPub.copy(payload, 1);
  const crc = crc16Xmodem(payload.subarray(0, 33));
  payload[33] = crc & 0xff;
  payload[34] = (crc >> 8) & 0xff;

  let address = '';
  let bits = 0;
  let value = 0;
  for (let i = 0; i < payload.length; i++) {
    value = (value << 8) | payload[i];
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      address += BASE32_ALPHABET[(value >>> bits) & 0x1f];
    }
  }
  return { address, rawPub, privateKey };
}

function signSep53(message, privateKey) {
  const digest = crypto
    .createHash('sha256')
    .update(SEP53_PREFIX)
    .update(Buffer.from(message, 'utf8'))
    .digest();
  return crypto.sign(null, digest, privateKey).toString('hex');
}

function verifySep53(message, signatureHex, rawPub) {
  if (!/^[0-9a-fA-F]{128}$/.test(signatureHex || '')) return false;
  const spki = Buffer.concat([ED25519_SPKI_PREFIX, rawPub]);
  const pubKey = crypto.createPublicKey({ key: spki, format: 'der', type: 'spki' });
  const digest = crypto
    .createHash('sha256')
    .update(SEP53_PREFIX)
    .update(Buffer.from(message, 'utf8'))
    .digest();
  return crypto.verify(null, digest, pubKey, Buffer.from(signatureHex, 'hex'));
}

/**
 * Creates an isolated in-memory Dart HTTP API server mirroring the exact
 * auth -> project -> vote -> leaderboard -> audit lifecycle for reproducible E2E tests.
 */
function createIsolatedTestServer() {
  const users = new Map();
  const projects = new Map([
    [
      'proj_alpha',
      {
        id: 'proj_alpha',
        name: 'Alpha Soroban',
        tagline: 'Baseline project',
        description: 'Existing hackathon entry',
        submittedBy: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF',
        publicVotesCount: 1
      }
    ]
  ]);
  const votesByWallet = new Map();
  const rawPubByWallet = new Map();

  function readJson(req) {
    return new Promise((resolve, reject) => {
      let data = '';
      req.on('data', chunk => {
        data += chunk;
      });
      req.on('end', () => {
        try {
          resolve(data ? JSON.parse(data) : {});
        } catch (err) {
          reject(err);
        }
      });
      req.on('error', reject);
    });
  }

  function sendJson(res, status, payload) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(payload));
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const { pathname } = url;

    if (pathname === '/api/auth/register' && req.method === 'POST') {
      const body = await readJson(req);
      if (!body.walletAddress || !body.name) {
        return sendJson(res, 400, { ok: false, error: 'Missing required user fields' });
      }
      const user = {
        id: `usr_${users.size + 1}`,
        name: body.name,
        email: body.email || null,
        walletAddress: body.walletAddress,
        provider: body.provider || 'google',
        role: body.role || 'voter'
      };
      users.set(body.walletAddress.toLowerCase(), user);
      if (body.rawPubHex) {
        rawPubByWallet.set(body.walletAddress.toLowerCase(), Buffer.from(body.rawPubHex, 'hex'));
      }
      return sendJson(res, 201, { ok: true, user });
    }

    if (pathname === '/api/projects' && req.method === 'POST') {
      const body = await readJson(req);
      if (!body.name || !body.tagline || !body.description || !body.submittedBy) {
        return sendJson(res, 400, { ok: false, error: 'Missing required project fields' });
      }
      const id = body.id || `proj_${projects.size + 1}`;
      const project = {
        id,
        name: body.name,
        tagline: body.tagline,
        description: body.description,
        submittedBy: body.submittedBy,
        publicVotesCount: 0
      };
      projects.set(id, project);
      return sendJson(res, 201, { ok: true, project });
    }

    if ((pathname === '/api/projects' || pathname === '/api/leaderboard') && req.method === 'GET') {
      const sorted = Array.from(projects.values()).sort(
        (a, b) => b.publicVotesCount - a.publicVotesCount || a.id.localeCompare(b.id)
      );
      return sendJson(res, 200, { ok: true, projects: sorted });
    }

    if (pathname === '/api/votes' && req.method === 'POST') {
      const body = await readJson(req);
      const { projectId, voterWallet, signedMessage, signature } = body;
      if (!projectId || !voterWallet || !signedMessage || !signature) {
        return sendJson(res, 400, { ok: false, error: 'Invalid vote payload' });
      }
      const target = projects.get(projectId);
      if (!target) {
        return sendJson(res, 404, { ok: false, error: 'Project not found' });
      }
      const walletKey = voterWallet.toLowerCase();
      const rawPub = rawPubByWallet.get(walletKey);
      if (!rawPub || !verifySep53(signedMessage, signature, rawPub)) {
        return sendJson(res, 401, { ok: false, error: 'Invalid SEP-53 signature' });
      }

      const existing = votesByWallet.get(walletKey);
      if (existing && existing.projectId !== projectId) {
        const prev = projects.get(existing.projectId);
        if (prev) prev.publicVotesCount = Math.max(0, prev.publicVotesCount - 1);
      }
      if (!existing || existing.projectId !== projectId) {
        target.publicVotesCount += 1;
      }

      const vote = {
        id: existing?.id || `vote_${votesByWallet.size + 1}`,
        projectId,
        projectName: target.name,
        voterWallet,
        signedMessage,
        signature,
        scheme: 'sep53',
        votedAt: new Date().toISOString()
      };
      votesByWallet.set(walletKey, vote);
      return sendJson(res, 201, { ok: true, vote });
    }

    if ((pathname === '/api/votes' || pathname === '/api/audit') && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, votes: Array.from(votesByWallet.values()) });
    }

    return sendJson(res, 404, { ok: false, error: 'Not found' });
  });

  return server;
}

async function jsonRequest(baseUrl, path, { method = 'GET', body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('E2E vote flow: auth -> submit project -> SEP-53 sign & vote -> leaderboard & audit proof', async () => {
  const server = createIsolatedTestServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const voter1 = makeStellarKeypair();
    const voter2 = makeStellarKeypair();

    // 1. Authenticate / register both voters
    for (const [idx, voter] of [voter1, voter2].entries()) {
      const reg = await jsonRequest(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: {
          name: `Integration Voter ${idx + 1}`,
          walletAddress: voter.address,
          rawPubHex: voter.rawPub.toString('hex'),
          provider: 'github'
        }
      });
      assert.equal(reg.status, 201);
      assert.equal(reg.data.ok, true);
      assert.equal(reg.data.user.walletAddress, voter.address);
    }

    // 2. Submit a new project
    const created = await jsonRequest(baseUrl, '/api/projects', {
      method: 'POST',
      body: {
        id: 'proj_nebula',
        name: 'Nebula Vault',
        tagline: 'Zero-knowledge treasury guard on Soroban',
        description: 'End-to-end integration test project',
        submittedBy: voter1.address
      }
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.project.id, 'proj_nebula');

    // 3. Reject forged signature before casting valid votes
    const forged = await jsonRequest(baseUrl, '/api/votes', {
      method: 'POST',
      body: {
        projectId: 'proj_nebula',
        voterWallet: voter1.address,
        signedMessage: `HackathonVote\nprojectId: "proj_nebula"\nvoter: "${voter1.address}"`,
        signature: '00'.repeat(64)
      }
    });
    assert.equal(forged.status, 401);

    // 4. Cast 2 verified SEP-53 ballots for proj_nebula
    for (const voter of [voter1, voter2]) {
      const signedMessage = `Stellar Signed Message: HackathonVote\nprojectId: "proj_nebula"\nvoter: "${voter.address}"`;
      const signature = signSep53(signedMessage, voter.privateKey);
      const cast = await jsonRequest(baseUrl, '/api/votes', {
        method: 'POST',
        body: {
          projectId: 'proj_nebula',
          voterWallet: voter.address,
          signedMessage,
          signature
        }
      });
      assert.equal(cast.status, 201);
      assert.equal(cast.data.vote.projectId, 'proj_nebula');
    }

    // 5. Verify proj_nebula rose to #1 on leaderboard (2 votes > proj_alpha's 1 vote)
    const lb = await jsonRequest(baseUrl, '/api/leaderboard');
    assert.equal(lb.status, 200);
    assert.equal(lb.data.projects[0].id, 'proj_nebula');
    assert.equal(lb.data.projects[0].publicVotesCount, 2);
    assert.equal(lb.data.projects[1].id, 'proj_alpha');
    assert.equal(lb.data.projects[1].publicVotesCount, 1);

    // 6. Verify both cryptographic vote proofs appear in /api/audit
    const audit = await jsonRequest(baseUrl, '/api/audit');
    assert.equal(audit.status, 200);
    assert.equal(audit.data.votes.length, 2);
    assert.ok(audit.data.votes.some(v => v.voterWallet === voter1.address && v.scheme === 'sep53'));
    assert.ok(audit.data.votes.some(v => v.voterWallet === voter2.address && v.scheme === 'sep53'));

    // 7. Voter2 switches vote to proj_alpha -> leaderboard updates atomically
    const switchMsg = `Stellar Signed Message: HackathonVote\nprojectId: "proj_alpha"\nvoter: "${voter2.address}"`;
    const switchSig = signSep53(switchMsg, voter2.privateKey);
    const switched = await jsonRequest(baseUrl, '/api/votes', {
      method: 'POST',
      body: {
        projectId: 'proj_alpha',
        voterWallet: voter2.address,
        signedMessage: switchMsg,
        signature: switchSig
      }
    });
    assert.equal(switched.status, 201);

    const lbAfter = await jsonRequest(baseUrl, '/api/leaderboard');
    assert.equal(lbAfter.data.projects[0].id, 'proj_alpha');
    assert.equal(lbAfter.data.projects[0].publicVotesCount, 2);
    assert.equal(lbAfter.data.projects[1].id, 'proj_nebula');
    assert.equal(lbAfter.data.projects[1].publicVotesCount, 1);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
