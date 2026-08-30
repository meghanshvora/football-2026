import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import { normalizePlayerName } from '@/lib/pitch-api';
import type { Fixture, Player, PlayerMatchStat, SquadEntry } from '@/lib/types';

export type AdjustmentType =
  | 'penalty_saved'
  | 'penalty_missed'
  | 'motm'
  | 'own_goal_hattrick'
  | 'bonus';

export interface LeagueAdjustment {
  player: string;
  round: string;
  type: AdjustmentType;
  count?: number;
  points?: number;
  note?: string;
}

export interface LeagueConfig {
  captains: Record<string, { captain: string; viceCaptain: string }>;
  adjustments: LeagueAdjustment[];
}

const CONFIG_PATH = resolve(process.cwd(), 'league-config.json');

export function loadLeagueConfig(): LeagueConfig {
  if (!existsSync(CONFIG_PATH)) {
    return { captains: {}, adjustments: [] };
  }
  const raw = JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) as Partial<LeagueConfig>;
  return {
    captains: raw.captains ?? {},
    adjustments: (raw.adjustments ?? []).filter((a) => a && a.player && a.round && a.type),
  };
}

export interface ApplyResult {
  captainsSet: number;
  adjustmentsApplied: number;
  warnings: string[];
}

async function findPlayer(name: string, players: Player[]): Promise<Player | undefined> {
  const target = normalizePlayerName(name);
  return (
    players.find((p) => p.name === name) ??
    players.find((p) => normalizePlayerName(p.name) === target)
  );
}

/**
 * Pushes league-config.json into Mongo: captain/vice flags onto squad entries,
 * and the manual-only stat fields (penalties, forced MOTM, own-goal hat-trick,
 * free-form bonus) onto the relevant player_match_stats rows.
 *
 * It is declarative — anything no longer named in the config is cleared, so the
 * file is always the full truth rather than an append-only log.
 */
export async function applyLeagueConfig(config = loadLeagueConfig()): Promise<ApplyResult> {
  const db = await getDb();
  const warnings: string[] = [];
  let captainsSet = 0;
  let adjustmentsApplied = 0;

  const players = await db.collection<Player>(COLLECTIONS.players).find({}).toArray();
  const teams = await db.collection(COLLECTIONS.fantasyTeams).find({}).toArray();

  // Once captains are locked they are owned by the database, not this file, so
  // a stale JSON copy cannot silently undo a locked-in choice.
  const appConfig = await db
    .collection(COLLECTIONS.config)
    .findOne({ _id: 'app_config' as never });
  const captainsLocked = Boolean(appConfig?.captainsLocked);

  // --- captains ---
  for (const [teamName, roles] of captainsLocked ? [] : Object.entries(config.captains)) {
    const team = teams.find((t) => t.name === teamName);
    if (!team) {
      warnings.push(`No team named "${teamName}"`);
      continue;
    }
    await db
      .collection<SquadEntry>(COLLECTIONS.squadEntries)
      .updateMany({ teamId: team._id }, { $set: { isCaptain: false, isViceCaptain: false } });

    for (const [role, field] of [
      ['captain', 'isCaptain'],
      ['viceCaptain', 'isViceCaptain'],
    ] as const) {
      const name = roles?.[role]?.trim();
      if (!name) continue;
      const player = await findPlayer(name, players);
      if (!player) {
        warnings.push(`${teamName}: no player named "${name}"`);
        continue;
      }
      const result = await db
        .collection<SquadEntry>(COLLECTIONS.squadEntries)
        .updateOne({ teamId: team._id, playerId: player._id }, { $set: { [field]: true } });
      if (result.matchedCount === 0) {
        warnings.push(`${teamName}: "${name}" is not in that squad`);
      } else {
        captainsSet += 1;
      }
    }

    if (roles?.captain && roles?.viceCaptain && roles.captain.trim() === roles.viceCaptain.trim()) {
      warnings.push(`${teamName}: captain and vice-captain are the same player`);
    }
  }

  // --- manual adjustments ---
  // Reset every manual field first so removing a line from the config actually
  // removes its effect.
  // Penalties saved/missed now come from the match feed, so they are no longer
  // reset here — only the fields this file genuinely owns are cleared.
  await db
    .collection(COLLECTIONS.playerMatchStats)
    .updateMany({}, { $set: { ownGoalHatTrick: false, bonusPoints: 0, bonusNote: null } });

  const fixtures = await db.collection<Fixture>(COLLECTIONS.fixtures).find({}).toArray();

  // isMotm is jointly owned: the sync picks the highest-rated player, and a
  // `motm` entry can override it. Restore the sync's pick first, so deleting an
  // override actually gives the award back rather than leaving it stranded.
  const playerByPitchId = new Map(
    players.filter((p) => p.pitchId).map((p) => [p.pitchId as string, p])
  );
  for (const fixture of fixtures) {
    const autoWinner = fixture.motmPitchId ? playerByPitchId.get(fixture.motmPitchId) : undefined;
    await db
      .collection(COLLECTIONS.playerMatchStats)
      .updateMany({ fixtureId: fixture._id }, { $set: { isMotm: false } });
    if (autoWinner) {
      await db
        .collection(COLLECTIONS.playerMatchStats)
        .updateOne({ fixtureId: fixture._id, playerId: autoWinner._id }, { $set: { isMotm: true } });
    }
  }

  for (const adj of config.adjustments) {
    const player = await findPlayer(adj.player, players);
    if (!player) {
      warnings.push(`Adjustment: no player named "${adj.player}"`);
      continue;
    }
    const roundFixtureIds = fixtures.filter((f) => f.round === adj.round).map((f) => f._id);
    if (roundFixtureIds.length === 0) {
      warnings.push(`Adjustment for ${adj.player}: no fixtures in round ${adj.round}`);
      continue;
    }

    const stat = await db.collection<PlayerMatchStat>(COLLECTIONS.playerMatchStats).findOne({
      playerId: player._id,
      fixtureId: { $in: roundFixtureIds },
    });
    if (!stat) {
      warnings.push(`Adjustment: ${adj.player} has no match in round ${adj.round}`);
      continue;
    }

    const count = adj.count ?? 1;
    const update: Partial<PlayerMatchStat> = {};
    switch (adj.type) {
      // These are read from match data automatically; an entry here overrides
      // it, for the rare case the provider is wrong.
      case 'penalty_saved':
        update.penaltiesSaved = count;
        break;
      case 'penalty_missed':
        update.penaltiesMissed = count;
        break;
      case 'motm':
        update.isMotm = true;
        break;
      case 'own_goal_hattrick':
        update.ownGoalHatTrick = true;
        break;
      case 'bonus':
        if (adj.points == null) {
          warnings.push(`Adjustment for ${adj.player}: "bonus" needs a "points" value`);
          continue;
        }
        update.bonusPoints = adj.points;
        break;
      default:
        warnings.push(`Adjustment for ${adj.player}: unknown type "${adj.type}"`);
        continue;
    }
    if (adj.note) update.bonusNote = adj.note;

    // A forced MOTM has to unseat whoever the sync picked in that same match.
    if (adj.type === 'motm') {
      await db
        .collection(COLLECTIONS.playerMatchStats)
        .updateMany({ fixtureId: stat.fixtureId }, { $set: { isMotm: false } });
    }

    await db
      .collection(COLLECTIONS.playerMatchStats)
      .updateOne({ _id: stat._id }, { $set: update });
    adjustmentsApplied += 1;
  }

  if (captainsLocked && Object.keys(config.captains).length > 0) {
    warnings.push('Captains are locked — the "captains" block in league-config.json was ignored');
  }

  return { captainsSet, adjustmentsApplied, warnings };
}
