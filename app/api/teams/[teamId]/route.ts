import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import { aggregateTeamPoints, applyCaptainMultiplier, getLatestScoringRules } from '@/lib/aggregation';
import { round2 } from '@/lib/scoring';
import type { PointsLedgerEntry, SquadEntry } from '@/lib/types';
import { cachedJson } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: { teamId: string } }) {
  const teamId = context.params.teamId;
  if (!ObjectId.isValid(teamId)) {
    return NextResponse.json({ error: 'Invalid team id' }, { status: 400 });
  }

  const db = await getDb();
  const team = await db.collection(COLLECTIONS.fantasyTeams).findOne({ _id: new ObjectId(teamId) });
  if (!team) return NextResponse.json({ error: 'Team not found' }, { status: 404 });

  const squad = await db
    .collection<SquadEntry>(COLLECTIONS.squadEntries)
    .find({ teamId: team._id, isActive: true })
    .toArray();
  const playerIds = squad.map((s) => s.playerId);
  const players = await db.collection(COLLECTIONS.players).find({ _id: { $in: playerIds } }).toArray();
  const playerMap = new Map(players.map((p) => [p._id.toString(), p]));

  const ledger = await db
    .collection<PointsLedgerEntry>(COLLECTIONS.pointsLedger)
    .find({ playerId: { $in: playerIds } })
    .toArray();

  const fixtures = await db.collection(COLLECTIONS.fixtures).find({}).toArray();
  const fixtureMap = new Map(fixtures.map((f) => [f._id.toString(), f]));
  const clubs = await db.collection(COLLECTIONS.clubs).find({}).toArray();
  const clubMap = new Map(clubs.map((c) => [c._id.toString(), c]));

  type Matchday = {
    fixtureId: string;
    date: string;
    round: string | null;
    league: string;
    match: string;
    rawPoints: number;
    finalPoints: number;
    breakdown: Record<string, number>;
  };

  const { rules } = await getLatestScoringRules();
  const { total } = await aggregateTeamPoints(team._id);
  const squadByPlayer = new Map(squad.map((s) => [s.playerId.toString(), s]));

  const byPlayer = new Map<
    string,
    {
      playerId: string;
      name: string;
      position: string;
      league: string;
      club: string | null;
      isCaptain: boolean;
      isViceCaptain: boolean;
      mapped: boolean;
      outsideClub: { name: string; competition: string } | null;
      totalPoints: number;
      matchdays: Matchday[];
    }
  >();

  for (const entry of ledger) {
    const player = playerMap.get(entry.playerId.toString());
    const squadEntry = squadByPlayer.get(entry.playerId.toString());
    if (!player || !squadEntry) continue;

    const { finalPoints } = applyCaptainMultiplier(entry.rawPoints, squadEntry, rules);
    const fixture = fixtureMap.get(entry.fixtureId.toString());
    const playerKey = player._id.toString();

    const existing = byPlayer.get(playerKey) ?? {
      playerId: playerKey,
      name: player.name,
      position: player.position,
      league: player.league,
      club: clubMap.get(player.clubId.toString())?.name ?? null,
      isCaptain: squadEntry.isCaptain,
      isViceCaptain: squadEntry.isViceCaptain,
      mapped: Boolean(player.pitchId),
      outsideClub: player.outsideClub
        ? { name: player.outsideClub.name, competition: player.outsideClub.competition }
        : null,
      totalPoints: 0,
      matchdays: [] as Matchday[],
    };

    const home = fixture ? clubMap.get(fixture.homeClubId?.toString()) : undefined;
    const away = fixture ? clubMap.get(fixture.awayClubId?.toString()) : undefined;

    existing.totalPoints += finalPoints;
    existing.matchdays.push({
      fixtureId: entry.fixtureId.toString(),
      date: fixture?.date?.toISOString?.() ?? '',
      round: fixture?.matchday ?? null,
      league: fixture?.league ?? '',
      match:
        home && away
          ? `${home.name} ${fixture?.homeGoals ?? '-'}-${fixture?.awayGoals ?? '-'} ${away.name}`
          : '',
      rawPoints: round2(entry.rawPoints),
      finalPoints: round2(finalPoints),
      breakdown: entry.breakdown,
    });
    byPlayer.set(playerKey, existing);
  }

  // Squad members with no ledger entry still belong in the roster view — a
  // player showing zero because he has not played reads very differently from
  // a player who is missing entirely.
  for (const entry of squad) {
    const key = entry.playerId.toString();
    if (byPlayer.has(key)) continue;
    const player = playerMap.get(key);
    if (!player) continue;
    byPlayer.set(key, {
      playerId: key,
      name: player.name,
      position: player.position,
      league: player.league,
      club: clubMap.get(player.clubId.toString())?.name ?? null,
      isCaptain: entry.isCaptain,
      isViceCaptain: entry.isViceCaptain,
      mapped: Boolean(player.pitchId),
      outsideClub: player.outsideClub
        ? { name: player.outsideClub.name, competition: player.outsideClub.competition }
        : null,
      totalPoints: 0,
      matchdays: [],
    });
  }

  return cachedJson({
    team: {
      id: team._id.toString(),
      name: team.name,
      owners: team.owners,
      purseSpent: team.purseSpent,
      totalPoints: round2(total),
    },
    players: Array.from(byPlayer.values())
      .map((p) => ({
        ...p,
        totalPoints: round2(p.totalPoints),
        matchdays: p.matchdays.sort((a, b) => a.date.localeCompare(b.date)),
      }))
      .sort((a, b) => b.totalPoints - a.totalPoints),
  });
}
