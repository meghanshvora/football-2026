import { loadEnvLocal } from './load-env';

loadEnvLocal();

/**
 * Rewrites stored fixture rounds into plain numbers (Pitch's "League Stage -
 * Round 3" becomes "3"), then assigns every fixture its League / Europe
 * matchday key. Database only — no Pitch requests.
 *
 *   npm run fix:rounds -- --dry-run   report only
 *   npm run fix:rounds                apply
 */
async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const { normalizeRound } = await import('../lib/rounds');

  const db = await getDb();
  const fixtures = db.collection(COLLECTIONS.fixtures);
  const rows = await fixtures
    .find({ round: { $ne: null } }, { projection: { round: 1, league: 1 } })
    .toArray();

  const changes = new Map<string, { to: string; ids: unknown[]; leagues: Set<string> }>();
  for (const row of rows) {
    const to = normalizeRound(row.round as string);
    if (!to || to === row.round) continue;
    const entry = changes.get(row.round) ?? { to, ids: [], leagues: new Set<string>() };
    entry.ids.push(row._id);
    entry.leagues.add(String(row.league));
    changes.set(row.round, entry);
  }

  if (!changes.size) console.log('All fixture rounds are already plain numbers.');

  for (const [from, { to, ids, leagues }] of Array.from(changes.entries())) {
    console.log(`"${from}" -> "${to}"  (${ids.length} fixtures, ${Array.from(leagues).join(', ')})`);
    if (!dryRun) await fixtures.updateMany({ _id: { $in: ids as never[] } }, { $set: { round: to } });
  }
  if (dryRun) {
    console.log('\nDRY RUN — nothing written');
    return;
  }
  const { refreshMatchdays } = await import('../lib/matchdays');
  console.log(`Matchday keys updated on ${await refreshMatchdays(db)} fixtures.`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
