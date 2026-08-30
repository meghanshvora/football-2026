import { NextResponse } from 'next/server';
import { getStandingsHistory } from '@/lib/aggregation';

export async function GET() {
  return NextResponse.json(await getStandingsHistory());
}
