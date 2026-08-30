import { loadEnvLocal } from './load-env';
import { COLLECTIONS } from '../lib/collections';

loadEnvLocal();

const REF_FIELDS: Record<string, string[]> = {
  [COLLECTIONS.players]: ['clubId'],
  [COLLECTIONS.fixtures]: ['homeClubId', 'awayClubId'],
  [COLLECTIONS.playerMatchStats]: ['fixtureId', 'playerId'],
  [COLLECTIONS.squadEntries]: ['teamId', 'playerId'],
  [COLLECTIONS.pointsLedger]: ['fixtureId', 'playerId'],
};

async function main() {
  const { getDb } = await import('../lib/db');
  const db = await getDb();
  let issues = 0;

  for (const [collection, fields] of Object.entries(REF_FIELDS)) {
    for (const field of fields) {
      const strings = await db.collection(collection).countDocuments({ [field]: { $type: 'string' } });
      const objectIds = await db.collection(collection).countDocuments({ [field]: { $type: 'objectId' } });
      if (strings > 0) {
        issues += strings;
        console.log(`${collection}.${field}: ${strings} string(s), ${objectIds} ObjectId(s)`);
      }
    }
  }

  console.log(issues ? `\n${issues} string ObjectId field(s) need fixing — run npm run fix:objectids` : '\nAll reference fields use BSON ObjectId.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
