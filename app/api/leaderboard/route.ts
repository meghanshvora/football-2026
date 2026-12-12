import { cachedJson } from '@/lib/http';
import { getLeaderboardWithMovement, getPlayerScores } from '@/lib/aggregation';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [{ rows, latestRound }, players] = await Promise.all([
    getLeaderboardWithMovement(),
    getPlayerScores(),
  ]);
  const owned = players.filter((p) => p.teamName);
  return cachedJson({
    leaderboard: rows,
    latestRound,
    topPerformer: owned[0] ?? null,
  });
}
