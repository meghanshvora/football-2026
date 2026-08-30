import { loadEnvLocal } from './load-env';
import type { Club, LeagueName } from '../lib/types';

loadEnvLocal();

async function seedLeagueClubs(leagueId: string, season: string, leagueName: LeagueName) {
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const { fetchLeagueTeams } = await import('../lib/pitch-api');
  const db = await getDb();
  const teams = await fetchLeagueTeams(leagueId, season);
  let upserted = 0;

  for (const item of teams) {
    const doc: Omit<Club, '_id'> = {
      pitchId: item.id,
      name: item.name,
      league: leagueName,
    };

    await db.collection<Omit<Club, '_id'>>(COLLECTIONS.clubs).updateOne(
      { pitchId: doc.pitchId },
      { $set: doc },
      { upsert: true }
    );
    upserted += 1;
  }

  return upserted;
}

async function main() {
  const { getAppConfig } = await import('../lib/pitch-api');
  const config = await getAppConfig();
  if (!config.laLigaLeagueId || !config.premierLeagueId) {
    throw new Error('Run scripts/resolve-leagues.ts first to store league IDs');
  }

  console.log('Seeding clubs from Pitch API...');
  const laLigaCount = await seedLeagueClubs(config.laLigaLeagueId, config.season, 'La Liga');
  const plCount = await seedLeagueClubs(config.premierLeagueId, config.season, 'Premier League');
  console.log(`Upserted ${laLigaCount} La Liga clubs and ${plCount} Premier League clubs`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
