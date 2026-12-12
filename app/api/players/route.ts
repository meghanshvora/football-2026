import { NextRequest } from 'next/server';
import { cachedJson } from '@/lib/http';
import { getAvailableRounds, getPlayerScores } from '@/lib/aggregation';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const round = request.nextUrl.searchParams.get('round') ?? undefined;
  const [players, rounds] = await Promise.all([getPlayerScores({ round }), getAvailableRounds()]);
  return cachedJson({ players, availableRounds: rounds, round: round ?? null });
}
