import { loadEnvLocal } from './load-env';
import type { ScoringRules } from '../lib/types';

loadEnvLocal();

async function main() {
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const { DEFAULT_SCORING_RULES } = await import('../lib/scoring');
  const db = await getDb();
  // Rules are versioned so a mid-season change is explicit and auditable
  // rather than silently rewriting history.
  const latest = await db
    .collection(COLLECTIONS.scoringRules)
    .find({})
    .sort({ version: -1 })
    .limit(1)
    .next();

  if (latest && JSON.stringify(latest.rules) === JSON.stringify(DEFAULT_SCORING_RULES)) {
    console.log(`Scoring rules v${latest.version} already match the code — nothing to do`);
    return;
  }

  const version = (latest?.version ?? 0) + 1;
  const doc: Omit<ScoringRules, '_id'> = {
    version,
    effectiveFrom: new Date(),
    rules: DEFAULT_SCORING_RULES,
  };

  await db.collection<Omit<ScoringRules, '_id'>>(COLLECTIONS.scoringRules).insertOne(doc as ScoringRules);
  console.log(`Inserted scoring rules v${version}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
