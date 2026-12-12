import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import { round2 } from '@/lib/scoring';
import { toObjectId } from '@/lib/object-id';
import { orderMatchdaysNewestFirst, pickLatestRound } from '@/lib/rounds';
import type {
  Fixture,
  Player,
  PlayerMatchStat,
  PointsLedgerEntry,
  ScoringRulesPayload,
  SquadEntry,
} from '@/lib/types';

export interface PlayerFixturePoints {
  fixtureId: ObjectId;
  playerId: ObjectId;
  rawPoints: number;
  breakdown: Record<string, number>;
  multiplier: number;
  finalPoints: number;
}

export function applyCaptainMultiplier(
  rawPoints: number,
  entry: Pick<SquadEntry, 'isCaptain' | 'isViceCaptain'>,
  rules: ScoringRulesPayload
): { multiplier: number; finalPoints: number } {
  if (entry.isCaptain) {
    return { multiplier: rules.captainMultiplier, finalPoints: rawPoints * rules.captainMultiplier };
  }
  if (entry.isViceCaptain) {
    return {
      multiplier: rules.viceCaptainMultiplier,
      finalPoints: rawPoints * rules.viceCaptainMultiplier,
    };
  }
  return { multiplier: 1, finalPoints: rawPoints };
}

export async function getLatestScoringRules(): Promise<{ version: number; rules: ScoringRulesPayload }> {
  const db = await getDb();
  const doc = await db
    .collection(COLLECTIONS.scoringRules)
    .find({})
    .sort({ version: -1 })
    .limit(1)
    .next();
  if (!doc) {
    const { DEFAULT_SCORING_RULES } = await import('@/lib/scoring');
    return { version: 1, rules: DEFAULT_SCORING_RULES };
  }
  return { version: doc.version, rules: doc.rules as ScoringRulesPayload };
}

export async function aggregateTeamPoints(teamId: ObjectId) {
  const db = await getDb();
  const { rules } = await getLatestScoringRules();

  const squad = await db
    .collection<SquadEntry>(COLLECTIONS.squadEntries)
    .find({ teamId, isActive: true })
    .toArray();
  const playerIds = squad.map((s) => s.playerId);

  const ledger = await db
    .collection<PointsLedgerEntry>(COLLECTIONS.pointsLedger)
    .find({ playerId: { $in: playerIds } })
    .toArray();

  const squadByPlayer = new Map(squad.map((s) => [s.playerId.toString(), s]));
  let total = 0;
  const byFixture = new Map<string, number>();

  for (const entry of ledger) {
    const squadEntry = squadByPlayer.get(entry.playerId.toString());
    if (!squadEntry) continue;
    const { finalPoints } = applyCaptainMultiplier(entry.rawPoints, squadEntry, rules);
    total += finalPoints;
    const key = entry.fixtureId.toString();
    byFixture.set(key, (byFixture.get(key) ?? 0) + finalPoints);
  }

  return { total: round2(total), byFixture, rules };
}

/** Writes each team's season total to `fantasy_teams` after a matchday sync. */
export async function persistTeamTotals() {
  const db = await getDb();
  const teams = await db.collection(COLLECTIONS.fantasyTeams).find({}).toArray();
  const now = new Date();
  await Promise.all(
    teams.map(async (team) => {
      const { total } = await aggregateTeamPoints(team._id);
      await db
        .collection(COLLECTIONS.fantasyTeams)
        .updateOne({ _id: team._id }, { $set: { totalPoints: total, totalsUpdatedAt: now } });
    })
  );
}

export async function getLeaderboard() {
  const db = await getDb();
  const teams = await db.collection(COLLECTIONS.fantasyTeams).find({}).toArray();
  const rows = await Promise.all(
    teams.map(async (team) => {
      const { total } = await aggregateTeamPoints(team._id);
      return {
        teamId: team._id.toString(),
        name: team.name,
        owners: team.owners,
        totalPoints: total,
        purseSpent: team.purseSpent,
      };
    })
  );
  return rows.sort((a, b) => b.totalPoints - a.totalPoints);
}

export async function getMatchdayPoints(options?: { date?: string; round?: string }) {
  const db = await getDb();
  const date = options?.date;
  const round = options?.round;

  let fixtureFilter: Record<string, unknown>;
  if (round) {
    fixtureFilter = { matchday: round };
  } else if (date) {
    fixtureFilter = {
      date: {
        $gte: new Date(`${date}T00:00:00.000Z`),
        $lt: new Date(`${date}T23:59:59.999Z`),
      },
    };
  } else {
    fixtureFilter = { date: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } };
  }

  const fixtures = await db.collection(COLLECTIONS.fixtures).find(fixtureFilter).toArray();
  const fixtureIds = fixtures.map((f) => f._id);
  const teams = await db.collection(COLLECTIONS.fantasyTeams).find({}).toArray();
  const { rules } = await getLatestScoringRules();

  const results = await Promise.all(
    teams.map(async (team) => {
      const squad = await db
        .collection<SquadEntry>(COLLECTIONS.squadEntries)
        .find({ teamId: team._id, isActive: true })
        .toArray();
      const playerIds = squad.map((s) => s.playerId);
      const ledger = await db
        .collection<PointsLedgerEntry>(COLLECTIONS.pointsLedger)
        .find({ fixtureId: { $in: fixtureIds }, playerId: { $in: playerIds } })
        .toArray();
      const squadByPlayer = new Map(squad.map((s) => [s.playerId.toString(), s]));
      let points = 0;
      for (const entry of ledger) {
        const squadEntry = squadByPlayer.get(entry.playerId.toString());
        if (!squadEntry) continue;
        points += applyCaptainMultiplier(entry.rawPoints, squadEntry, rules).finalPoints;
      }
      return {
        teamId: team._id.toString(),
        name: team.name,
        owners: team.owners,
        points,
      };
    })
  );

  return {
    date: date ?? 'recent',
    round: round ?? null,
    fixtures: fixtures.map((f) => ({
      id: f._id.toString(),
      league: f.league,
      date: f.date,
      round: f.matchday ?? null,
      status: f.status,
    })),
    teams: results
      .map((r) => ({ ...r, points: round2(r.points) }))
      .sort((a, b) => b.points - a.points),
  };
}

export interface KeyFixture {
  fixtureId: string;
  round: string | null;
  league: string;
  match: string;
  date: string;
  /** Points this fixture produced, per fantasy team. */
  contributions: Array<{ teamName: string; points: number; players: string[] }>;
  totalPoints: number;
}

/**
 * Fixtures ranked by how much they actually mattered to the league — the sum of
 * points owned players took from them. Answers "which games should I have been
 * watching" rather than just listing the schedule.
 */
export async function getKeyFixtures(round?: string): Promise<KeyFixture[]> {
  const db = await getDb();
  const { rules } = await getLatestScoringRules();

  const fixtures = await db
    .collection<Fixture>(COLLECTIONS.fixtures)
    .find(round ? { matchday: round } : {})
    .toArray();
  const fixtureIds = fixtures.map((f) => f._id);
  if (!fixtureIds.length) return [];

  const ledger = await db
    .collection<PointsLedgerEntry>(COLLECTIONS.pointsLedger)
    .find({ fixtureId: { $in: fixtureIds } })
    .toArray();

  const squad = await db
    .collection<SquadEntry>(COLLECTIONS.squadEntries)
    .find({ isActive: true })
    .toArray();
  const squadByPlayer = new Map(squad.map((s) => [s.playerId.toString(), s]));
  const players = await db.collection<Player>(COLLECTIONS.players).find({}).toArray();
  const playerMap = new Map(players.map((p) => [p._id.toString(), p]));
  const teams = await db.collection(COLLECTIONS.fantasyTeams).find({}).toArray();
  const teamMap = new Map(teams.map((t) => [t._id.toString(), t.name as string]));
  const clubs = await db.collection(COLLECTIONS.clubs).find({}).toArray();
  const clubMap = new Map(clubs.map((c) => [c._id.toString(), c]));

  const byFixture = new Map<string, Map<string, { points: number; players: string[] }>>();
  for (const entry of ledger) {
    const squadEntry = squadByPlayer.get(entry.playerId.toString());
    if (!squadEntry) continue;
    const teamName = teamMap.get(squadEntry.teamId.toString());
    if (!teamName) continue;
    const { finalPoints } = applyCaptainMultiplier(entry.rawPoints, squadEntry, rules);
    const fk = entry.fixtureId.toString();
    if (!byFixture.has(fk)) byFixture.set(fk, new Map());
    const perTeam = byFixture.get(fk)!;
    const current = perTeam.get(teamName) ?? { points: 0, players: [] };
    current.points = round2(current.points + finalPoints);
    const name = playerMap.get(entry.playerId.toString())?.name;
    if (name) current.players.push(name);
    perTeam.set(teamName, current);
  }

  const rows: KeyFixture[] = [];
  for (const fixture of fixtures) {
    const perTeam = byFixture.get(fixture._id.toString());
    if (!perTeam) continue;
    const home = clubMap.get(fixture.homeClubId.toString());
    const away = clubMap.get(fixture.awayClubId.toString());
    const contributions = Array.from(perTeam.entries())
      .map(([teamName, v]) => ({ teamName, points: v.points, players: v.players }))
      .sort((a, b) => b.points - a.points);
    rows.push({
      fixtureId: fixture._id.toString(),
      round: fixture.matchday ?? null,
      league: fixture.league,
      match:
        home && away
          ? `${home.name} ${fixture.homeGoals ?? '-'}-${fixture.awayGoals ?? '-'} ${away.name}`
          : '',
      date: fixture.date?.toISOString?.() ?? '',
      contributions,
      totalPoints: round2(contributions.reduce((s, c) => s + c.points, 0)),
    });
  }

  return rows.sort((a, b) => b.totalPoints - a.totalPoints);
}

/** Distinct rounds that have at least one ingested fixture, newest first. */
export async function getAvailableRounds(): Promise<string[]> {
  const db = await getDb();
  const fixtures = await db
    .collection<Fixture>(COLLECTIONS.fixtures)
    .find({ matchday: { $ne: null } }, { projection: { matchday: 1, date: 1 } })
    .toArray();
  // League and Europe matchdays interleave in the order they were played.
  return orderMatchdaysNewestFirst(fixtures.map((f) => ({ round: f.matchday, date: f.date })));
}

/** Enough games that the "this matchday" column means something. */
const MIN_FIXTURES_FOR_MATCHDAY = 5;

/**
 * The matchday currently in play — League or Europe, whichever was played
 * most recently — judged by when its fixtures kicked off, so a rescheduled
 * game under a far-off round number cannot pose as the newest. A new matchday
 * takes over once it has a handful of games in, not on its first fixture.
 */
export async function getLatestRound(): Promise<string | null> {
  const db = await getDb();
  const fixtures = await db
    .collection<Fixture>(COLLECTIONS.fixtures)
    .find({ matchday: { $ne: null }, status: 'finished' }, { projection: { matchday: 1, date: 1 } })
    .toArray();
  return pickLatestRound(
    fixtures.map((f) => ({ round: f.matchday, date: f.date })),
    MIN_FIXTURES_FOR_MATCHDAY
  );
}

export interface PlayerScoreRow {
  playerId: string;
  name: string;
  position: string;
  league: string;
  club: string | null;
  mapped: boolean;
  /** Set when the player has left the Premier League and La Liga. He keeps what
   *  he scored before the move and earns nothing after it. */
  outsideClub: { name: string; competition: string } | null;
  teamId: string | null;
  teamName: string | null;
  isCaptain: boolean;
  isViceCaptain: boolean;
  multiplier: number;
  appearances: number;
  rawPoints: number;
  finalPoints: number;
}

/**
 * Per-player scores across the whole season, or one round. This is the primary
 * view for the league: scoring is per-player, and team totals are just sums.
 */
export async function getPlayerScores(options?: { round?: string }): Promise<PlayerScoreRow[]> {
  const db = await getDb();
  const { rules } = await getLatestScoringRules();

  const fixtureFilter = options?.round ? { matchday: options.round } : {};
  const fixtures = await db.collection<Fixture>(COLLECTIONS.fixtures).find(fixtureFilter).toArray();
  const fixtureIds = fixtures.map((f) => f._id);

  const ledgerFilter = options?.round ? { fixtureId: { $in: fixtureIds } } : {};
  const ledger = await db
    .collection<PointsLedgerEntry>(COLLECTIONS.pointsLedger)
    .find(ledgerFilter)
    .toArray();

  const players = await db.collection<Player>(COLLECTIONS.players).find({}).toArray();
  const playerMap = new Map(players.map((p) => [p._id.toString(), p]));

  const clubs = await db.collection(COLLECTIONS.clubs).find({}).toArray();
  const clubMap = new Map(clubs.map((c) => [c._id.toString(), c]));

  const squad = await db
    .collection<SquadEntry>(COLLECTIONS.squadEntries)
    .find({ isActive: true })
    .toArray();
  const squadByPlayer = new Map(squad.map((s) => [s.playerId.toString(), s]));

  const teams = await db.collection(COLLECTIONS.fantasyTeams).find({}).toArray();
  const teamMap = new Map(teams.map((t) => [t._id.toString(), t]));

  const acc = new Map<string, { raw: number; final: number; apps: number }>();
  for (const entry of ledger) {
    const key = entry.playerId.toString();
    const squadEntry = squadByPlayer.get(key);
    const { finalPoints } = squadEntry
      ? applyCaptainMultiplier(entry.rawPoints, squadEntry, rules)
      : { finalPoints: entry.rawPoints };
    const current = acc.get(key) ?? { raw: 0, final: 0, apps: 0 };
    acc.set(key, {
      raw: current.raw + entry.rawPoints,
      final: current.final + finalPoints,
      apps: current.apps + 1,
    });
  }

  // Every owned player is listed, including those yet to feature, so the page
  // doubles as a roster check — a player who scores nothing still has to show
  // the club he plays for.
  for (const entry of squad) {
    const key = entry.playerId.toString();
    if (!acc.has(key)) acc.set(key, { raw: 0, final: 0, apps: 0 });
  }

  const rows: PlayerScoreRow[] = [];
  for (const [playerId, totals] of Array.from(acc.entries())) {
    const player = playerMap.get(playerId);
    if (!player) continue;
    const squadEntry = squadByPlayer.get(playerId);
    const team = squadEntry ? teamMap.get(squadEntry.teamId.toString()) : undefined;
    const multiplier = squadEntry
      ? applyCaptainMultiplier(1, squadEntry, rules).multiplier
      : 1;

    rows.push({
      playerId,
      name: player.name,
      position: player.position,
      league: player.league,
      club: clubMap.get(player.clubId.toString())?.name ?? null,
      mapped: Boolean(player.pitchId),
      outsideClub: player.outsideClub
        ? { name: player.outsideClub.name, competition: player.outsideClub.competition }
        : null,
      teamId: team ? team._id.toString() : null,
      teamName: team ? (team.name as string) : null,
      isCaptain: squadEntry?.isCaptain ?? false,
      isViceCaptain: squadEntry?.isViceCaptain ?? false,
      multiplier,
      appearances: totals.apps,
      rawPoints: round2(totals.raw),
      finalPoints: round2(totals.final),
    });
  }

  return rows.sort((a, b) => b.finalPoints - a.finalPoints);
}

export interface LeaderboardRow {
  teamId: string;
  name: string;
  owners: string[];
  totalPoints: number;
  gameweekPoints: number;
  rank: number;
  previousRank: number | null;
  movement: number | null;
}

function rankOf(totals: Map<string, number>): Map<string, number> {
  const sorted = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
  return new Map(sorted.map(([id], i) => [id, i + 1]));
}

/**
 * Standings plus how each team moved. "Previous" is the table as it stood
 * before the latest gameweek, so the arrows answer "who gained on whom this
 * week" rather than comparing against an arbitrary snapshot.
 */
export async function getLeaderboardWithMovement(): Promise<{
  rows: LeaderboardRow[];
  latestRound: string | null;
}> {
  const db = await getDb();
  const { rules } = await getLatestScoringRules();

  const rounds = await getAvailableRounds();
  const latestRound = await getLatestRound();

  const fixtures = await db.collection<Fixture>(COLLECTIONS.fixtures).find({}).toArray();
  const latestFixtureIds = new Set(
    fixtures.filter((f) => f.matchday === latestRound).map((f) => f._id.toString())
  );

  const teams = await db.collection(COLLECTIONS.fantasyTeams).find({}).toArray();
  const squad = await db
    .collection<SquadEntry>(COLLECTIONS.squadEntries)
    .find({ isActive: true })
    .toArray();
  const ledger = await db.collection<PointsLedgerEntry>(COLLECTIONS.pointsLedger).find({}).toArray();

  const squadByPlayer = new Map(squad.map((s) => [s.playerId.toString(), s]));
  const beforeLatest = new Map<string, number>();
  const gameweek = new Map<string, number>();
  for (const team of teams) {
    beforeLatest.set(team._id.toString(), 0);
    gameweek.set(team._id.toString(), 0);
  }

  for (const entry of ledger) {
    const squadEntry = squadByPlayer.get(entry.playerId.toString());
    if (!squadEntry) continue;
    const teamKey = squadEntry.teamId.toString();
    if (!gameweek.has(teamKey)) continue;
    const { finalPoints } = applyCaptainMultiplier(entry.rawPoints, squadEntry, rules);
    if (latestFixtureIds.has(entry.fixtureId.toString())) {
      gameweek.set(teamKey, (gameweek.get(teamKey) ?? 0) + finalPoints);
    } else {
      beforeLatest.set(teamKey, (beforeLatest.get(teamKey) ?? 0) + finalPoints);
    }
  }

  // Same rule as aggregateTeamPoints (active squad, captain multiplier, whole
  // ledger), taken from the pass above instead of three more queries per team.
  const total = new Map(
    teams.map((team) => {
      const key = team._id.toString();
      return [key, round2((beforeLatest.get(key) ?? 0) + (gameweek.get(key) ?? 0))];
    })
  );

  const currentRanks = rankOf(total);
  const previousRanks = rankOf(beforeLatest);
  const hasHistory = rounds.length > 1;

  const rows: LeaderboardRow[] = teams.map((team) => {
    const key = team._id.toString();
    const rank = currentRanks.get(key) ?? 0;
    const previousRank = hasHistory ? previousRanks.get(key) ?? null : null;
    return {
      teamId: key,
      name: team.name as string,
      owners: (team.owners as string[]) ?? [],
      totalPoints: total.get(key) ?? 0,
      gameweekPoints: round2(gameweek.get(key) ?? 0),
      rank,
      previousRank,
      movement: previousRank == null ? null : previousRank - rank,
    };
  });

  return { rows: rows.sort((a, b) => a.rank - b.rank), latestRound };
}

export interface PlayerMatchRow {
  fixtureId: string;
  round: string | null;
  date: string;
  league: string;
  match: string;
  opponent: string;
  rawPoints: number;
  finalPoints: number;
  breakdown: Record<string, number>;
  minutesPlayed: number;
  rating: number | null;
  isMotm: boolean;
  /** Raw match stats, shown as a detail panel. Includes actions that carry no
   *  points today so the numbers can be inspected before a rule is added. */
  stats: Record<string, number>;
}

/** Everything one player has done this season, match by match. */
export async function getPlayerDetail(playerId: string) {
  const db = await getDb();
  const { rules } = await getLatestScoringRules();
  const _id = toObjectId(playerId);

  const player = await db.collection<Player>(COLLECTIONS.players).findOne({ _id });
  if (!player) return null;

  const squadEntry = await db
    .collection<SquadEntry>(COLLECTIONS.squadEntries)
    .findOne({ playerId: _id, isActive: true });
  const team = squadEntry
    ? await db.collection(COLLECTIONS.fantasyTeams).findOne({ _id: squadEntry.teamId })
    : null;

  const club = await db.collection(COLLECTIONS.clubs).findOne({ _id: player.clubId });
  const ledger = await db
    .collection<PointsLedgerEntry>(COLLECTIONS.pointsLedger)
    .find({ playerId: _id })
    .toArray();
  const stats = await db
    .collection<PlayerMatchStat>(COLLECTIONS.playerMatchStats)
    .find({ playerId: _id })
    .toArray();
  const statByFixture = new Map(stats.map((s) => [s.fixtureId.toString(), s]));

  const fixtures = await db.collection<Fixture>(COLLECTIONS.fixtures).find({}).toArray();
  const fixtureMap = new Map(fixtures.map((f) => [f._id.toString(), f]));
  const clubs = await db.collection(COLLECTIONS.clubs).find({}).toArray();
  const clubMap = new Map(clubs.map((c) => [c._id.toString(), c]));

  const matches: PlayerMatchRow[] = [];
  for (const entry of ledger) {
    const fixture = fixtureMap.get(entry.fixtureId.toString());
    const stat = statByFixture.get(entry.fixtureId.toString());
    const home = fixture ? clubMap.get(fixture.homeClubId.toString()) : undefined;
    const away = fixture ? clubMap.get(fixture.awayClubId.toString()) : undefined;
    const playerIsHome = home?._id.toString() === player.clubId.toString();
    const { finalPoints } = squadEntry
      ? applyCaptainMultiplier(entry.rawPoints, squadEntry, rules)
      : { finalPoints: entry.rawPoints };

    matches.push({
      fixtureId: entry.fixtureId.toString(),
      round: fixture?.matchday ?? null,
      date: fixture?.date?.toISOString?.() ?? '',
      league: fixture?.league ?? '',
      match:
        home && away
          ? `${home.name} ${fixture?.homeGoals ?? '-'}-${fixture?.awayGoals ?? '-'} ${away.name}`
          : '',
      opponent: (playerIsHome ? away?.name : home?.name) ?? '',
      rawPoints: round2(entry.rawPoints),
      finalPoints: round2(finalPoints),
      breakdown: entry.breakdown,
      minutesPlayed: stat?.minutesPlayed ?? 0,
      rating: stat?.rating ?? null,
      isMotm: stat?.isMotm ?? false,
      stats: {
        goals: stat?.goals ?? 0,
        assists: stat?.assists ?? 0,
        shotsOnTarget: stat?.shotsOnTarget ?? 0,
        chancesCreated: stat?.keyPasses ?? 0,
        dribbles: stat?.dribblesSuccess ?? 0,
        tackles: stat?.tackles ?? 0,
        interceptions: stat?.interceptions ?? 0,
        blocks: stat?.blocks ?? 0,
        clearances: stat?.clearances ?? 0,
        recoveries: stat?.ballsRecovered ?? 0,
        saves: stat?.saves ?? 0,
        goalsConceded: stat?.goalsConceded ?? 0,
        foulsCommitted: stat?.foulsCommitted ?? 0,
        yellowCards: stat?.yellowCards ?? 0,
        redCards: stat?.redCards ?? 0,
        ownGoals: stat?.ownGoals ?? 0,
        penaltiesWon: stat?.penaltiesWon ?? 0,
        penaltiesConceded: stat?.penaltiesConceded ?? 0,
        penaltiesSaved: stat?.penaltiesSaved ?? 0,
        penaltiesMissed: stat?.penaltiesMissed ?? 0,
        bigChancesMissed: stat?.bigChancesMissed ?? 0,
        bigChancesCreated: stat?.bigChancesCreated ?? 0,
        clearancesOffLine: stat?.clearancesOffLine ?? 0,
        lastManTackles: stat?.lastManTackles ?? 0,
        woodworkHits: stat?.woodworkHits ?? 0,
        errorsLeadingToGoal: stat?.errorsLeadingToGoal ?? 0,
      },
    });
  }

  matches.sort((a, b) => a.date.localeCompare(b.date));

  const multiplier = squadEntry ? applyCaptainMultiplier(1, squadEntry, rules).multiplier : 1;

  // Season totals across every recorded action, for the stat strip.
  const seasonStats: Record<string, number> = {};
  for (const m of matches) {
    for (const [k, v] of Object.entries(m.stats)) {
      seasonStats[k] = round2((seasonStats[k] ?? 0) + v);
    }
  }
  const ratings = matches.map((m) => m.rating).filter((r): r is number => r != null);
  const averageRating = ratings.length
    ? round2(ratings.reduce((a, b) => a + b, 0) / ratings.length)
    : null;
  const bestMatch = matches.reduce<PlayerMatchRow | null>(
    (best, m) => (!best || m.finalPoints > best.finalPoints ? m : best),
    null
  );

  return {
    player: {
      playerId: player._id.toString(),
      name: player.name,
      position: player.position,
      league: player.league,
      club: club?.name ?? null,
      mapped: Boolean(player.pitchId),
      outsideClub: player.outsideClub
        ? { name: player.outsideClub.name, competition: player.outsideClub.competition }
        : null,
      teamId: team ? team._id.toString() : null,
      teamName: team ? (team.name as string) : null,
      isCaptain: squadEntry?.isCaptain ?? false,
      isViceCaptain: squadEntry?.isViceCaptain ?? false,
      multiplier,
      appearances: matches.length,
      totalRaw: round2(matches.reduce((s, m) => s + m.rawPoints, 0)),
      totalPoints: round2(matches.reduce((s, m) => s + m.finalPoints, 0)),
      minutesPlayed: matches.reduce((s, m) => s + m.minutesPlayed, 0),
      averageRating,
      motmCount: matches.filter((m) => m.isMotm).length,
      bestMatch: bestMatch
        ? { round: bestMatch.round, points: bestMatch.finalPoints, match: bestMatch.match }
        : null,
      seasonStats,
    },
    matches,
  };
}

export interface StandingsHistory {
  rounds: string[];
  teams: Array<{
    teamId: string;
    name: string;
    perRound: number[];
    cumulative: number[];
  }>;
  winners: Array<{ round: string; teamName: string; points: number }>;
}

/**
 * The table as it stood after every gameweek, rather than just the current
 * snapshot. Built the same way as getLeaderboardWithMovement, except points are
 * bucketed by the fixture's round instead of collapsed into one total.
 */
export async function getStandingsHistory(): Promise<StandingsHistory> {
  const db = await getDb();
  const { rules } = await getLatestScoringRules();

  // getAvailableRounds is newest-first; a chart reads left to right.
  const rounds = (await getAvailableRounds()).slice().reverse();
  if (rounds.length === 0) return { rounds: [], teams: [], winners: [] };

  const fixtures = await db.collection<Fixture>(COLLECTIONS.fixtures).find({}).toArray();
  const roundOfFixture = new Map(fixtures.map((f) => [f._id.toString(), f.matchday ?? null]));

  const teams = await db.collection(COLLECTIONS.fantasyTeams).find({}).toArray();
  const squad = await db
    .collection<SquadEntry>(COLLECTIONS.squadEntries)
    .find({ isActive: true })
    .toArray();
  const squadByPlayer = new Map(squad.map((s) => [s.playerId.toString(), s]));
  const ledger = await db.collection<PointsLedgerEntry>(COLLECTIONS.pointsLedger).find({}).toArray();

  const roundIndex = new Map(rounds.map((r, i) => [r, i]));
  const perTeam = new Map<string, number[]>(
    teams.map((t) => [t._id.toString(), new Array(rounds.length).fill(0)])
  );

  for (const entry of ledger) {
    const squadEntry = squadByPlayer.get(entry.playerId.toString());
    if (!squadEntry) continue;
    const bucket = perTeam.get(squadEntry.teamId.toString());
    if (!bucket) continue;
    const round = roundOfFixture.get(entry.fixtureId.toString());
    const idx = round == null ? undefined : roundIndex.get(round);
    if (idx === undefined) continue;
    bucket[idx] += applyCaptainMultiplier(entry.rawPoints, squadEntry, rules).finalPoints;
  }

  const rows = teams.map((team) => {
    const key = team._id.toString();
    const perRound = (perTeam.get(key) ?? []).map(round2);
    let running = 0;
    const cumulative = perRound.map((p) => {
      running = round2(running + p);
      return running;
    });
    return { teamId: key, name: team.name as string, perRound, cumulative };
  });

  const winners = rounds.map((round, i) => {
    const best = rows.reduce((top, r) =>
      !top || r.perRound[i] > top.perRound[i] ? r : top
    );
    return { round, teamName: best.name, points: best.perRound[i] };
  })
    // A matchday nobody has scored in yet (its first game just played) has no
    // winner — without this the first team in the list "wins" on 0.
    .filter((w) => w.points > 0);

  // Present in finishing order so the legend matches the table above it.
  rows.sort(
    (a, b) => (b.cumulative[b.cumulative.length - 1] ?? 0) - (a.cumulative[a.cumulative.length - 1] ?? 0)
  );

  return { rounds, teams: rows, winners };
}
