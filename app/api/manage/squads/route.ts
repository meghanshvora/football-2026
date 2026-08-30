import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { toObjectId } from '@/lib/object-id';
import { COLLECTIONS } from '@/lib/collections';
import { auditSquads } from '@/lib/audit';
import { isManageAuthorized, manageTokenConfigured } from '@/lib/manage-auth';
import type { Player, SquadEntry } from '@/lib/types';

export async function GET(request: NextRequest) {
  if (!manageTokenConfigured()) {
    return NextResponse.json({ error: 'LEAGUE_ADMIN_TOKEN is not set on the server' }, { status: 503 });
  }
  if (!isManageAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await getDb();
  const appConfig = await db.collection(COLLECTIONS.config).findOne({ _id: 'app_config' as never });
  const audits = await auditSquads();
  const players = await db.collection<Player>(COLLECTIONS.players).find({}).toArray();
  const playerMap = new Map(players.map((p) => [p._id.toString(), p]));
  const clubs = await db.collection(COLLECTIONS.clubs).find({}).toArray();
  const clubMap = new Map(clubs.map((c) => [c._id.toString(), c]));

  const teams = await Promise.all(
    audits.map(async (audit) => {
      const entries = await db
        .collection<SquadEntry>(COLLECTIONS.squadEntries)
        .find({ teamId: toObjectId(audit.teamId), isActive: true })
        .toArray();
      return {
        ...audit,
        squad: entries
          .map((e) => {
            const player = playerMap.get(e.playerId.toString());
            return {
              entryId: e._id.toString(),
              playerId: e.playerId.toString(),
              name: player?.name ?? 'Unknown',
              position: player?.position ?? '?',
              club: player ? clubMap.get(player.clubId.toString())?.name ?? null : null,
              league: player?.league ?? null,
              mapped: Boolean(player?.pitchId),
              isCaptain: e.isCaptain,
              isViceCaptain: e.isViceCaptain,
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name)),
      };
    })
  );

  return NextResponse.json({
    teams,
    captainsLocked: Boolean(appConfig?.captainsLocked),
    captainsLockedAt: appConfig?.captainsLockedAt ?? null,
  });
}
