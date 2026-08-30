import { ObjectId } from 'mongodb';
import { loadEnvLocal } from './load-env';
import { COLLECTIONS } from '../lib/collections';
import { isObjectIdString } from '../lib/object-id';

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
  let fixed = 0;

  for (const [collection, fields] of Object.entries(REF_FIELDS)) {
    const stringDocs = await db
      .collection(collection)
      .find({
        $or: fields.map((field) => ({ [field]: { $type: 'string' } })),
      })
      .toArray();

    for (const doc of stringDocs) {
      const update: Record<string, ObjectId> = {};
      for (const field of fields) {
        const value = doc[field];
        if (isObjectIdString(value)) {
          update[field] = new ObjectId(value);
        }
      }
      if (Object.keys(update).length === 0) continue;
      await db.collection(collection).updateOne({ _id: doc._id }, { $set: update });
      fixed += 1;
      console.log(`Fixed ${collection} doc=${doc._id}: ${Object.keys(update).join(', ')}`);
    }
  }

  console.log(fixed ? `\nFixed ${fixed} document(s).` : '\nNo string ObjectId fields found — database is clean.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
