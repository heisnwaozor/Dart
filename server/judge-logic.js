export const RUBRIC_FIELDS = ['technicalDepth', 'ux', 'innovation', 'impact'];

export function isWalletInAllowlist(wallet, allowlistEnv = process.env.DART_JUDGE_WALLETS || '') {
  if (!wallet || typeof wallet !== 'string') return false;
  const trimmed = wallet.trim();
  if (!trimmed) return false;
  return allowlistEnv
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean)
    .includes(trimmed);
}

export function isUserJudgeRole(user) {
  return Boolean(user && (user.role === 'judge' || user.role === 'admin'));
}

export function validateRubricScores(payload) {
  const normalized = {};
  for (const field of RUBRIC_FIELDS) {
    const val = Number(payload?.[field]);
    if (!Number.isFinite(val) || val < 0 || val > 10) {
      throw new Error(`Invalid rubric score for ${field}: must be a number between 0 and 10`);
    }
    normalized[field] = Math.round(val * 100) / 100;
  }
  const totalScore = Math.round(
    (normalized.technicalDepth + normalized.ux + normalized.innovation + normalized.impact) * 100
  ) / 100;
  return { ...normalized, totalScore };
}

export function computeCombinedRankings(projects, votes, judgeScores, { judgeWeight = 0.6, publicWeight = 0.4 } = {}) {
  const jw = Number.isFinite(Number(judgeWeight)) && Number(judgeWeight) >= 0 ? Number(judgeWeight) : 0.6;
  const pw = Number.isFinite(Number(publicWeight)) && Number(publicWeight) >= 0 ? Number(publicWeight) : 0.4;
  const weightSum = jw + pw || 1;
  const normJw = jw / weightSum;
  const normPw = pw / weightSum;

  const publicCounts = new Map();
  for (const v of votes || []) {
    publicCounts.set(v.projectId, (publicCounts.get(v.projectId) || 0) + Number(v.score || 1));
  }
  const maxPublicVotes = Math.max(1, ...Array.from(publicCounts.values(), (n) => Number(n || 0)));

  const judgeByProject = new Map();
  for (const sc of judgeScores || []) {
    const arr = judgeByProject.get(sc.projectId) || [];
    arr.push(sc);
    judgeByProject.set(sc.projectId, arr);
  }

  const ranked = (projects || []).map((proj) => {
    const projScores = judgeByProject.get(proj.id) || [];
    const judgeCount = projScores.length;
    const avgJudgeTotal = judgeCount
      ? projScores.reduce((acc, s) => acc + Number(s.totalScore || 0), 0) / judgeCount
      : 0;
    const judgeNormalized = (avgJudgeTotal / 40) * 100;
    const publicVoteScore = publicCounts.get(proj.id) || 0;
    const publicNormalized = (publicVoteScore / maxPublicVotes) * 100;
    const combinedScore = Math.round((judgeNormalized * normJw + publicNormalized * normPw) * 100) / 100;

    return {
      projectId: proj.id,
      projectName: proj.name,
      category: proj.category,
      judgeCount,
      avgJudgeScore: Math.round(avgJudgeTotal * 100) / 100,
      publicVotes: publicVoteScore,
      combinedScore,
    };
  });

  ranked.sort((a, b) => b.combinedScore - a.combinedScore || b.avgJudgeScore - a.avgJudgeScore || b.publicVotes - a.publicVotes);
  return {
    weights: { judgeWeight: Math.round(normJw * 1000) / 1000, publicWeight: Math.round(normPw * 1000) / 1000 },
    rankings: ranked,
  };
}
