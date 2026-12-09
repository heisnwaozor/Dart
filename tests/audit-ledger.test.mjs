import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { handleApiRequest } from '../server/api.js';

function startTestServer() {
  const server = http.createServer(async (req, res) => {
    const handled = await handleApiRequest(req, res);
    if (!handled) {
      res.statusCode = 404;
      res.end(JSON.stringify({ ok: false, error: 'Not Found' }));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('GET /api/audit returns chronological vote proofs with payload, signature, scheme, and txHash', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/audit`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.proofs));
    assert.ok(body.proofs.length >= 3);
    assert.equal(body.count, body.proofs.length);

    for (const proof of body.proofs) {
      assert.ok(proof.id);
      assert.ok(proof.projectId);
      assert.ok(proof.projectName);
      assert.ok(proof.voter && proof.voter.wallet && proof.voter.name);
      assert.ok(proof.signedMessage);
      assert.ok(proof.signature);
      assert.ok(proof.scheme);
      assert.ok(proof.txHash);
      assert.ok(proof.votedAt);
    }

    // Verify descending chronological order by default
    const t0 = new Date(body.proofs[0].votedAt).getTime();
    const tLast = new Date(body.proofs[body.proofs.length - 1].votedAt).getTime();
    assert.ok(t0 >= tLast);
  } finally {
    server.close();
  }
});

test('GET /api/audit supports filtering by project, voter, signature snippet, and asc order', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const byProject = await (await fetch(`${baseUrl}/api/audit?project=proj_solaris`)).json();
    assert.equal(byProject.ok, true);
    assert.ok(byProject.proofs.length >= 1);
    assert.ok(byProject.proofs.every((p) => p.projectId === 'proj_solaris'));

    const byVoter = await (await fetch(`${baseUrl}/api/audit?voter=Camila`)).json();
    assert.equal(byVoter.ok, true);
    assert.equal(byVoter.proofs.length, 1);
    assert.equal(byVoter.proofs[0].voter.name, 'Camila Torres');

    const bySig = await (await fetch(`${baseUrl}/api/audit?signature=4b5c6d7e`)).json();
    assert.equal(bySig.ok, true);
    assert.equal(bySig.proofs.length, 1);
    assert.equal(bySig.proofs[0].projectId, 'proj_superswap');

    const asc = await (await fetch(`${baseUrl}/api/audit?order=asc`)).json();
    assert.equal(asc.ok, true);
    const tFirst = new Date(asc.proofs[0].votedAt).getTime();
    const tLast = new Date(asc.proofs[asc.proofs.length - 1].votedAt).getTime();
    assert.ok(tFirst <= tLast);
  } finally {
    server.close();
  }
});
