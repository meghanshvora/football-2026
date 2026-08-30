import { loadEnvLocal } from './load-env';

loadEnvLocal();

/** High-confidence Pitch ID mappings (verified via lookup or exact cross-league match). */
const CONFIDENT_MAPPINGS: Record<string, string> = {
  'Abde Ezzalzouli': 'p_0viVgr', // Abdessamad Ezzalzouli
  'Ademola Lookman': 'p_3YQnUi',
  'Anthony Gordon': 'p_0vTa4b',
  'Bernardo Silva': 'p_0bZqpK',
  'Denzel Dumfries': 'p_1NThn7',
  'Gabriel Magalhães': 'p_2siSV9', // Gabriel
  'Joe Willock': 'p_12ZKIz', // Joseph Willock
  'Jérémy Jacquet': 'p_3HKHHt',
  'Karim Adeyemi': 'p_2csCfX',
  'Marc Cucurella': 'p_3JsBVj',
  'Martín Zubimendi': 'p_13eOCu',
  'Nathan Saliba': 'p_1PnM8v',
  'Nicolas Pépé': 'p_4BqgCG',
  'Pablo Fornals': 'p_07P7O9',
  'Piero Hincapié': 'p_4aXTsg',
  'Trent Alexander-Arnold': 'p_1xr5Cw',
  'Víctor Muñoz': 'p_3sJ0Ji',
  'Yan Diomande': 'p_1SIUEE',
};

async function main() {
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const db = await getDb();

  let applied = 0;
  let skipped = 0;

  for (const [name, pitchId] of Object.entries(CONFIDENT_MAPPINGS)) {
    const player = await db.collection(COLLECTIONS.players).findOne({ name });
    if (!player) {
      console.log(`SKIP (not in DB): ${name}`);
      skipped += 1;
      continue;
    }
    if (player.pitchId) {
      console.log(`SKIP (already mapped): ${name} -> ${player.pitchId}`);
      skipped += 1;
      continue;
    }
    await db.collection(COLLECTIONS.players).updateOne({ _id: player._id }, { $set: { pitchId } });
    console.log(`✓ ${name} -> ${pitchId}`);
    applied += 1;
  }

  const mapped = await db.collection(COLLECTIONS.players).countDocuments({ pitchId: { $ne: null } });
  const unmapped = await db.collection(COLLECTIONS.players).countDocuments({ pitchId: null });
  console.log(`\nApplied ${applied}, skipped ${skipped}`);
  console.log(`Total: mapped ${mapped}, unmapped ${unmapped}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
