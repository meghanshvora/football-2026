import type { Db } from 'mongodb';
import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import type {
  Club,
  CompetitionName,
  Fixture,
  OutsideClub,
  Player,
  PlayerMatchStat,
  PointsLedgerEntry,
} from '@/lib/types';

/**
 * The only two leagues whose clubs are in this auction. A player scores while he
 * plays for a club in one of them — in any competition that club enters,
 * including Europe — and scores nothing once he moves outside them.
 *
 * This matters because the sync ingests Champions/Europa/Conference League
 * fixtures, which are full of clubs from leagues we do not run. Without this
 * gate a player sold to Juventus or Bayern keeps scoring from their European
 * run, which is not the league the squads were bought for.
 */
export const DOMESTIC_LEAGUES: readonly CompetitionName[] = ['Premier League', 'La Liga'];

export function isDomesticLeague(league: CompetitionName | null | undefined): boolean {
  return league != null && DOMESTIC_LEAGUES.includes(league);
}

/**
 * The club a player actually turned out for in a stored stat line.
 *
 * Our own `players.clubId` is no help here: it is maintained from the domestic
 * player index, so a player who has left for Serie A still reads as his old
 * Premier League club. The Pitch row we persisted in `raw` carries the team he
 * lined up for in that specific match, which is the only honest source.
 */
export function appearanceTeamPitchId(stat: Pick<PlayerMatchStat, 'raw'>): string | null {
  const teamId = (stat.raw as { team_id?: unknown } | undefined)?.team_id;
  return typeof teamId === 'string' && teamId ? teamId : null;
}

export interface AppearanceEligibility {
  /** True when this appearance should produce points. */
  eligible: boolean;
  clubName: string | null;
  clubLeague: CompetitionName | null;
}

/**
 * Decides one appearance.
 *
 * `fixtureLeague` is the fallback when the club is not in our `clubs`
 * collection at all: a Premier League or La Liga fixture can only contain clubs
 * from that league, so a missing club record there is a seeding gap, not an
 * ineligible player. Outside the domestic competitions an unknown club stays
 * ineligible — we will not award points to a club we cannot place.
 */
export function eligibilityOf(
  club: Club | null | undefined,
  fixtureLeague: CompetitionName
): AppearanceEligibility {
  if (!club) {
    return {
      eligible: isDomesticLeague(fixtureLeague),
      clubName: null,
      clubLeague: null,
    };
  }
  return {
    eligible: isDomesticLeague(club.league),
    clubName: club.name,
    clubLeague: club.league,
  };
}

export type EligibilityResolver = (
  teamPitchId: string | null,
  fixtureLeague: CompetitionName
) => AppearanceEligibility;

/** Loads clubs once and returns a synchronous resolver over them. */
export async function buildEligibilityResolver(db: Db): Promise<EligibilityResolver> {
  const clubs = await db.collection<Club>(COLLECTIONS.clubs).find({}).toArray();
  const byPitchId = new Map(clubs.map((c) => [c.pitchId, c]));
  return (teamPitchId, fixtureLeague) =>
    eligibilityOf(teamPitchId ? byPitchId.get(teamPitchId) : null, fixtureLeague);
}

export function resolverFromClubs(clubs: Iterable<Club>): EligibilityResolver {
  const byPitchId = new Map(Array.from(clubs).map((c) => [c.pitchId, c]));
  return (teamPitchId, fixtureLeague) =>
    eligibilityOf(teamPitchId ? byPitchId.get(teamPitchId) : null, fixtureLeague);
}

/**
 * Records that a player's latest appearance was for a non-domestic club.
 *
 * Guarded by date so the write order cannot lie: the sync walks competitions in
 * list order, not chronological order, and a forced re-ingest replays the whole
 * season. Only an appearance at least as recent as the stored one may change the
 * flag, so a player's current status is whatever his newest match says.
 */
export async function markOutsideClub(
  player: Pick<Player, '_id' | 'outsideClub'>,
  outside: OutsideClub
): Promise<void> {
  const current = player.outsideClub;
  if (current && new Date(current.asOf).getTime() > outside.asOf.getTime()) return;
  if (current && current.name === outside.name && new Date(current.asOf).getTime() === outside.asOf.getTime()) {
    return;
  }
  const db = await getDb();
  await db
    .collection<Player>(COLLECTIONS.players)
    .updateOne({ _id: player._id }, { $set: { outsideClub: outside } });
  player.outsideClub = outside;
}

/** A domestic appearance at least as recent as the flag clears it — he is back. */
export async function clearOutsideClub(
  player: Pick<Player, '_id' | 'outsideClub'>,
  appearanceDate: Date
): Promise<void> {
  const current = player.outsideClub;
  if (!current) return;
  if (new Date(current.asOf).getTime() > appearanceDate.getTime()) return;
  const db = await getDb();
  await db
    .collection<Player>(COLLECTIONS.players)
    .updateOne({ _id: player._id }, { $set: { outsideClub: null } });
  player.outsideClub = null;
}

export interface IneligibleSweep {
  statsDeleted: number;
  ledgerDeleted: number;
  /** One line per player, naming the club and the points taken back. */
  details: string[];
  flagged: string[];
}

/**
 * Removes every stat line and ledger entry for an appearance made outside the
 * Premier League and La Liga, and refreshes each player's `outsideClub` flag.
 *
 * Reads nothing from Pitch — it works entirely off what the sync already
 * stored — so it is safe to run as often as you like, and it is what repairs
 * data ingested before this rule existed.
 */
export async function sweepIneligibleScoring(): Promise<IneligibleSweep> {
  const db = await getDb();

  const fixtures = await db.collection<Fixture>(COLLECTIONS.fixtures).find({}).toArray();
  const fixtureMap = new Map(fixtures.map((f) => [f._id.toString(), f]));
  const players = await db.collection<Player>(COLLECTIONS.players).find({}).toArray();
  const playerMap = new Map(players.map((p) => [p._id.toString(), p]));
  const resolve = await buildEligibilityResolver(db);

  const stats = await db
    .collection<PlayerMatchStat>(COLLECTIONS.playerMatchStats)
    .find({})
    .toArray();
  const ledger = await db
    .collection<PointsLedgerEntry>(COLLECTIONS.pointsLedger)
    .find({})
    .toArray();
  const ledgerByKey = new Map(
    ledger.map((e) => [`${e.fixtureId.toString()}:${e.playerId.toString()}`, e])
  );

  // Newest appearance per player, domestic or not, decides the current flag.
  const latest = new Map<string, { date: Date; outside: OutsideClub | null }>();
  const taken = new Map<string, { club: string; points: number; apps: number }>();
  let statsDeleted = 0;
  let ledgerDeleted = 0;

  for (const stat of stats) {
    const fixture = fixtureMap.get(stat.fixtureId.toString());
    if (!fixture) continue;
    const player = playerMap.get(stat.playerId.toString());
    if (!player) continue;

    const { eligible, clubName, clubLeague } = resolve(appearanceTeamPitchId(stat), fixture.league);
    const playerKey = stat.playerId.toString();
    const date = fixture.date instanceof Date ? fixture.date : new Date(fixture.date);
    const previous = latest.get(playerKey);
    if (!previous || previous.date.getTime() <= date.getTime()) {
      latest.set(playerKey, {
        date,
        outside: eligible
          ? null
          : { name: clubName ?? 'unknown club', competition: clubLeague ?? fixture.league, asOf: date },
      });
    }
    if (eligible) continue;

    const entry = ledgerByKey.get(`${stat.fixtureId.toString()}:${stat.playerId.toString()}`);
    const current = taken.get(playerKey) ?? { club: clubName ?? 'unknown club', points: 0, apps: 0 };
    current.points += entry?.rawPoints ?? 0;
    current.apps += 1;
    taken.set(playerKey, current);

    const [statRes, ledgerRes] = await Promise.all([
      db.collection(COLLECTIONS.playerMatchStats).deleteOne({ _id: stat._id }),
      db
        .collection(COLLECTIONS.pointsLedger)
        .deleteOne({ fixtureId: stat.fixtureId, playerId: stat.playerId }),
    ]);
    statsDeleted += statRes.deletedCount ?? 0;
    ledgerDeleted += ledgerRes.deletedCount ?? 0;
  }

  // Ledger rows whose stat line is already gone (deleted by an earlier sweep or
  // by the sync) would otherwise keep paying out forever.
  for (const entry of ledger) {
    const fixture = fixtureMap.get(entry.fixtureId.toString());
    if (!fixture || isDomesticLeague(fixture.league)) continue;
    const hasStat = stats.some(
      (s) => s.fixtureId.equals(entry.fixtureId) && s.playerId.equals(entry.playerId)
    );
    if (hasStat) continue;
    const res = await db.collection(COLLECTIONS.pointsLedger).deleteOne({ _id: entry._id });
    ledgerDeleted += res.deletedCount ?? 0;
  }

  const flagged: string[] = [];
  for (const [playerKey, { outside }] of Array.from(latest.entries())) {
    const player = playerMap.get(playerKey);
    if (!player) continue;
    const had = player.outsideClub ?? null;
    if (!outside && !had) continue;
    if (outside && had && had.name === outside.name) continue;
    await db
      .collection<Player>(COLLECTIONS.players)
      .updateOne({ _id: player._id }, { $set: { outsideClub: outside } });
    flagged.push(
      outside
        ? `${player.name} -> ${outside.name} (${outside.competition}) — scores nothing from here`
        : `${player.name} -> back in a domestic league — scoring again`
    );
  }

  const details = Array.from(taken.entries())
    .map(([playerKey, v]) => {
      const name = playerMap.get(playerKey)?.name ?? playerKey;
      return `${name}: ${v.apps} appearance${v.apps === 1 ? '' : 's'} for ${v.club}, ${v.points.toFixed(1)} raw points removed`;
    })
    .sort();

  return { statsDeleted, ledgerDeleted, details, flagged };
}
