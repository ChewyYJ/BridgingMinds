import type { DebateSession } from './debate.mjs';
export interface DebatePerformance { total: number; scored: number; winRate: number | null; average: number | null; trend: { id: string; score: number }[] }
export function debateScore(session: DebateSession): number | null;
export function debatePerformance(sessions: DebateSession[]): DebatePerformance;
