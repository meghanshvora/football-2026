import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import {
  fetchLeagueMatches,
  fetchMatch,
  fetchMatchEvents,
  fetchMatchPlayerStats,
  fetchMatchesByDate,
  extractRating,
  getAppConfig,
  mapFixtureStatus,
  mapPitchStatsToPlayerMatchStat,
  type PitchMatch,
} from '@/lib/pitch-api';
import { computeMatchPoints } from '@/lib/scoring';
import { getLatestScoringRules } from '@/lib/aggregation';
import { recordPlayersSeen } from '@/lib/player-index';
import { getCompetitions } from '@/lib/competitions';
import type {
  Club,
  Competition,
  CompetitionName,
  Fixture,
  LeagueName,
  Player,
  PlayerMatchStat,
  SyncLog,
} from '@/lib/types';

export interface FixtureResult {
  statsWritten: number;
  pointsComputed: number;
  errors: string[];
}

const EMPTY: FixtureResult = { statsWritten: 0, pointsComputed: 0, errors: [] };

function defaultDate(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

async function getClubMap() {
  const db = await getDb();
  const clubs = await db.collection<Club>(COLLECTIONS.clubs).find({}).toArray();
  return new Map(clubs.map((c) => [c.pitchId, c]));
}

/**
 * European ties involve clubs outside the two leagues we seeded. Rather than
 * dropping those fixtures — which would silently lose points for our players —
 * unknown clubs are created on first sight, tagged with the competition they
 * appeared in so they never count toward the domestic squad rules.
 */
async function ensureClub(
  clubMap: Map<string, Club>,
  team: { id: string; name: string },
  competition: CompetitionName
): Promise<Club> {
  const existing = clubMap.get(team.id);
  if (existing) return existing;

  const db = await getDb();
  const doc = { pitchId: team.id, name: team.name, league: competition };
  await db
    .collection<Club>(COLLECTIONS.clubs)
    .updateOne({ pitchId: team.id }, { $setOnInsert: doc }, { upsert: true });
  const created = (await db.collection<Club>(COLLECTIONS.clubs).findOne({ pitchId: team.id }))!;
  clubMap.set(team.id, created);
  return created;
}

async function getPlayersByPitchId() {
  const db = await getDb();
  const players = await db
    .collection<Player>(COLLECTIONS.players)
    .find({ pitchId: { $ne: null } })
    .toArray();
  return new Map(players.filter((p) => p.pitchId != null).map((p) => [p.pitchId as string, p]));
}

/**
 * Ingests one finished match: upserts the fixture, writes a stat line per
 * squad-owned player, awards MOTM, and recomputes that player's ledger entry.
 *
 * `apiMatch` may come from the date feed or the league feed, neither of which
 * carries `round_name` — the caller passes `round` in when it has fetched
 * match detail.
 */
async function processFixture(
  apiMatch: PitchMatch,
  competition: Competition,
  clubMap: Map<string, Club>,
  playerByPitchId: Map<string, Player>,
  round: string | null
): Promise<FixtureResult> {
  const db = await getDb();
  const league = competition.name;

  const homeClub = await ensureClub(clubMap, apiMatch.home_team, league);
  const awayClub = await ensureClub(clubMap, apiMatch.away_team, league);

  const status = mapFixtureStatus(apiMatch.status);
  const fixtureDoc = {
    pitchId: apiMatch.id,
    league,
    date: new Date(apiMatch.time_utc ?? `${apiMatch.date ?? defaultDate()}T00:00:00Z`),
    homeClubId: homeClub._id,
    awayClubId: awayClub._id,
    homeGoals: apiMatch.score_home ?? null,
    awayGoals: apiMatch.score_away ?? null,
    status,
    round,
  };

  // `statsProcessed` is only ever set by this function, so it must not be part
  // of the $set payload or a re-sync would clobber it back to the stale read.
  const upserted = await db.collection<Fixture>(COLLECTIONS.fixtures).findOneAndUpdate(
    { pitchId: apiMatch.id },
    { $set: fixtureDoc, $setOnInsert: { statsProcessed: false, motmPitchId: null } },
    { upsert: true, returnDocument: 'after' }
  );

  const fixture = upserted as Fixture | null;
  if (!fixture) return { ...EMPTY, errors: [`Match ${apiMatch.id}: fixture upsert returned nothing`] };

  if (status !== 'finished') return EMPTY;

  const [playerStats, events] = await Promise.all([
    fetchMatchPlayerStats(apiMatch.id),
    fetchMatchEvents(apiMatch.id),
  ]);

  // The searchable index is built only from the two domestic leagues: it is
  // what decides a player's league and club for squad-eligibility, and a
  // European appearance says nothing about either.
  if (competition.domestic) {
    await recordPlayersSeen(playerStats, league as LeagueName);
  }

  // MOTM: highest match rating across both squads. A `motm` entry in
  // league-config.json overrides this afterwards, during applyLeagueConfig.
  let motmPitchId: string | null = null;
  let bestRating = -Infinity;
  for (const row of playerStats) {
    const rating = extractRating(row);
    if (rating != null && rating > bestRating) {
      bestRating = rating;
      motmPitchId = row.player.id;
    }
  }

  await db
    .collection<Fixture>(COLLECTIONS.fixtures)
    .updateOne({ _id: fixture._id }, { $set: { motmPitchId } });

  const { version, rules } = await getLatestScoringRules();
  let statsWritten = 0;
  let pointsComputed = 0;
  const errors: string[] = [];

  for (const row of playerStats) {
    // Resolve our player FIRST: position must come from our record, because
    // Pitch returns position_id: null on every row.
    const internalPlayer = playerByPitchId.get(row.player.id);
    if (!internalPlayer) continue;

    const isHome = row.team_id === apiMatch.home_team.id;
    const teamGoalsConceded = isHome ? (apiMatch.score_away ?? 0) : (apiMatch.score_home ?? 0);

    const mapped = mapPitchStatsToPlayerMatchStat(
      row,
      internalPlayer.position,
      teamGoalsConceded,
      events
    );
    mapped.isMotm = row.player.id === motmPitchId;

    // Only API-derived fields go in $set. The manual fields (penalties, forced
    // MOTM, own-goal hat-trick, bonus) are owned by league-config.json, so a
    // re-sync must not wipe them — hence $setOnInsert for their defaults.
    await db.collection(COLLECTIONS.playerMatchStats).updateOne(
      { fixtureId: fixture._id, playerId: internalPlayer._id },
      {
        $set: {
          fixtureId: fixture._id,
          playerId: internalPlayer._id,
          ...mapped,
        },
        $setOnInsert: { ownGoalHatTrick: false, bonusPoints: 0, bonusNote: null },
      },
      { upsert: true }
    );
    statsWritten += 1;

    if (mapped.ownGoals >= 3) {
      errors.push(
        `${internalPlayer.name} scored ${mapped.ownGoals} own goals in match ${apiMatch.id} — add an "own_goal_hattrick" entry to league-config.json to apply the -30`
      );
    }

    const existingManual = await db
      .collection<PlayerMatchStat>(COLLECTIONS.playerMatchStats)
      .findOne({ fixtureId: fixture._id, playerId: internalPlayer._id });

    const { breakdown, rawPoints } = computeMatchPoints(
      {
        ...mapped,
        penaltiesSaved: existingManual?.penaltiesSaved ?? 0,
        penaltiesMissed: existingManual?.penaltiesMissed ?? 0,
        ownGoalHatTrick: existingManual?.ownGoalHatTrick ?? false,
        bonusPoints: existingManual?.bonusPoints ?? 0,
      },
      internalPlayer.position,
      rules
    );
    await db.collection(COLLECTIONS.pointsLedger).updateOne(
      { fixtureId: fixture._id, playerId: internalPlayer._id },
      {
        $set: {
          fixtureId: fixture._id,
          playerId: internalPlayer._id,
          rulesVersion: version,
          breakdown,
          rawPoints,
          computedAt: new Date(),
        },
      },
      { upsert: true }
    );
    pointsComputed += 1;
  }

  await db
    .collection<Fixture>(COLLECTIONS.fixtures)
    .updateOne({ _id: fixture._id }, { $set: { statsProcessed: true } });

  return { statsWritten, pointsComputed, errors };
}

async function openSyncLog(date: string, mode: 'date' | 'season') {
  const db = await getDb();
  const logId = new ObjectId();
  await db.collection(COLLECTIONS.syncLogs).insertOne({
    _id: logId,
    date,
    mode,
    startedAt: new Date(),
    fixturesProcessed: 0,
    statsWritten: 0,
    pointsComputed: 0,
    errors: [],
    success: false,
  } as never);
  return logId;
}

async function closeSyncLog(logId: ObjectId, totals: Omit<SyncLog, '_id' | 'date' | 'startedAt'>) {
  const db = await getDb();
  await db
    .collection(COLLECTIONS.syncLogs)
    .updateOne({ _id: logId }, { $set: { ...totals, finishedAt: new Date() } });
}

async function runBatched(
  matches: Array<{ match: PitchMatch; competition: Competition; round: string | null }>,
  clubMap: Map<string, Club>,
  playerByPitchId: Map<string, Player>,
  onProgress?: (msg: string) => void
) {
  let fixturesProcessed = 0;
  let statsWritten = 0;
  let pointsComputed = 0;
  const errors: string[] = [];

  for (let i = 0; i < matches.length; i += 5) {
    const batch = matches.slice(i, i + 5);
    const results = await Promise.all(
      batch.map(async ({ match, competition, round }) => {
        try {
          const result = await processFixture(match, competition, clubMap, playerByPitchId, round);
          onProgress?.(
            `  ${match.home_team.name} ${match.score_home ?? '-'}-${match.score_away ?? '-'} ${match.away_team.name}` +
              ` (${result.statsWritten} owned players)`
          );
          return result;
        } catch (err) {
          return { ...EMPTY, errors: [`Match ${match.id}: ${String(err)}`] };
        }
      })
    );
    for (const result of results) {
      fixturesProcessed += 1;
      statsWritten += result.statsWritten;
      pointsComputed += result.pointsComputed;
      errors.push(...result.errors);
    }
  }

  return { fixturesProcessed, statsWritten, pointsComputed, errors };
}

/**
 * Pulls every finished match of the configured season that has not already been
 * processed. This is the matchday workflow: two league requests to see
 * everything, then three requests per genuinely new fixture.
 */
export async function runSeasonSync(options?: {
  round?: string;
  force?: boolean;
  dryRun?: boolean;
  onProgress?: (msg: string) => void;
}) {
  const { onProgress } = options ?? {};
  const config = await getAppConfig();
  if (!config.laLigaLeagueId || !config.premierLeagueId) {
    throw new Error('League IDs not configured. Run `npm run seed:leagues` first.');
  }

  const db = await getDb();
  const competitions = await getCompetitions();

  const processed = new Set(
    (
      await db
        .collection<Fixture>(COLLECTIONS.fixtures)
        .find({ statsProcessed: true }, { projection: { pitchId: 1 } })
        .toArray()
    ).map((f) => f.pitchId)
  );

  const candidates: Array<{ match: PitchMatch; competition: Competition; round: string | null }> = [];

  for (const competition of competitions) {
    let all: PitchMatch[];
    try {
      all = await fetchLeagueMatches(competition.pitchId, config.season);
    } catch (err) {
      onProgress?.(`${competition.name}: unavailable (${String(err)})`);
      continue;
    }

    const finished = all.filter((m) => m.status === 'finished');
    const pending = options?.force ? finished : finished.filter((m) => !processed.has(m.id));

    if (all.length === 0) {
      // Pitch lists the competition but has published no fixtures for this
      // season yet — normal for European competitions early on.
      onProgress?.(`${competition.name}: no fixtures published for ${config.season} yet`);
      continue;
    }
    onProgress?.(
      `${competition.name}: ${all.length} matches, ${finished.length} finished, ${pending.length} to ingest`
    );

    for (const match of pending) {
      // round_name only exists on the match resource, not the league list.
      let round: string | null = null;
      try {
        round = (await fetchMatch(match.id)).round_name ?? null;
      } catch {
        // Round is presentational; a failure here must not block scoring.
      }
      if (options?.round && round !== options.round) continue;
      candidates.push({ match, competition, round });
    }
  }

  if (options?.dryRun) {
    onProgress?.(`DRY RUN — ${candidates.length} fixtures would be ingested, nothing written`);
    return {
      date: config.season,
      dryRun: true,
      fixturesProcessed: candidates.length,
      statsWritten: 0,
      pointsComputed: 0,
      errors: [],
      success: true,
    };
  }

  const logId = await openSyncLog(config.season, 'season');
  try {
    const [clubMap, playerByPitchId] = await Promise.all([getClubMap(), getPlayersByPitchId()]);
    const totals = await runBatched(candidates, clubMap, playerByPitchId, onProgress);
    const success = totals.errors.length === 0;
    await closeSyncLog(logId, { ...totals, success });
    return { date: config.season, dryRun: false, ...totals, success };
  } catch (err) {
    await closeSyncLog(logId, {
      fixturesProcessed: 0,
      statsWritten: 0,
      pointsComputed: 0,
      errors: [String(err)],
      success: false,
    });
    throw err;
  }
}

/** Single-day sync, kept for spot-fixing one matchday without rescanning the season. */
export async function runSync(options?: { date?: string; pitchMatchId?: string }) {
  const date = options?.date ?? defaultDate();
  const config = await getAppConfig();
  if (!config.laLigaLeagueId || !config.premierLeagueId) {
    throw new Error('League IDs not configured. Run `npm run seed:leagues` first.');
  }

  const logId = await openSyncLog(date, 'date');
  try {
    const [clubMap, playerByPitchId] = await Promise.all([getClubMap(), getPlayersByPitchId()]);

    const enabledIds = new Set((await getCompetitions()).map((c) => c.pitchId));
    let matches = (await fetchMatchesByDate(date)).filter((f) => f.league?.id && enabledIds.has(f.league.id));
    if (options?.pitchMatchId) {
      matches = matches.filter((f) => f.id === options.pitchMatchId);
    }

    const competitions = await getCompetitions();
    const byPitchId = new Map(competitions.map((c) => [c.pitchId, c]));
    const candidates: Array<{ match: PitchMatch; competition: Competition; round: string | null }> = [];
    for (const match of matches) {
      const competition = match.league?.id ? byPitchId.get(match.league.id) : undefined;
      if (!competition) continue;
      let round: string | null = null;
      try {
        round = (await fetchMatch(match.id)).round_name ?? null;
      } catch {
        // Non-fatal, see runSeasonSync.
      }
      candidates.push({ match, competition, round });
    }

    const totals = await runBatched(candidates, clubMap, playerByPitchId);
    const success = totals.errors.length === 0;
    await closeSyncLog(logId, { ...totals, success });
    return { date, ...totals, success };
  } catch (err) {
    await closeSyncLog(logId, {
      fixturesProcessed: 0,
      statsWritten: 0,
      pointsComputed: 0,
      errors: [String(err)],
      success: false,
    });
    throw err;
  }
}
