/**
 * Build a single project detail payload with live aggregated vote counts from the votes table.
 * Returns null if the project does not exist.
 *
 * @param {string} id
 * @param {(id: string) => Record<string, any> | null} findProjectById
 * @param {() => Array<Record<string, any>>} listAllVotes
 * @returns {{ statusCode: number, body: Record<string, any> }}
 */
export function resolveProjectDetail(id, findProjectById, listAllVotes) {
  const cleanId = typeof id === 'string' ? decodeURIComponent(id).trim() : '';
  if (!cleanId) {
    return {
      statusCode: 404,
      body: { ok: false, error: 'Project not found' }
    };
  }

  const project = typeof findProjectById === 'function' ? findProjectById(cleanId) : null;
  if (!project) {
    return {
      statusCode: 404,
      body: { ok: false, error: `Project '${cleanId}' not found` }
    };
  }

  const allVotes = typeof listAllVotes === 'function' ? listAllVotes() : [];
  let liveVoteCount = 0;
  let hasRecordedVotes = false;
  for (const vote of allVotes) {
    if (vote && vote.projectId === project.id) {
      hasRecordedVotes = true;
      const weight = Number(vote.score);
      liveVoteCount += Number.isFinite(weight) && weight > 0 ? weight : 1;
    }
  }

  const publicVotesCount = hasRecordedVotes
    ? liveVoteCount
    : (Number(project.publicVotesCount) || 0);

  return {
    statusCode: 200,
    body: {
      ok: true,
      project: {
        ...project,
        publicVotesCount,
        public_votes_count: publicVotesCount
      }
    }
  };
}
