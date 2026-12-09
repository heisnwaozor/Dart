/**
 * Aggregate votes per project, sort deterministically, and compute rank + vote share percentages.
 * Tie-breaker order: higher vote count -> earliest submittedAt -> lexicographical project id.
 *
 * @param {Array<Record<string, any>>} projects
 * @param {Array<Record<string, any>>} votes
 * @returns {{ totalVotes: number, leaderboard: Array<Record<string, any>> }}
 */
export function buildLeaderboard(projects = [], votes = []) {
  const voteCounts = new Map();
  for (const vote of votes) {
    if (!vote || !vote.projectId) continue;
    const weight = Number(vote.score);
    const increment = Number.isFinite(weight) && weight > 0 ? weight : 1;
    voteCounts.set(vote.projectId, (voteCounts.get(vote.projectId) || 0) + increment);
  }

  const entries = projects.map((project) => {
    const liveVotes = voteCounts.has(project.id)
      ? voteCounts.get(project.id)
      : (Number(project.publicVotesCount) || 0);
    return {
      ...project,
      publicVotesCount: liveVotes
    };
  });

  const totalVotes = entries.reduce((sum, item) => sum + item.publicVotesCount, 0);

  entries.sort((a, b) => {
    if (b.publicVotesCount !== a.publicVotesCount) {
      return b.publicVotesCount - a.publicVotesCount;
    }
    const timeCmp = String(a.submittedAt || '').localeCompare(String(b.submittedAt || ''));
    if (timeCmp !== 0) return timeCmp;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  const leaderboard = entries.map((item, idx) => ({
    rank: idx + 1,
    voteSharePercent: totalVotes > 0
      ? Number(((item.publicVotesCount / totalVotes) * 100).toFixed(2))
      : 0,
    ...item
  }));

  return { totalVotes, leaderboard };
}
