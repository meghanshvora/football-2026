import { NextRequest, NextResponse } from 'next/server';
import { runSeasonSync } from '@/lib/sync';
import { applyLeagueConfig } from '@/lib/league-config';
import { recalculateAllPoints } from '@/lib/recalculate';
import { sweepIneligibleScoring } from '@/lib/eligibility';
import { markBackfilled, playersNeedingBackfill, syncPlayerClubs } from '@/lib/audit';
import { persistTeamTotals } from '@/lib/aggregation';
import { ensureCompetitionsConfigured } from '@/lib/competitions';
import { searchIndexedPlayers } from '@/lib/player-index';
import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import { isManageAuthorized } from '@/lib/manage-auth';
import type { Player } from '@/lib/types';

/**
 * Vercel's Hobby plan caps a function at 60s. An incremental matchday (roughly
 * 10 fixtures, 3 Pitch calls each) fits comfortably; a cold full-season import
 * does not, which is why the deployment guide has you run the first import
 * locally.
 */
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  if (!isManageAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const round = request.nextUrl.searchParams.get('round') ?? undefined;
  const force = request.nextUrl.searchParams.get('force') === 'true';
  const log: string[] = [];

  try {
    const comps = await ensureCompetitionsConfigured();
    log.push(`Competitions: ${comps.filter((c) => c.enabled).map((c) => c.name).join(', ')}`);

    const sync = await runSeasonSync({ round, force, onProgress: (m) => log.push(m) });

    // Players who have just made their first appearance become linkable now.
    const db = await getDb();
    const unmapped = await db.collection<Player>(COLLECTIONS.players).find({ pitchId: null }).toArray();
    const newlyMapped: string[] = [];
    for (const player of unmapped) {
      const hits = await searchIndexedPlayers(player.name, player.league);
      if (hits.length === 1 && (hits[0].method === 'exact' || hits[0].method === 'normalized')) {
        await db
          .collection<Player>(COLLECTIONS.players)
          .updateOne({ _id: player._id }, { $set: { pitchId: hits[0].id } });
        newlyMapped.push(player.name);
      }
    }
    if (newlyMapped.length) log.push(`Newly linked: ${newlyMapped.join(', ')}`);

    const pending = await playersNeedingBackfill();
    if (pending.length) {
      log.push(`Back-filling ${pending.length}: ${pending.map((p) => p.name).join(', ')}`);
      try {
        const backfill = await runSeasonSync({ force: true });
        log.push(`Back-filled ${backfill.statsWritten} stat lines`);
        await markBackfilled();
      } catch (err) {
        log.push(`Back-fill failed, press sync again to retry: ${String(err)}`);
      }
    }

    const clubs = await syncPlayerClubs();
    if (clubs.updated) log.push(`Updated ${clubs.updated} player club records`);

    const applied = await applyLeagueConfig();
    log.push(...applied.warnings.map((w) => `Warning: ${w}`));

    const recalc = await recalculateAllPoints();
    log.push(`Recomputed ${recalc.computed}/${recalc.statsTotal} stat lines`);

    // Only Premier League and La Liga clubs score, so anything a player did for
    // a club outside those two leagues is stripped before totals are written.
    // Database-only — it costs no Pitch requests.
    const sweep = await sweepIneligibleScoring();
    if (sync.ineligible.length) log.push(...sync.ineligible);
    log.push(...sweep.details, ...sweep.flagged);

    await persistTeamTotals();
    log.push('Leaderboard totals saved');

    const stillUnmapped = await db
      .collection<Player>(COLLECTIONS.players)
      .countDocuments({ pitchId: null });

    return NextResponse.json({
      ok: true,
      fixturesProcessed: sync.fixturesProcessed,
      statsWritten: sync.statsWritten,
      pointsComputed: sync.pointsComputed,
      ineligible: [...sync.ineligible, ...sweep.details],
      newlyMapped,
      stillUnmapped,
      errors: sync.errors,
      log,
    });
  } catch (err) {
    return NextResponse.json({ error: String(err), log }, { status: 500 });
  }
}
