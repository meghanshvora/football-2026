import { loadEnvLocal } from './load-env';
import type { ScoringRules } from '../lib/types';

loadEnvLocal();

async function main() {
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const { DEFAULT_SCORING_RULES } = await import('../lib/scoring');
  const db = await getDb();
  const existing = await db.collection(COLLECTIONS.scoringRules).findOne({ version: 1 });
  if (existing) {
    console.log('Scoring rules v1 already exists');
    return;
  }

  const doc: Omit<ScoringRules, '_id'> = {
    version: 1,
    effectiveFrom: new Date(),
    rules: DEFAULT_SCORING_RULES,
  };

  await db.collection<Omit<ScoringRules, '_id'>>(COLLECTIONS.scoringRules).insertOne(doc as ScoringRules);
  console.log('Inserted scoring rules v1');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
