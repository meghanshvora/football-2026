import type { AnyBulkWriteOperation } from 'mongodb';
import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import { computeMatchPoints } from '@/lib/scoring';
import { getLatestScoringRules } from '@/lib/aggregation';
import { appearanceTeamPitchId, buildEligibilityResolver } from '@/lib/eligibility';
import type { Fixture, Player, PlayerMatchStat } from '@/lib/types';

export async function recalculateAllPoints() {
  const db = await getDb();
  const { version, rules } = await getLatestScoringRules();

  const stats = await db.collection<PlayerMatchStat>(COLLECTIONS.playerMatchStats).find({}).toArray();
  const players = await db.collection<Player>(COLLECTIONS.players).find({}).toArray();
  const playerMap = new Map(players.map((p) => [p._id.toString(), p]));
  const fixtures = await db
    .collection<Fixture>(COLLECTIONS.fixtures)
    .find({}, { projection: { league: 1 } })
    .toArray();
  const fixtureLeague = new Map(fixtures.map((f) => [f._id.toString(), f.league]));
  const resolveEligibility = await buildEligibilityResolver(db);

  // One round trip per hundred lines instead of one per line: from a
  // GitHub runner to Atlas, per-line writes alone cost minutes.
  const ops: AnyBulkWriteOperation[] = [];
  let computed = 0;
  let skippedIneligible = 0;
  const errors: string[] = [];

  for (const stat of stats) {
    const player = playerMap.get(stat.playerId.toString());
    if (!player) {
      errors.push(`No player found for stat ${stat._id.toString()}`);
      continue;
    }

    // Recalculation must honour the same rule as the sync, or a stat line left
    // behind by an older ingest would mint its points back on every matchday.
    const league = fixtureLeague.get(stat.fixtureId.toString());
    if (league != null) {
      const { eligible } = resolveEligibility(appearanceTeamPitchId(stat), league);
      if (!eligible) {
        ops.push({ deleteOne: { filter: { fixtureId: stat.fixtureId, playerId: stat.playerId } } });
        skippedIneligible += 1;
        continue;
      }
    }

    const { breakdown, rawPoints } = computeMatchPoints(
      {
        ...stat,
        ownGoalHatTrick: stat.ownGoalHatTrick ?? false,
        bonusPoints: stat.bonusPoints ?? 0,
        penaltiesWon: stat.penaltiesWon ?? 0,
        penaltiesConceded: stat.penaltiesConceded ?? 0,
        errorsLeadingToGoal: stat.errorsLeadingToGoal ?? 0,
        bigChancesMissed: stat.bigChancesMissed ?? 0,
        bigChancesCreated: stat.bigChancesCreated ?? 0,
        clearancesOffLine: stat.clearancesOffLine ?? 0,
        lastManTackles: stat.lastManTackles ?? 0,
        woodworkHits: stat.woodworkHits ?? 0,
        tackles: stat.tackles ?? 0,
        interceptions: stat.interceptions ?? 0,
        blocks: stat.blocks ?? 0,
        foulsCommitted: stat.foulsCommitted ?? 0,
      },
      player.position,
      rules
    );
    ops.push({
      updateOne: {
        filter: { fixtureId: stat.fixtureId, playerId: stat.playerId },
        update: {
          $set: {
            fixtureId: stat.fixtureId,
            playerId: stat.playerId,
            rulesVersion: version,
            breakdown,
            rawPoints,
            computedAt: new Date(),
          },
        },
        upsert: true,
      },
    });
    computed += 1;
  }

  for (let i = 0; i < ops.length; i += 100) {
    await db.collection(COLLECTIONS.pointsLedger).bulkWrite(ops.slice(i, i + 100), { ordered: false });
  }

  return { computed, skippedIneligible, errors, statsTotal: stats.length };
}
