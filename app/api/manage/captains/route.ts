import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import { isManageAuthorized } from '@/lib/manage-auth';
import { toObjectId } from '@/lib/object-id';
import type { SquadEntry } from '@/lib/types';

export async function POST(request: NextRequest) {
  if (!isManageAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json()) as {
    teamId?: string;
    captainPlayerId?: string | null;
    viceCaptainPlayerId?: string | null;
  };
  if (!body.teamId) return NextResponse.json({ error: 'teamId required' }, { status: 400 });

  const db = await getDb();
  const appConfig = await db.collection(COLLECTIONS.config).findOne({ _id: 'app_config' as never });
  if (appConfig?.captainsLocked) {
    return NextResponse.json(
      { error: 'Captains are locked for the season and cannot be changed' },
      { status: 409 }
    );
  }

  if (
    body.captainPlayerId &&
    body.viceCaptainPlayerId &&
    body.captainPlayerId === body.viceCaptainPlayerId
  ) {
    return NextResponse.json(
      { error: 'Captain and vice-captain must be different players' },
      { status: 400 }
    );
  }

  const teamId = toObjectId(body.teamId);
  await db
    .collection<SquadEntry>(COLLECTIONS.squadEntries)
    .updateMany({ teamId }, { $set: { isCaptain: false, isViceCaptain: false } });

  for (const [playerId, field] of [
    [body.captainPlayerId, 'isCaptain'],
    [body.viceCaptainPlayerId, 'isViceCaptain'],
  ] as const) {
    if (!playerId) continue;
    const result = await db
      .collection<SquadEntry>(COLLECTIONS.squadEntries)
      .updateOne({ teamId, playerId: toObjectId(playerId) }, { $set: { [field]: true } });
    if (result.matchedCount === 0) {
      return NextResponse.json({ error: 'That player is not in this squad' }, { status: 400 });
    }
  }

  return NextResponse.json({ ok: true });
}
