import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import {
  fetchLeagueMatches,
  fetchMatchPlayerStats,
  getAppConfig,
  normalizePlayerName,
  surnameOf,
  type PitchMatchPlayer,
} from '@/lib/pitch-api';
import type { LeagueName, PitchPlayerIndexEntry } from '@/lib/types';

/**
 * Pitch has no player-search endpoint, so the only way to resolve a name to a
 * Pitch ID is to look at players who have actually appeared in a match. Rather
 * than re-walking every finished match on each lookup (one HTTP request per
 * match), we persist everyone we see into `pitch_player_index` as a side effect
 * of the normal season sync, and search against that.
 *
 * Consequence worth knowing: a player who has not yet played a minute this
 * season cannot be resolved by name at all. That is a data limitation, not a
 * bug — they resolve themselves the first time they feature.
 */
export async function recordPlayersSeen(
  rows: PitchMatchPlayer[],
  league: LeagueName
): Promise<number> {
  if (rows.length === 0) return 0;
  const db = await getDb();
  // Pitch occasionally returns a row with an empty player name; indexing it
  // would create an entry nothing can ever match.
  const named = rows.filter((row) => row.player.name?.trim());
  const ops = named.map((row) => ({
    updateOne: {
      filter: { _id: row.player.id },
      update: {
        $set: {
          name: row.player.name,
          normalizedName: normalizePlayerName(row.player.name),
          surname: surnameOf(row.player.name),
          teamPitchId: row.team_id,
          league,
          lastSeenAt: new Date(),
        },
      },
      upsert: true,
    },
  }));
  if (ops.length === 0) return 0;
  const result = await db
    .collection<PitchPlayerIndexEntry>(COLLECTIONS.pitchPlayerIndex)
    .bulkWrite(ops as never, { ordered: false });
  return result.upsertedCount + result.modifiedCount;
}

export interface PlayerIndexHit {
  id: string;
  name: string;
  teamId: string;
  league: LeagueName;
  method: 'exact' | 'normalized' | 'surname' | 'partial';
}

function toHit(doc: PitchPlayerIndexEntry, method: PlayerIndexHit['method']): PlayerIndexHit {
  return {
    id: doc._id,
    name: doc.name,
    teamId: doc.teamPitchId,
    league: doc.league,
    method,
  };
}

/**
 * Tiered match, confident tiers first.
 *
 * Order matters: an exact or accent-normalised match in the *other* league beats
 * a surname match in the player's own league. Without that, a player who moves
 * between La Liga and the Premier League can be blocked from linking by an
 * unrelated namesake in the league he left — e.g. searching "Gabriel Jesus"
 * within the Premier League finds "Igor Jesus" on surname and stops, even
 * though an exact match exists in La Liga.
 *
 * Only exact/normalized hits are auto-applied by callers; surname and partial
 * hits are surfaced for a human to choose from.
 */
export async function searchIndexedPlayers(
  name: string,
  league?: LeagueName,
  limit = 20
): Promise<PlayerIndexHit[]> {
  const query = name.trim();
  if (query.length < 2) return [];

  const db = await getDb();
  const coll = db.collection<PitchPlayerIndexEntry>(COLLECTIONS.pitchPlayerIndex);
  const inLeague = league ? { league } : {};
  const normalized = normalizePlayerName(query);

  // Tier 1-2: confident, own league then either league.
  for (const scope of league ? [inLeague, {}] : [{}]) {
    const exact = await coll.find({ ...scope, name: query }).toArray();
    if (exact.length) return exact.map((d) => toHit(d, 'exact'));

    const norm = await coll.find({ ...scope, normalizedName: normalized }).toArray();
    if (norm.length) return norm.map((d) => toHit(d, 'normalized'));
  }

  // Tier 3-4: fuzzy, own league then either league.
  const surname = surnameOf(query);
  const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const scope of league ? [inLeague, {}] : [{}]) {
    if (surname.length >= 3) {
      const bySurname = await coll.find({ ...scope, surname }).limit(limit).toArray();
      if (bySurname.length) return bySurname.map((d) => toHit(d, 'surname'));
    }
    const partial = await coll
      .find({ ...scope, normalizedName: { $regex: escaped, $options: 'i' } })
      .limit(limit)
      .toArray();
    if (partial.length) return partial.map((d) => toHit(d, 'partial'));
  }

  return [];
}

/**
 * Cold rebuild: walks every finished match in both leagues and fills the index.
 * Costs one request per match, so it is a setup/repair tool rather than
 * something to run on a schedule.
 */
export async function rebuildPlayerIndex(
  onProgress?: (msg: string) => void
): Promise<{ matchesScanned: number; playersIndexed: number }> {
  const config = await getAppConfig();
  const leagues: Array<{ id: string; name: LeagueName }> = [
    { id: config.premierLeagueId, name: 'Premier League' },
    { id: config.laLigaLeagueId, name: 'La Liga' },
  ];

  let matchesScanned = 0;
  let playersIndexed = 0;

  for (const league of leagues) {
    if (!league.id) continue;
    const matches = (await fetchLeagueMatches(league.id, config.season)).filter(
      (m) => m.status === 'finished'
    );
    onProgress?.(`${league.name}: ${matches.length} finished matches`);
    for (const match of matches) {
      try {
        const rows = await fetchMatchPlayerStats(match.id);
        playersIndexed += await recordPlayersSeen(rows, league.name);
        matchesScanned += 1;
      } catch {
        // No player feed for this match yet — nothing to index.
      }
    }
  }

  const db = await getDb();
  const total = await db.collection(COLLECTIONS.pitchPlayerIndex).countDocuments();
  onProgress?.(`index now holds ${total} players`);
  return { matchesScanned, playersIndexed };
}
