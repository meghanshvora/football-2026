import { NextRequest } from 'next/server';
import { cachedJson } from '@/lib/http';
import { getAvailableRounds, getKeyFixtures, getLatestRound, getMatchdayPoints } from '@/lib/aggregation';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const date = request.nextUrl.searchParams.get('date') ?? undefined;
  const round = request.nextUrl.searchParams.get('round') ?? undefined;
  const [matchday, rounds, latestRound, keyFixtures] = await Promise.all([
    getMatchdayPoints({ date, round }),
    getAvailableRounds(),
    getLatestRound(),
    getKeyFixtures(round),
  ]);
  return cachedJson({ ...matchday, availableRounds: rounds, latestRound, keyFixtures });
}
