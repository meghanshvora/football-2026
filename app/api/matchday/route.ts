import { NextRequest, NextResponse } from 'next/server';
import { getAvailableRounds, getMatchdayPoints } from '@/lib/aggregation';

export async function GET(request: NextRequest) {
  const date = request.nextUrl.searchParams.get('date') ?? undefined;
  const round = request.nextUrl.searchParams.get('round') ?? undefined;
  const [matchday, rounds] = await Promise.all([
    getMatchdayPoints({ date, round }),
    getAvailableRounds(),
  ]);
  return NextResponse.json({ ...matchday, availableRounds: rounds });
}
