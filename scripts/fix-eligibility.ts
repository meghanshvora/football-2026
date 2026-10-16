import { loadEnvLocal } from './load-env';

loadEnvLocal();

/**
 * Removes points earned for clubs outside the Premier League and La Liga.
 *
 *   npm run fix:eligibility -- --dry-run   report only, write nothing
 *   npm run fix:eligibility                sweep, then rewrite team totals
 *
 * Reads only the database — no Pitch API requests at all — so it is safe to run
 * on a metered plan as often as needed. `npm run matchday` performs the same
 * sweep automatically; this exists for repairing data ingested before the rule.
 */
async function main() {
  const dryRun = process.argv.includes('--dry-run');

  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const {
    appearanceTeamPitchId,
    buildEligibilityResolver,
    sweepIneligibleScoring,
  } = await import('../lib/eligibility');
  const { getLeaderboard, persistTeamTotals } = await import('../lib/aggregation');
  const { LEAGUE_FULL_NAME } = await import('../lib/branding');

  console.log(`${LEAGUE_FULL_NAME}\n`);
  console.log('Eligibility rule: a player scores only while his club plays in the');
  console.log('Premier League or La Liga. Points earned before a move abroad stand.\n');

  const db = await getDb();
  const before = await getLeaderboard();

  if (dryRun) {
    const fixtures = await db.collection(COLLECTIONS.fixtures).find({}).toArray();
    const fixtureMap = new Map(fixtures.map((f) => [f._id.toString(), f]));
    const players = await db.collection(COLLECTIONS.players).find({}).toArray();
    const playerMap = new Map(players.map((p) => [p._id.toString(), p]));
    const resolve = await buildEligibilityResolver(db);
    const stats = await db.collection(COLLECTIONS.playerMatchStats).find({}).toArray();
    const ledger = await db.collection(COLLECTIONS.pointsLedger).find({}).toArray();
    const ledgerByKey = new Map(
      ledger.map((e) => [`${e.fixtureId.toString()}:${e.playerId.toString()}`, e])
    );

    const rows: string[] = [];
    for (const stat of stats) {
      const fixture = fixtureMap.get(stat.fixtureId.toString());
      if (!fixture) continue;
      const { eligible, clubName } = resolve(
        appearanceTeamPitchId(stat as never),
        fixture.league as string
      );
      if (eligible) continue;
      const entry = ledgerByKey.get(`${stat.fixtureId.toString()}:${stat.playerId.toString()}`);
      rows.push(
        `  ${playerMap.get(stat.playerId.toString())?.name ?? '?'} — ${clubName ?? 'unknown club'}` +
          ` · ${fixture.league} r${fixture.round ?? '-'} · ${(entry?.rawPoints ?? 0).toFixed(1)} raw points`
      );
    }
    console.log(`DRY RUN — ${rows.length} appearance(s) would stop scoring:`);
    rows.sort().forEach((r) => console.log(r));
    return;
  }

  const sweep = await sweepIneligibleScoring();
  console.log(`=== REMOVED (${sweep.statsDeleted} stat lines, ${sweep.ledgerDeleted} ledger entries) ===`);
  sweep.details.forEach((d) => console.log(`  ${d}`));
  if (!sweep.details.length) console.log('  nothing — every stored appearance was for a PL or La Liga club');

  if (sweep.flagged.length) {
    console.log(`\n=== PLAYER STATUS (${sweep.flagged.length}) ===`);
    sweep.flagged.forEach((f) => console.log(`  ${f}`));
  }

  await persistTeamTotals();
  const after = await getLeaderboard();
  const beforeByTeam = new Map(before.map((r) => [r.teamId, r.totalPoints]));

  console.log('\n=== STANDINGS ===');
  after.forEach((row, i) => {
    const was = beforeByTeam.get(row.teamId) ?? row.totalPoints;
    const delta = row.totalPoints - was;
    console.log(
      `${String(i + 1).padStart(2)}. ${row.name.padEnd(18)} ${row.totalPoints.toFixed(1).padStart(8)}` +
        (Math.abs(delta) > 0.001 ? `  (${delta > 0 ? '+' : ''}${delta.toFixed(1)})` : '')
    );
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
