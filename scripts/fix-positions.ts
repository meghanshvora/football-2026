import { loadEnvLocal } from './load-env';
import { POSITION_CORRECTIONS } from './auction-data';

loadEnvLocal();

/**
 * Reconciles player positions in Mongo with the auction Excel, which is the
 * source of truth. Position drives goal value (GK 10 / DEF 6 / MID 5 / FWD 4),
 * clean-sheet value and whether the goals-conceded penalty applies, so a wrong
 * position silently mis-scores every match that player features in.
 */
async function main() {
  const apply = process.argv.includes('--apply');
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const db = await getDb();

  let changed = 0;
  let alreadyCorrect = 0;
  const missing: string[] = [];

  for (const [name, expected] of Object.entries(POSITION_CORRECTIONS)) {
    const player = await db.collection(COLLECTIONS.players).findOne({ name });
    if (!player) {
      missing.push(name);
      continue;
    }
    if (player.position === expected) {
      alreadyCorrect += 1;
      continue;
    }
    console.log(`${apply ? '✓' : '·'} ${name}: ${player.position} -> ${expected}`);
    if (apply) {
      await db
        .collection(COLLECTIONS.players)
        .updateOne({ _id: player._id }, { $set: { position: expected } });
    }
    changed += 1;
  }

  if (missing.length) {
    console.log(`\nNot found in DB (${missing.length}): ${missing.join(', ')}`);
  }
  console.log(
    `\n${apply ? 'Applied' : 'Would change'} ${changed}, already correct ${alreadyCorrect}`
  );

  if (apply && changed > 0) {
    console.log('\nRecomputing points ledger under corrected positions...');
    const { recalculateAllPoints } = await import('../lib/recalculate');
    const result = await recalculateAllPoints();
    console.log(`Recomputed ${result.computed}/${result.statsTotal} stat lines`);
    result.errors.forEach((e) => console.log(`  ! ${e}`));
  } else if (!apply) {
    console.log('\nDry run. Re-run with --apply to write.');
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
