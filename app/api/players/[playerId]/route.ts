import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getPlayerDetail } from '@/lib/aggregation';
import { cachedJson } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: { playerId: string } }) {
  const { playerId } = context.params;
  if (!ObjectId.isValid(playerId)) {
    return NextResponse.json({ error: 'Invalid player id' }, { status: 400 });
  }
  const detail = await getPlayerDetail(playerId);
  if (!detail) return NextResponse.json({ error: 'Player not found' }, { status: 404 });
  return cachedJson(detail);
}
