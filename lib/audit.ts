import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import type { Club, PitchPlayerIndexEntry, Player, SquadEntry } from '@/lib/types';

/**
 * Squad-composition rules from the league document. Kept here so both the
 * matchday CLI and the web UI report exactly the same verdict.
 */
export const SQUAD_RULES = {
  minPlayers: 22,
  maxPlayers: 26,
  disqualifyBelow: 18,
  minGK: 2,
  minDEF: 6,
  minMID: 6,
  minFWD: 4,
  minPerLeague: 7,
  maxPerClub: 7,
  purse: 180,
} as const;

export interface SquadAudit {
  teamId: string;
  name: string;
  owners: string[];
  total: number;
  GK: number;
  DEF: number;
  MID: number;
  FWD: number;
  laLiga: number;
  premierLeague: number;
  clubCounts: Array<{ club: string; count: number }>;
  captain: string | null;
  viceCaptain: string | null;
  unmapped: string[];
  violations: string[];
  disqualified: boolean;
}

/**
 * Players change clubs — and in this dataset frequently change league too, which
 * silently breaks the "7 per league" and "7 per club" checks. The player index
 * records the club a player actually turned out for, so it is the authority.
 */
export async function syncPlayerClubs(): Promise<{ updated: number; details: string[] }> {
  const db = await getDb();
  const players = await db.collection<Player>(COLLECTIONS.players).find({}).toArray();
  const clubs = await db.collection<Club>(COLLECTIONS.clubs).find({}).toArray();
  const clubById = new Map(clubs.map((c) => [c._id.toString(), c]));
  const clubByPitch = new Map(clubs.map((c) => [c.pitchId, c]));
  const index = await db
    .collection<PitchPlayerIndexEntry>(COLLECTIONS.pitchPlayerIndex)
    .find({})
    .toArray();
  const indexById = new Map(index.map((i) => [i._id, i]));

  const details: string[] = [];
  let updated = 0;

  for (const player of players) {
    if (!player.pitchId) continue;
    const seen = indexById.get(player.pitchId);
    if (!seen) continue;
    const actual = clubByPitch.get(seen.teamPitchId);
    // Only the two domestic leagues define a player's league for squad-rule
    // purposes, and the index is only fed from those, so this stays safe when
    // European fixtures are enabled.
    if (!actual || (actual.league !== 'La Liga' && actual.league !== 'Premier League')) continue;
    const stored = clubById.get(player.clubId.toString());
    if (stored?.pitchId === actual.pitchId) continue;

    await db
      .collection<Player>(COLLECTIONS.players)
      .updateOne(
        { _id: player._id },
        { $set: { clubId: actual._id, league: actual.league as 'La Liga' | 'Premier League' } }
      );
    details.push(
      `${player.name}: ${stored?.name ?? 'unknown'} -> ${actual.name}` +
        (stored && stored.league !== actual.league ? ` (${stored.league} -> ${actual.league})` : '')
    );
    updated += 1;
  }

  return { updated, details };
}

export async function auditSquads(): Promise<SquadAudit[]> {
  const db = await getDb();
  const teams = await db.collection(COLLECTIONS.fantasyTeams).find({}).toArray();
  const players = await db.collection<Player>(COLLECTIONS.players).find({}).toArray();
  const playerMap = new Map(players.map((p) => [p._id.toString(), p]));
  const clubs = await db.collection<Club>(COLLECTIONS.clubs).find({}).toArray();
  const clubMap = new Map(clubs.map((c) => [c._id.toString(), c]));

  const out: SquadAudit[] = [];

  for (const team of teams) {
    const entries = await db
      .collection<SquadEntry>(COLLECTIONS.squadEntries)
      .find({ teamId: team._id, isActive: true })
      .toArray();

    const squad = entries
      .map((e) => ({ entry: e, player: playerMap.get(e.playerId.toString()) }))
      .filter((r): r is { entry: SquadEntry; player: Player } => Boolean(r.player));

    const count = (pos: string) => squad.filter((r) => r.player.position === pos).length;
    const laLiga = squad.filter((r) => r.player.league === 'La Liga').length;
    const premierLeague = squad.filter((r) => r.player.league === 'Premier League').length;

    const perClub = new Map<string, number>();
    for (const r of squad) {
      const club = clubMap.get(r.player.clubId.toString())?.name ?? 'Unknown';
      perClub.set(club, (perClub.get(club) ?? 0) + 1);
    }
    const clubCounts = Array.from(perClub.entries())
      .map(([club, c]) => ({ club, count: c }))
      .sort((a, b) => b.count - a.count);

    const total = squad.length;
    const violations: string[] = [];
    if (total < SQUAD_RULES.minPlayers)
      violations.push(`${total} players — minimum is ${SQUAD_RULES.minPlayers}`);
    if (total > SQUAD_RULES.maxPlayers)
      violations.push(`${total} players — maximum is ${SQUAD_RULES.maxPlayers}`);
    if (count('GK') < SQUAD_RULES.minGK) violations.push(`${count('GK')} goalkeepers — minimum 2`);
    if (count('DEF') < SQUAD_RULES.minDEF) violations.push(`${count('DEF')} defenders — minimum 6`);
    if (count('MID') < SQUAD_RULES.minMID) violations.push(`${count('MID')} midfielders — minimum 6`);
    if (count('FWD') < SQUAD_RULES.minFWD) violations.push(`${count('FWD')} forwards — minimum 4`);
    if (laLiga < SQUAD_RULES.minPerLeague)
      violations.push(`${laLiga} La Liga players — minimum ${SQUAD_RULES.minPerLeague}`);
    if (premierLeague < SQUAD_RULES.minPerLeague)
      violations.push(`${premierLeague} Premier League players — minimum ${SQUAD_RULES.minPerLeague}`);
    for (const { club, count: n } of clubCounts) {
      if (n > SQUAD_RULES.maxPerClub)
        violations.push(`${n} players from ${club} — maximum ${SQUAD_RULES.maxPerClub}`);
    }

    const captain = squad.find((r) => r.entry.isCaptain)?.player.name ?? null;
    const viceCaptain = squad.find((r) => r.entry.isViceCaptain)?.player.name ?? null;
    if (!captain) violations.push('No captain set — squad scores at 1x');
    if (!viceCaptain) violations.push('No vice-captain set');

    out.push({
      teamId: team._id.toString(),
      name: team.name as string,
      owners: (team.owners as string[]) ?? [],
      total,
      GK: count('GK'),
      DEF: count('DEF'),
      MID: count('MID'),
      FWD: count('FWD'),
      laLiga,
      premierLeague,
      clubCounts,
      captain,
      viceCaptain,
      unmapped: squad.filter((r) => !r.player.pitchId).map((r) => r.player.name),
      violations,
      disqualified: total < SQUAD_RULES.disqualifyBelow,
    });
  }

  return out;
}

/**
 * Players who are linked to Pitch but have never been swept by a forced
 * re-ingest. A player added or linked mid-season has usually already appeared
 * in fixtures we marked processed, so their history is invisible until we
 * re-read those fixtures once.
 */
export async function playersNeedingBackfill(): Promise<Player[]> {
  const db = await getDb();
  return db
    .collection<Player>(COLLECTIONS.players)
    .find({ pitchId: { $ne: null }, backfilledAt: { $exists: false } })
    .toArray();
}

export async function markBackfilled(): Promise<number> {
  const db = await getDb();
  const result = await db
    .collection<Player>(COLLECTIONS.players)
    .updateMany(
      { pitchId: { $ne: null }, backfilledAt: { $exists: false } },
      { $set: { backfilledAt: new Date() } }
    );
  return result.modifiedCount;
}
