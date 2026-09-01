import { NextResponse } from 'next/server';
import { getStandingsHistory } from '@/lib/aggregation';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(await getStandingsHistory(), {
    headers: { 'Cache-Control': 'no-store' },
  });
}
