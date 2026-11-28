export function debateScore(session) {
  const e = session.evaluation;
  if (session.status !== 'completed' || !e || e.provider === 'local' || !e.criteria?.length) return null;
  if (!e.criteria.every(c => Number.isInteger(c.user?.score) && c.user.score >= 0 && c.user.score <= 4)) return null;
  return Math.round(e.criteria.reduce((sum, c) => sum + c.user.score, 0) / (e.criteria.length * 4) * 100);
}
export function debatePerformance(sessions) {
  const complete = sessions.filter(s => s.status === 'completed');
  const scored = complete.filter(s => !s.evaluation?.uncertain).map(s => ({ s, score: debateScore(s) })).filter(x => x.score !== null);
  return {
    total: complete.length, scored: scored.length,
    winRate: scored.length ? Math.round(scored.filter(x => x.s.evaluation.outcome === 'win').length / scored.length * 100) : null,
    average: scored.length ? Math.round(scored.reduce((sum, x) => sum + x.score, 0) / scored.length) : null,
    trend: scored.sort((a,b) => (a.s.completedAt || a.s.createdAt).localeCompare(b.s.completedAt || b.s.createdAt)).slice(-10).map(x => ({ id: x.s.id, score: x.score })),
  };
}
