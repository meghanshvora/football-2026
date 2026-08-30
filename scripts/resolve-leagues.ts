import { loadEnvLocal } from './load-env';
import type { AppConfig } from '../lib/types';

loadEnvLocal();

async function main() {
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const { resolveLeagueIdByName } = await import('../lib/pitch-api');
  const season = process.env.PITCH_API_SEASON ?? '2026/2027';
  console.log(`Resolving Pitch league IDs for season ${season}...`);

  const laLigaLeagueId = await resolveLeagueIdByName('La Liga');
  const premierLeagueId = await resolveLeagueIdByName('Premier League');

  const config: AppConfig = {
    _id: 'app_config',
    season,
    laLigaLeagueId,
    premierLeagueId,
    updatedAt: new Date(),
  };

  const db = await getDb();
  await db.collection<AppConfig>(COLLECTIONS.config).replaceOne({ _id: 'app_config' }, config, {
    upsert: true,
  });

  console.log('Stored config:', config);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
