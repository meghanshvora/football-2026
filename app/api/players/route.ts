import { NextRequest, NextResponse } from 'next/server';
import { getAvailableRounds, getPlayerScores } from '@/lib/aggregation';

export async function GET(request: NextRequest) {
  const round = request.nextUrl.searchParams.get('round') ?? undefined;
  const [players, rounds] = await Promise.all([getPlayerScores({ round }), getAvailableRounds()]);
  return NextResponse.json({ players, availableRounds: rounds, round: round ?? null });
}
