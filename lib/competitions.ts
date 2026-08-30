import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import { getAppConfig } from '@/lib/pitch-api';
import type { Competition } from '@/lib/types';

/**
 * Competitions beyond the two domestic leagues.
 *
 * Pitch carries Champions/Europa/Conference League, but as of the 2026/2027
 * season it has published **no fixtures** for any of them — only 2025/2026,
 * which is complete. They are listed here disabled-but-known so that the moment
 * Pitch starts publishing, enabling one line starts scoring them. Pitch has no
 * domestic cups at all (no FA Cup, Carabao or Copa del Rey), so those cannot be
 * scored from this provider at any point.
 */
export const KNOWN_EUROPEAN_COMPETITIONS: Array<Omit<Competition, 'enabled'>> = [
  { pitchId: 'l_0bfbkO', name: 'Champions League', domestic: false },
  { pitchId: 'l_38d9HA', name: 'Europa League', domestic: false },
  { pitchId: 'l_2WZ2tt', name: 'Conference League', domestic: false },
];

/**
 * The competition list, defaulting to the two domestic leagues plus the three
 * European ones (enabled — they simply return nothing until Pitch has data).
 */
export async function getCompetitions(): Promise<Competition[]> {
  const config = await getAppConfig();
  if (config.competitions?.length) return config.competitions.filter((c) => c.enabled);

  return [
    { pitchId: config.premierLeagueId, name: 'Premier League', domestic: true, enabled: true },
    { pitchId: config.laLigaLeagueId, name: 'La Liga', domestic: true, enabled: true },
    ...KNOWN_EUROPEAN_COMPETITIONS.map((c) => ({ ...c, enabled: true })),
  ].filter((c) => c.pitchId && c.enabled);
}

/** Writes the default competition list into config so it can be edited later. */
export async function ensureCompetitionsConfigured(): Promise<Competition[]> {
  const db = await getDb();
  const config = await getAppConfig();
  if (config.competitions?.length) return config.competitions;

  const competitions: Competition[] = [
    { pitchId: config.premierLeagueId, name: 'Premier League', domestic: true, enabled: true },
    { pitchId: config.laLigaLeagueId, name: 'La Liga', domestic: true, enabled: true },
    ...KNOWN_EUROPEAN_COMPETITIONS.map((c) => ({ ...c, enabled: true })),
  ].filter((c) => c.pitchId);

  await db
    .collection(COLLECTIONS.config)
    .updateOne({ _id: 'app_config' as never }, { $set: { competitions } }, { upsert: true });
  return competitions;
}
