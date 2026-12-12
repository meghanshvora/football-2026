import { loadEnvLocal } from './load-env';

loadEnvLocal();

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
}

function pad(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s.padEnd(n);
}

function fmt(n: number) {
  return (n >= 0 ? ' ' : '') + n.toFixed(1);
}

/**
 * The after-every-matchday command.
 *
 *   npm run matchday                 ingest everything newly finished, then report
 *   npm run matchday -- --round 2    limit ingest to one gameweek
 *   npm run matchday -- --dry-run    show what would be ingested, write nothing
 *   npm run matchday -- --force      re-ingest fixtures already processed
 */
async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const force = process.argv.includes('--force');
  const round = arg('round');

  const { runSeasonSync } = await import('../lib/sync');
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const { getLeaderboard, getPlayerScores, persistTeamTotals } = await import('../lib/aggregation');
  const { applyLeagueConfig } = await import('../lib/league-config');
  const { recalculateAllPoints } = await import('../lib/recalculate');
  const { sweepIneligibleScoring } = await import('../lib/eligibility');
  const { auditSquads, markBackfilled, playersNeedingBackfill, syncPlayerClubs } = await import(
    '../lib/audit'
  );
  const { LEAGUE_FULL_NAME } = await import('../lib/branding');
  const { ensureCompetitionsConfigured } = await import('../lib/competitions');

  const { ensureIndexes } = await import('../lib/indexes');

  console.log(`${LEAGUE_FULL_NAME}\n`);
  if (!dryRun) await ensureIndexes(await getDb());
  const comps = await ensureCompetitionsConfigured();
  console.log(
    `Competitions: ${comps.filter((c) => c.enabled).map((c) => c.name).join(', ')}\n`
  );
  console.log('=== SYNC ===');
  const sync = await runSeasonSync({ round, force, dryRun, onProgress: (m) => console.log(m) });
  console.log(
    `\nfixtures ${sync.fixturesProcessed} · stat lines ${sync.statsWritten} · ledger entries ${sync.pointsComputed}`
  );
  if (sync.ineligible.length) {
    console.log(`\n=== NOT SCORED — OUTSIDE PL/LA LIGA (${sync.ineligible.length}) ===`);
    sync.ineligible.forEach((m) => console.log(`  ${m}`));
  }
  sync.errors.forEach((e) => console.log(`  ! ${e}`));

  if (dryRun) return;

  // A player who had no minutes could not be resolved to a Pitch ID before. Now
  // that fresh matches are in, they may be resolvable — and if any newly map,
  // their already-processed fixtures need a second pass to pick up their stats.
  const db = await getDb();
  const { searchIndexedPlayers } = await import('../lib/player-index');
  const unmapped = await db.collection(COLLECTIONS.players).find({ pitchId: null }).toArray();
  const newlyMapped: string[] = [];

  for (const player of unmapped) {
    const hits = await searchIndexedPlayers(player.name, player.league);
    if (hits.length === 1 && (hits[0].method === 'exact' || hits[0].method === 'normalized')) {
      await db
        .collection(COLLECTIONS.players)
        .updateOne({ _id: player._id }, { $set: { pitchId: hits[0].id } });
      newlyMapped.push(`${player.name} -> ${hits[0].id}`);
    }
  }

  if (newlyMapped.length) {
    console.log(`\n=== NEWLY LINKED (${newlyMapped.length}) ===`);
    newlyMapped.forEach((m) => console.log(`  ${m}`));
  }

  // Anyone linked but never swept — newly linked above, or added by hand with a
  // Pitch ID already known — needs one pass over the fixtures we already
  // processed, otherwise the matches they played before we knew them are lost.
  const pending = await playersNeedingBackfill();
  if (pending.length) {
    console.log(`\n=== BACK-FILL (${pending.length} players) ===`);
    console.log(`  ${pending.map((p) => p.name).join(', ')}`);
    try {
      const backfill = await runSeasonSync({ force: true });
      console.log(`  re-read ${backfill.fixturesProcessed} fixtures, ${backfill.statsWritten} stat lines`);
      await markBackfilled();
    } catch (err) {
      console.log(`  ! back-fill failed, re-run to retry: ${String(err)}`);
    }
  }

  // Transfers move players between clubs and, in this dataset, between the two
  // leagues — which changes the per-league and per-club squad checks.
  const clubSync = await syncPlayerClubs();
  if (clubSync.updated > 0) {
    console.log(`\n=== CLUB CHANGES (${clubSync.updated}) ===`);
    clubSync.details.forEach((d) => console.log(`  ${d}`));
  }

  // league-config.json is the only hand-edited input: captains and the things
  // Pitch cannot report. Apply it, then recompute so it lands in the ledger.
  console.log('\n=== LEAGUE CONFIG ===');
  const applied = await applyLeagueConfig();
  console.log(
    `captain roles set ${applied.captainsSet} · manual adjustments ${applied.adjustmentsApplied}`
  );
  applied.warnings.forEach((w) => console.log(`  ! ${w}`));

  const recalc = await recalculateAllPoints();
  console.log(`recomputed ${recalc.computed}/${recalc.statsTotal} stat lines`);
  recalc.errors.forEach((e) => console.log(`  ! ${e}`));

  // Only Premier League and La Liga clubs score. European fixtures bring in
  // clubs from leagues we do not run, so anything a transferred-out player did
  // for his new club is swept before totals are written. Pure database work —
  // no extra Pitch requests.
  const sweep = await sweepIneligibleScoring();
  if (sweep.statsDeleted || sweep.ledgerDeleted || sweep.flagged.length) {
    console.log('\n=== ELIGIBILITY SWEEP ===');
    sweep.details.forEach((d) => console.log(`  ${d}`));
    sweep.flagged.forEach((f) => console.log(`  ${f}`));
    console.log(
      `  removed ${sweep.statsDeleted} stat lines and ${sweep.ledgerDeleted} ledger entries`
    );
  }

  console.log('\n=== LEADERBOARD ===');
  await persistTeamTotals();
  console.log('team totals saved');

  const stillUnmapped = await db.collection(COLLECTIONS.players).find({ pitchId: null }).toArray();
  if (stillUnmapped.length) {
    console.log(`\n=== UNMAPPED — SCORING 0 (${stillUnmapped.length}) ===`);
    stillUnmapped.forEach((p) => console.log(`  ${p.name} (${p.league}, ${p.position})`));
    console.log('  None of these have appeared in a finished match, so Pitch has no ID for them.');
    console.log('  They link themselves automatically the first time they play.');
  }

  console.log('\n=== SQUAD RULES ===');
  const audits = await auditSquads();
  for (const a of audits) {
    const top = a.clubCounts[0];
    console.log(
      `${a.name.padEnd(16)} ${String(a.total).padStart(2)} players · ${a.GK}GK ${a.DEF}DEF ${a.MID}MID ${a.FWD}FWD · ` +
        `${a.laLiga} LaLiga / ${a.premierLeague} PL · most from one club: ${top ? `${top.count} ${top.club}` : '-'}`
    );
    console.log(`${''.padEnd(16)} C: ${a.captain ?? '—'} · VC: ${a.viceCaptain ?? '—'}`);
    if (a.disqualified) console.log(`${''.padEnd(16)} !! DISQUALIFIED — under 18 players`);
    a.violations.forEach((v) => console.log(`${''.padEnd(16)} ! ${v}`));
  }

  console.log('\n=== TEAM STANDINGS ===');
  const leaderboard = await getLeaderboard();
  leaderboard.forEach((row, i) => {
    console.log(`${String(i + 1).padStart(2)}. ${pad(row.name, 18)} ${fmt(row.totalPoints).padStart(8)}`);
  });

  const players = await getPlayerScores({ round });
  const owned = players.filter((p) => p.teamName);

  console.log(`\n=== PLAYER SCORES${round ? ` — ROUND ${round}` : ''} ===`);
  console.log(`${pad('PLAYER', 24)} ${pad('POS', 4)} ${pad('OWNER', 16)} ${'APP'.padStart(4)} ${'RAW'.padStart(8)} ${'FINAL'.padStart(8)}`);
  console.log('-'.repeat(70));
  for (const p of owned) {
    const badge = p.isCaptain ? ' (C)' : p.isViceCaptain ? ' (V)' : '';
    console.log(
      `${pad(p.name + badge, 24)} ${pad(p.position, 4)} ${pad(p.teamName ?? '', 16)} ${String(p.appearances).padStart(4)} ${fmt(p.rawPoints).padStart(8)} ${fmt(p.finalPoints).padStart(8)}`
    );
  }
  console.log(`\n${owned.length} owned players scored.`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
