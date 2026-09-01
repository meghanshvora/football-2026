import { NextResponse } from 'next/server';
import { getLeaderboardWithMovement, getPlayerScores } from '@/lib/aggregation';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [{ rows, latestRound }, players] = await Promise.all([
    getLeaderboardWithMovement(),
    getPlayerScores(),
  ]);
  const owned = players.filter((p) => p.teamName);
  return NextResponse.json(
    {
      leaderboard: rows,
      latestRound,
      topPerformer: owned[0] ?? null,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
