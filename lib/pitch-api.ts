import { z } from 'zod';
import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import type { AppConfig, LeagueName, PlayerPosition } from '@/lib/types';

const DEFAULT_SEASON = process.env.PITCH_API_SEASON ?? '2026/2027';

const PitchEnvelope = <T extends z.ZodType>(dataSchema: T) =>
  z.union([
    z.object({ data: dataSchema }),
    z.object({ error: z.object({ code: z.string(), message: z.string() }) }),
  ]);

const LeagueSchema = z.object({
  id: z.string(),
  name: z.string(),
  country_code: z.string().optional(),
  seasons: z.array(z.string()).optional(),
  season: z.string().optional(),
});

const TeamRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  image_url: z.string().nullable().optional(),
});

const MatchSchema = z.object({
  id: z.string(),
  league: LeagueSchema.optional(),
  date: z.string().optional(),
  time_utc: z.string().optional(),
  status: z.string(),
  home_team: TeamRefSchema,
  away_team: TeamRefSchema,
  score_home: z.number().nullable().optional(),
  score_away: z.number().nullable().optional(),
  round_name: z.string().nullable().optional(),
  referee: z.string().nullable().optional(),
  stadium: z.string().nullable().optional(),
  season: z.string().nullable().optional(),
});

const StatValueSchema = z.object({
  type: z.string(),
  value: z.number().nullable().optional(),
  total: z.number().nullable().optional(),
});

const StatEntrySchema = z.object({
  key: z.string(),
  stat: StatValueSchema,
});

const StatGroupSchema = z.object({
  key: z.string(),
  stats: z.record(z.string(), StatEntrySchema),
});

const MatchPlayerSchema = z.object({
  player: z.object({
    id: z.string(),
    name: z.string(),
    position_id: z.number().nullable().optional(),
    image_url: z.string().nullable().optional(),
  }),
  team_id: z.string(),
  position_id: z.number().nullable().optional(),
  stats: z.array(StatGroupSchema),
});

const EventSchema = z.object({
  event_type: z.string(),
  minute: z.number(),
  team_id: z.string(),
  player: z
    .object({
      id: z.string(),
      name: z.string(),
    })
    .nullable()
    .optional(),
  sub_in_player: z
    .object({ id: z.string(), name: z.string() })
    .nullable()
    .optional(),
  is_own_goal: z.boolean().optional(),
  is_penalty: z.boolean().optional(),
});

export type PitchEvent = z.infer<typeof EventSchema>;

const PlayerSchema = z.object({
  id: z.string(),
  name: z.string(),
  short_name: z.string().optional(),
  shirt_number: z.string().optional(),
  position_id: z.number().nullable().optional(),
  country_code: z.string().optional(),
});

function getBaseUrl(): string {
  return process.env.PITCH_API_BASE_URL ?? 'https://api.pitchapi.dev';
}

function getApiKey(): string {
  const key = process.env.PITCH_API_KEY;
  if (!key) throw new Error('PITCH_API_KEY is not set');
  return key;
}

export class PitchApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = 'PitchApiError';
  }
}

async function pitchFetch<T>(path: string, dataSchema: z.ZodType<T>): Promise<T> {
  const url = `${getBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const res = await fetch(url, {
    headers: { 'X-API-KEY': getApiKey() },
    cache: 'no-store',
  });
  const json = await res.json();
  const parsed = PitchEnvelope(dataSchema).parse(json);
  if ('error' in parsed) {
    throw new PitchApiError(parsed.error.code, parsed.error.message, res.status);
  }
  return parsed.data;
}

export async function getAppConfig(): Promise<AppConfig> {
  const db = await getDb();
  const existing = await db.collection<AppConfig>(COLLECTIONS.config).findOne({ _id: 'app_config' });
  if (existing) return existing;
  return {
    _id: 'app_config',
    season: DEFAULT_SEASON,
    laLigaLeagueId: '',
    premierLeagueId: '',
    updatedAt: new Date(),
  };
}

export async function resolveLeagueIdByName(name: string): Promise<string> {
  const data = await pitchFetch('/v1/leagues', z.object({ leagues: z.array(LeagueSchema) }));
  const normalized = name.toLowerCase();
  const match = data.leagues.find((league) => {
    const leagueName = league.name.toLowerCase();
    if (normalized.includes('la liga') || normalized.includes('laliga')) {
      return leagueName === 'laliga' && league.country_code === 'ESP';
    }
    if (normalized.includes('premier')) {
      return leagueName === 'premier league' && league.country_code === 'ENG';
    }
    return leagueName.includes(normalized);
  });
  if (!match) throw new Error(`League not found: ${name}`);
  return match.id;
}

export type PitchMatch = z.infer<typeof MatchSchema>;
export type PitchMatchPlayer = z.infer<typeof MatchPlayerSchema>;

export async function fetchMatchesByDate(date: string): Promise<PitchMatch[]> {
  const data = await pitchFetch(`/v1/date/${date}`, z.object({ date: z.string(), matches: z.array(MatchSchema) }));
  return data.matches;
}

export async function fetchMatch(matchId: string): Promise<PitchMatch> {
  return pitchFetch(`/v1/matches/${matchId}`, MatchSchema);
}

/**
 * The league-matches list is the cheapest way to see a whole season (one call
 * per league), but it omits `round_name` — that only appears on the individual
 * match resource, so the season sync fetches match detail per fixture.
 */
export async function fetchLeagueMatches(leagueId: string, season: string): Promise<PitchMatch[]> {
  const data = await pitchFetch(
    `/v1/leagues/${leagueId}/matches?season=${encodeURIComponent(season)}`,
    z.object({ league: LeagueSchema.optional(), matches: z.array(MatchSchema) })
  );
  return data.matches;
}

export async function fetchMatchPlayerStats(matchId: string): Promise<PitchMatchPlayer[]> {
  return pitchFetch(`/v1/matches/${matchId}/players`, z.array(MatchPlayerSchema));
}

export async function fetchMatchEvents(matchId: string) {
  const data = await pitchFetch(
    `/v1/matches/${matchId}/events`,
    z.object({ match_id: z.string(), events: z.array(EventSchema) })
  );
  return data.events;
}

export async function fetchLeagueTeams(leagueId: string, season: string) {
  const data = await pitchFetch(
    `/v1/leagues/${leagueId}/matches?season=${encodeURIComponent(season)}`,
    z.object({ league: LeagueSchema, matches: z.array(MatchSchema) })
  );
  const teams = new Map<string, { id: string; name: string }>();
  for (const match of data.matches) {
    teams.set(match.home_team.id, match.home_team);
    teams.set(match.away_team.id, match.away_team);
  }
  return Array.from(teams.values());
}

export async function lookupPlayer(pitchId: string) {
  return pitchFetch(`/v1/players/${pitchId}`, PlayerSchema);
}

export function normalizePlayerName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Last whitespace-separated token, which is the surname for the vast majority of entries. */
export function surnameOf(name: string): string {
  const parts = normalizePlayerName(name).split(' ').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
}

export interface PitchPlayerHit {
  id: string;
  name: string;
  teamId: string;
}

/**
 * Rebuilds the whole-season player index by walking every finished match's
 * player list. This is expensive (one request per match) — prefer the persisted
 * `pitch_player_index` collection that the season sync fills in for free, and
 * fall back to this only for an explicit cold rebuild.
 */
export async function buildLeaguePlayerIndex(leagueId: string, season: string) {
  const matches = await fetchLeagueMatches(leagueId, season);
  const finished = matches.filter((m) => m.status === 'finished');
  const byExact = new Map<string, PitchPlayerHit>();
  const byNormalized = new Map<string, PitchPlayerHit>();

  for (const match of finished) {
    try {
      const players = await fetchMatchPlayerStats(match.id);
      for (const row of players) {
        const entry = { id: row.player.id, name: row.player.name, teamId: row.team_id };
        byExact.set(row.player.name, entry);
        byNormalized.set(normalizePlayerName(row.player.name), entry);
      }
    } catch {
      // Matches without a player feed (postponed, or not yet populated) are skipped.
    }
  }

  return { byExact, byNormalized, matchCount: finished.length };
}

export function mapFixtureStatus(status: string): 'scheduled' | 'finished' | 'postponed' {
  if (status === 'finished') return 'finished';
  if (['postponed', 'cancelled', 'abandoned'].includes(status)) return 'postponed';
  return 'scheduled';
}

export function leagueNameFromId(config: AppConfig, leagueId: string): LeagueName | null {
  if (leagueId === config.laLigaLeagueId) return 'La Liga';
  if (leagueId === config.premierLeagueId) return 'Premier League';
  return null;
}

type StatGroups = PitchMatchPlayer['stats'];

/**
 * Pitch returns stats as an array of groups (top_stats, attack, defense, duels,
 * physical_metrics), each a record of display-label -> { key, stat }. The same
 * metric can appear under more than one group and under more than one key
 * (e.g. shots on target is `ShotsOnTarget` on some rows and only the
 * `shot_accuracy` fraction on others), so lookups take a preference-ordered
 * key list and return the first one present.
 */
function readStat(groups: StatGroups, keys: string[]): { type: string; value: number | null; total: number | null } | null {
  for (const key of keys) {
    for (const group of groups) {
      for (const entry of Object.values(group.stats)) {
        if (entry.key === key) {
          return {
            type: entry.stat.type,
            value: entry.stat.value ?? null,
            total: entry.stat.total ?? null,
          };
        }
      }
    }
  }
  return null;
}

/**
 * For `fractionWithPercentage` stats, `value` is the successful count and
 * `total` the attempted count — we always want the successful count.
 */
function statNumber(groups: StatGroups, keys: string[]): number {
  const stat = readStat(groups, keys);
  if (!stat || stat.value == null) return 0;
  return stat.value;
}

function statNumberOrNull(groups: StatGroups, keys: string[]): number | null {
  const stat = readStat(groups, keys);
  if (!stat) return null;
  return stat.value;
}

export function extractRating(row: PitchMatchPlayer): number | null {
  return statNumberOrNull(row.stats, ['rating_title']);
}

/**
 * Builds the internal stat line for one player in one match.
 *
 * `position` comes from OUR player record, never from the API: Pitch returns
 * `position_id: null` on every player row and every event, so anything derived
 * from it (clean sheets, goals-conceded penalties) silently evaluates to zero.
 *
 * Cards, goals and own goals come from the events feed rather than the stat
 * groups, because the stat groups carry no discipline keys at all. Own-goal
 * events carry the `team_id` of the team that BENEFITED, not the scorer's team,
 * so attribution keys strictly off `player.id`.
 *
 * Penalties saved and penalties missed have no source in this API — no
 * `saved_penalties` stat key exists and the event feed only emits
 * `goal | yellowcard | redcard | substitution`. Both stay at zero here and are
 * fed by manual admin adjustments instead.
 */
export function mapPitchStatsToPlayerMatchStat(
  row: PitchMatchPlayer,
  position: PlayerPosition,
  teamGoalsConceded: number,
  events: PitchEvent[]
) {
  const playerId = row.player.id;
  const playerEvents = events.filter((e) => e.player?.id === playerId);

  const goalsFromEvents = playerEvents.filter((e) => e.event_type === 'goal' && !e.is_own_goal).length;
  const ownGoals = playerEvents.filter((e) => e.event_type === 'goal' && e.is_own_goal).length;
  const yellowCards = playerEvents.filter((e) => e.event_type === 'yellowcard').length;
  const redCards = playerEvents.filter((e) => e.event_type === 'redcard').length;

  const minutesPlayed = statNumber(row.stats, ['minutes_played']);
  const statGoals = statNumber(row.stats, ['goals']);
  const goals = Math.max(statGoals, goalsFromEvents);
  const assists = statNumber(row.stats, ['assists']);
  const shotsOnTarget = statNumber(row.stats, ['ShotsOnTarget', 'shot_accuracy']);
  const keyPasses = statNumber(row.stats, ['chances_created']);
  const dribblesSuccess = statNumber(row.stats, ['dribbles_succeeded']);
  const saves = statNumber(row.stats, ['saves']);
  const clearances = statNumber(row.stats, ['clearances']);
  const ballsRecovered = statNumber(row.stats, ['recoveries']);

  const isDefensive = position === 'GK' || position === 'DEF';
  // `?? `, not `||` — a real 0 (clean sheet) must not fall through to the team total.
  const reportedConceded = statNumberOrNull(row.stats, ['goals_conceded']);
  const goalsConceded = isDefensive ? (reportedConceded ?? teamGoalsConceded) : 0;

  // League rule: clean sheet needs any minutes on the pitch, not the FPL 60.
  const cleanSheet = teamGoalsConceded === 0 && minutesPlayed > 0;

  return {
    minutesPlayed,
    goals,
    assists,
    shotsOnTarget,
    keyPasses,
    dribblesSuccess,
    saves,
    clearances,
    ballsRecovered,
    penaltiesSaved: 0,
    penaltiesMissed: 0,
    goalsConceded,
    ownGoals,
    yellowCards,
    redCards,
    cleanSheet,
    rating: extractRating(row),
    isMotm: false,
    raw: row as unknown as Record<string, unknown>,
  };
}
