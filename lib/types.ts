import { ObjectId } from 'mongodb';

/** The two domestic leagues that define squad eligibility. */
export type LeagueName = 'La Liga' | 'Premier League';

/** Any competition we pull results from — the two leagues plus cups/Europe. */
export type CompetitionName = string;

export interface Competition {
  pitchId: string;
  name: string;
  enabled: boolean;
  /** True for the two leagues that decide squad eligibility and player clubs. */
  domestic: boolean;
}
export type PlayerPosition = 'GK' | 'DEF' | 'MID' | 'FWD';

export interface Club {
  _id: ObjectId;
  pitchId: string;
  name: string;
  league: CompetitionName;
}

export interface Player {
  _id: ObjectId;
  pitchId: string | null;
  name: string;
  clubId: ObjectId;
  league: LeagueName;
  position: PlayerPosition;
  /** Set once a forced re-ingest has swept this player's earlier fixtures.
   *  Absent on a player added or linked mid-season, which is what triggers
   *  the back-fill that collects the matches they played before we knew them. */
  backfilledAt?: Date;
  /** Set when the player's latest appearance was for a club outside the
   *  Premier League and La Liga — a transfer out of the auction's two leagues.
   *  He stays in his squad and keeps the points he earned before the move, but
   *  scores nothing while this is set. Cleared by a later domestic appearance. */
  outsideClub?: OutsideClub | null;
}

/** The non-domestic club a player has moved to, as last observed in a fixture. */
export interface OutsideClub {
  name: string;
  /** Competition we saw him in — Pitch gives us no league for foreign clubs. */
  competition: CompetitionName;
  /** Date of that fixture, so an out-of-order sync cannot stale-overwrite this. */
  asOf: Date;
}

export interface Fixture {
  _id: ObjectId;
  pitchId: string;
  league: CompetitionName;
  date: Date;
  homeClubId: ObjectId;
  awayClubId: ObjectId;
  homeGoals: number | null;
  awayGoals: number | null;
  status: 'scheduled' | 'finished' | 'postponed';
  round: string | null;
  /** "L15" (League matchday 15) or "E7" (seventh European midweek). Derived
   *  from round/date by refreshMatchdays; this is what the app groups by. */
  matchday?: string | null;
  /** Pitch ID of the highest-rated player in the match, owned or not. Kept so a
   *  removed `motm` override in league-config.json can restore the auto pick. */
  motmPitchId: string | null;
  statsProcessed?: boolean;
}

export interface PlayerMatchStat {
  _id: ObjectId;
  fixtureId: ObjectId;
  playerId: ObjectId;
  minutesPlayed: number;
  goals: number;
  assists: number;
  shotsOnTarget: number;
  keyPasses: number;
  dribblesSuccess: number;
  saves: number;
  clearances: number;
  ballsRecovered: number;
  penaltiesSaved: number;
  penaltiesMissed: number;
  /** Recorded for every player but only scored if the matching rule is non-zero. */
  penaltiesWon: number;
  penaltiesConceded: number;
  errorsLeadingToGoal: number;
  bigChancesMissed: number;
  bigChancesCreated: number;
  clearancesOffLine: number;
  lastManTackles: number;
  woodworkHits: number;
  tackles: number;
  interceptions: number;
  blocks: number;
  foulsCommitted: number;
  goalsConceded: number;
  ownGoals: number;
  yellowCards: number;
  redCards: number;
  cleanSheet: boolean;
  rating: number | null;
  isMotm: boolean;
  /**
   * Fields below are never written by the sync — they come from
   * league-config.json, because Pitch exposes no data for them.
   */
  ownGoalHatTrick: boolean;
  bonusPoints: number;
  bonusNote: string | null;
  raw: Record<string, unknown>;
}

export interface FantasyTeam {
  _id: ObjectId;
  name: string;
  owners: string[];
  purseSpent: number;
  /** Denormalised season total, refreshed after every matchday sync. */
  totalPoints?: number;
  totalsUpdatedAt?: Date;
}

export interface SquadEntry {
  _id: ObjectId;
  teamId: ObjectId;
  playerId: ObjectId;
  price: number;
  isCaptain: boolean;
  isViceCaptain: boolean;
  isActive: boolean;
}

export interface ScoringRulesPayload {
  goalPoints: { GK: number; DEF: number; MID: number; FWD: number };
  assistPoints: { GK: number; DEF: number; MID: number; FWD: number };
  hatTrickBonus: { GK: number; DEF: number; MID: number; FWD: number };
  hatTrickAssistBonus: { GK: number; DEF: number; MID: number; FWD: number };
  chanceCreatedPoints: { GK: number; DEF: number; MID: number; FWD: number };
  shotOnTargetPoints: { GK: number; DEF: number; MID: number; FWD: number };
  dribblePoints: { GK: number; DEF: number; MID: number; FWD: number };
  cleanSheetPoints: { GK: number; DEF: number; MID: number; FWD: number };
  /** Per position, so a keeper's save is worth more than an outfielder's. */
  savePoints: { GK: number; DEF: number; MID: number; FWD: number };
  everyNSavesBonus: { n: number; points: number };
  clearancePoints: { GK: number; DEF: number; MID: number; FWD: number };
  /** Per position: a keeper collecting the ball is not a defensive action. */
  ballRecoveredPoints: { GK: number; DEF: number; MID: number; FWD: number };
  penaltySavedPoints: number;
  goalConcededPenalty: number;
  penaltyMissedPenalty: { GK: number; DEF: number; MID: number; FWD: number };
  yellowCardPenalty: { GK: number; DEF: number; MID: number; FWD: number };
  redCardPenalty: { GK: number; DEF: number; MID: number; FWD: number };
  ownGoalPenalty: { GK: number; DEF: number; MID: number; FWD: number };
  ownGoalHatTrickPenalty: number;
  motmBonus: { GK: number; DEF: number; MID: number; FWD: number };
  captainMultiplier: number;
  viceCaptainMultiplier: number;
  penaltyWonPoints: { GK: number; DEF: number; MID: number; FWD: number };
  penaltyConcededPenalty: { GK: number; DEF: number; MID: number; FWD: number };
  errorLeadingToGoalPenalty: { GK: number; DEF: number; MID: number; FWD: number };
  bigChanceMissedPenalty: { GK: number; DEF: number; MID: number; FWD: number };
  bigChanceCreatedPoints: { GK: number; DEF: number; MID: number; FWD: number };
  clearanceOffLinePoints: { GK: number; DEF: number; MID: number; FWD: number };
  lastManTacklePoints: { GK: number; DEF: number; MID: number; FWD: number };
  woodworkPoints: { GK: number; DEF: number; MID: number; FWD: number };
  tacklePoints: { GK: number; DEF: number; MID: number; FWD: number };
  interceptionPoints: { GK: number; DEF: number; MID: number; FWD: number };
  blockPoints: { GK: number; DEF: number; MID: number; FWD: number };
  foulPenalty: { GK: number; DEF: number; MID: number; FWD: number };
}

export interface ScoringRules {
  _id: ObjectId;
  version: number;
  effectiveFrom: Date;
  rules: ScoringRulesPayload;
}

export interface PointsLedgerEntry {
  _id: ObjectId;
  fixtureId: ObjectId;
  playerId: ObjectId;
  rulesVersion: number;
  breakdown: Record<string, number>;
  rawPoints: number;
  computedAt: Date;
}

export interface AppConfig {
  _id: 'app_config';
  season: string;
  laLigaLeagueId: string;
  premierLeagueId: string;
  /** Everything the matchday sync pulls from. Cups and European competitions
   *  can be added here; they score under exactly the same rules. */
  competitions?: Competition[];
  /** Once true, captain and vice-captain are frozen for the season, per the
   *  league rules. Only an injury ruling-out justifies unlocking. */
  captainsLocked?: boolean;
  captainsLockedAt?: Date | null;
  updatedAt: Date;
}

export interface PitchPlayerIndexEntry {
  _id: string;
  name: string;
  normalizedName: string;
  surname: string;
  teamPitchId: string;
  league: LeagueName;
  lastSeenAt: Date;
}

export interface SyncLog {
  _id: ObjectId;
  date: string;
  mode?: 'season';
  startedAt: Date;
  finishedAt?: Date;
  fixturesProcessed: number;
  statsWritten: number;
  pointsComputed: number;
  /** Appearances skipped because the player had moved outside PL/La Liga. */
  ineligible?: string[];
  errors: string[];
  success: boolean;
}
