import { describe, expect, it } from 'vitest';
import { applyCaptainMultiplier } from './aggregation';
import { computeMatchPoints, DEFAULT_SCORING_RULES } from './scoring';
import type { PlayerMatchStat } from './types';

const baseStat: PlayerMatchStat = {
  _id: undefined as never,
  fixtureId: undefined as never,
  playerId: undefined as never,
  minutesPlayed: 90,
  goals: 0,
  assists: 0,
  shotsOnTarget: 0,
  keyPasses: 0,
  dribblesSuccess: 0,
  saves: 0,
  clearances: 0,
  ballsRecovered: 0,
  penaltiesSaved: 0,
  penaltiesMissed: 0,
  penaltiesWon: 0,
  penaltiesConceded: 0,
  errorsLeadingToGoal: 0,
  bigChancesMissed: 0,
  bigChancesCreated: 0,
  clearancesOffLine: 0,
  lastManTackles: 0,
  woodworkHits: 0,
  tackles: 0,
  interceptions: 0,
  blocks: 0,
  foulsCommitted: 0,
  goalsConceded: 0,
  ownGoals: 0,
  yellowCards: 0,
  redCards: 0,
  cleanSheet: false,
  rating: null,
  isMotm: false,
  ownGoalHatTrick: false,
  bonusPoints: 0,
  bonusNote: null,
  raw: {},
};

describe('computeMatchPoints', () => {
  it('scores goals by position', () => {
    const fwd = computeMatchPoints({ ...baseStat, goals: 2 }, 'FWD', DEFAULT_SCORING_RULES);
    expect(fwd.rawPoints).toBe(8);
    const gk = computeMatchPoints({ ...baseStat, goals: 1 }, 'GK', DEFAULT_SCORING_RULES);
    expect(gk.rawPoints).toBe(10);
  });

  it('adds hat-trick bonus for 3+ goals', () => {
    const result = computeMatchPoints({ ...baseStat, goals: 3 }, 'MID', DEFAULT_SCORING_RULES);
    expect(result.breakdown.hatTrickBonus).toBe(15);
    expect(result.rawPoints).toBe(30); // 3 goals x5 + 15 bonus
  });

  it('tapers both hat-trick bonuses steeply by position', () => {
    const goals = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, goals: 3 }, pos, DEFAULT_SCORING_RULES).breakdown
        .hatTrickBonus;
    const assists = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, assists: 3 }, pos, DEFAULT_SCORING_RULES).breakdown
        .hatTrickAssistBonus;
    for (const fn of [goals, assists]) {
      expect(fn('GK')).toBe(100);
      expect(fn('DEF')).toBe(30);
      expect(fn('MID')).toBe(15);
      expect(fn('FWD')).toBe(10);
    }
  });

  it('adds hat-trick assist bonus for 3+ assists', () => {
    const result = computeMatchPoints({ ...baseStat, assists: 3 }, 'MID', DEFAULT_SCORING_RULES);
    expect(result.breakdown.hatTrickAssistBonus).toBe(15);
    expect(result.rawPoints).toBe(24);
  });

  it('scores assists by position', () => {
    const one = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, assists: 1 }, pos, DEFAULT_SCORING_RULES).breakdown.assists;
    expect(one('GK')).toBe(5);
    expect(one('DEF')).toBe(4);
    expect(one('MID')).toBe(3);
    expect(one('FWD')).toBe(3);
  });

  it('applies floor division for every 3 saves', () => {
    const result = computeMatchPoints({ ...baseStat, saves: 7 }, 'GK', DEFAULT_SCORING_RULES);
    expect(result.breakdown.saves).toBe(14); // 7 saves x 2 for a keeper
    expect(result.breakdown.everyNSavesBonus).toBe(2);
    expect(result.rawPoints).toBe(16);
  });

  it('scores saves only for keepers', () => {
    expect(computeMatchPoints({ ...baseStat, saves: 3 }, 'GK', DEFAULT_SCORING_RULES).breakdown.saves).toBe(6);
    for (const pos of ['DEF', 'MID', 'FWD'] as const) {
      expect(
        computeMatchPoints({ ...baseStat, saves: 3 }, pos, DEFAULT_SCORING_RULES).breakdown.saves
      ).toBeUndefined();
    }
  });

  it('scores recoveries by position, rewarding higher up the pitch', () => {
    const rec = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, ballsRecovered: 4 }, pos, DEFAULT_SCORING_RULES).breakdown
        .ballsRecovered;
    expect(rec('DEF')).toBe(4);
    expect(rec('MID')).toBe(6);
    expect(rec('FWD')).toBe(8);
    // A keeper collecting the ball is not a defensive action.
    expect(rec('GK')).toBeUndefined();
  });

  it('restricts the every-3-saves bonus to goalkeepers', () => {
    const def = computeMatchPoints({ ...baseStat, saves: 3 }, 'DEF', DEFAULT_SCORING_RULES);
    expect(def.breakdown.everyNSavesBonus).toBeUndefined();
  });

  it('awards the MOTM bonus only when flagged, scaled by position', () => {
    const motm = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, isMotm: true }, pos, DEFAULT_SCORING_RULES).breakdown.motm;
    expect(motm('GK')).toBe(7);
    expect(motm('DEF')).toBe(7);
    expect(motm('MID')).toBe(6);
    expect(motm('FWD')).toBe(5);
    expect(computeMatchPoints(baseStat, 'FWD', DEFAULT_SCORING_RULES).breakdown.motm).toBeUndefined();
  });

  it('scores dribbles by position, rewarding deeper players more', () => {
    const d = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, dribblesSuccess: 2 }, pos, DEFAULT_SCORING_RULES).breakdown
        .dribbles;
    expect(d('GK')).toBe(6);
    expect(d('DEF')).toBe(4);
    expect(d('MID')).toBe(3);
    expect(d('FWD')).toBe(2);
  });

  it('penalises yellow cards more heavily further forward', () => {
    const y = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, yellowCards: 1 }, pos, DEFAULT_SCORING_RULES).breakdown
        .yellowCards;
    expect(y('GK')).toBe(-1);
    expect(y('DEF')).toBe(-0.5);
    expect(y('MID')).toBe(-1);
    expect(y('FWD')).toBe(-2);
  });

  it('does not emit a zero clean-sheet entry for forwards', () => {
    const fwd = computeMatchPoints({ ...baseStat, cleanSheet: true }, 'FWD', DEFAULT_SCORING_RULES);
    expect(fwd.breakdown.cleanSheet).toBeUndefined();
    expect(fwd.rawPoints).toBe(0);
  });

  it('rounds half-point clearance totals to 2dp', () => {
    const result = computeMatchPoints({ ...baseStat, clearances: 7 }, 'DEF', DEFAULT_SCORING_RULES);
    expect(result.rawPoints).toBe(3.5);
  });

  it('awards clean sheet points by position', () => {
    const def = computeMatchPoints({ ...baseStat, cleanSheet: true }, 'DEF', DEFAULT_SCORING_RULES);
    expect(def.breakdown.cleanSheet).toBe(4);
    const mid = computeMatchPoints({ ...baseStat, cleanSheet: true }, 'MID', DEFAULT_SCORING_RULES);
    expect(mid.breakdown.cleanSheet).toBe(1);
  });

  it('penalizes goals conceded for GK/DEF only', () => {
    const def = computeMatchPoints({ ...baseStat, goalsConceded: 2 }, 'DEF', DEFAULT_SCORING_RULES);
    expect(def.breakdown.goalsConceded).toBe(-2);
    const mid = computeMatchPoints({ ...baseStat, goalsConceded: 2 }, 'MID', DEFAULT_SCORING_RULES);
    expect(mid.breakdown.goalsConceded).toBeUndefined();
  });
});

describe('applyCaptainMultiplier', () => {
  it('doubles captain points', () => {
    const result = applyCaptainMultiplier(10, { isCaptain: true, isViceCaptain: false }, DEFAULT_SCORING_RULES);
    expect(result.multiplier).toBe(2);
    expect(result.finalPoints).toBe(20);
  });

  it('applies 1.5x vice-captain multiplier', () => {
    const result = applyCaptainMultiplier(10, { isCaptain: false, isViceCaptain: true }, DEFAULT_SCORING_RULES);
    expect(result.multiplier).toBe(1.5);
    expect(result.finalPoints).toBe(15);
  });
});

describe('manual adjustments (no API source)', () => {
  it('does not apply the own-goal hat-trick penalty until it is confirmed', () => {
    const unconfirmed = computeMatchPoints({ ...baseStat, ownGoals: 3 }, 'DEF', DEFAULT_SCORING_RULES);
    expect(unconfirmed.breakdown.ownGoalHatTrick).toBeUndefined();
    expect(unconfirmed.breakdown.ownGoals).toBe(-6);

    const confirmed = computeMatchPoints(
      { ...baseStat, ownGoals: 3, ownGoalHatTrick: true },
      'DEF',
      DEFAULT_SCORING_RULES
    );
    expect(confirmed.breakdown.ownGoalHatTrick).toBe(-30);
    expect(confirmed.rawPoints).toBe(-36);
  });

  it('scores defensive and disciplinary actions', () => {
    const result = computeMatchPoints(
      {
        ...baseStat,
        tackles: 6,
        interceptions: 4,
        blocks: 3,
        foulsCommitted: 2,
        penaltiesWon: 1,
        penaltiesConceded: 1,
        errorsLeadingToGoal: 1,
        bigChancesMissed: 1,
      },
      'DEF',
      DEFAULT_SCORING_RULES
    );
    expect(result.breakdown.tackles).toBe(3); // 6 x 0.5 for a defender
    expect(result.breakdown.interceptions).toBe(2); // 4 x 0.5 for a defender
    expect(result.breakdown.blocks).toBe(3);
    expect(result.breakdown.foulsCommitted).toBe(-1);
    expect(result.breakdown.penaltiesWon).toBe(4); // defenders rarely win one
    expect(result.breakdown.penaltiesConceded).toBe(-2);
    expect(result.breakdown.errorLeadingToGoal).toBe(-3);
    expect(result.breakdown.bigChancesMissed).toBe(-0.5); // less a defender's job
    expect(result.rawPoints).toBe(5.5);
  });

  it('scores tackles by position', () => {
    const one = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, tackles: 4 }, pos, DEFAULT_SCORING_RULES).breakdown.tackles;
    expect(one('GK')).toBe(2); // 4 x 0.5
    expect(one('DEF')).toBe(2);
    expect(one('MID')).toBe(4); // 4 x 1
    expect(one('FWD')).toBe(4);
  });

  it('scores interceptions by position, rewarding higher up the pitch', () => {
    const one = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, interceptions: 2 }, pos, DEFAULT_SCORING_RULES).breakdown
        .interceptions;
    expect(one('GK')).toBe(1);
    expect(one('DEF')).toBe(1);
    expect(one('MID')).toBe(2);
    expect(one('FWD')).toBe(3);
  });

  it('scores the rare, high-drama actions', () => {
    const result = computeMatchPoints(
      {
        ...baseStat,
        clearancesOffLine: 1,
        lastManTackles: 1,
        woodworkHits: 1,
        bigChancesCreated: 1,
      },
      'DEF',
      DEFAULT_SCORING_RULES
    );
    expect(result.breakdown.clearanceOffLine).toBe(3);
    expect(result.breakdown.lastManTackle).toBe(2);
    expect(result.breakdown.woodwork).toBe(2);
    expect(result.breakdown.bigChancesCreated).toBe(3);
    expect(result.rawPoints).toBe(10);
  });

  it('mirrors big chances created against big chances missed', () => {
    const created = computeMatchPoints(
      { ...baseStat, bigChancesCreated: 2 },
      'MID',
      DEFAULT_SCORING_RULES
    );
    const missed = computeMatchPoints(
      { ...baseStat, bigChancesMissed: 2 },
      'MID',
      DEFAULT_SCORING_RULES
    );
    expect(created.rawPoints).toBe(4);
    expect(missed.rawPoints).toBe(-2);
  });

  it('omits the rare actions entirely when they did not happen', () => {
    const result = computeMatchPoints(baseStat, 'DEF', DEFAULT_SCORING_RULES);
    for (const k of ['clearanceOffLine', 'lastManTackle', 'woodwork', 'bigChancesCreated']) {
      expect(result.breakdown[k]).toBeUndefined();
    }
  });

  it('tapers attacking output upward for deeper positions', () => {
    const sot = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, shotsOnTarget: 1 }, pos, DEFAULT_SCORING_RULES).breakdown
        .shotsOnTarget;
    expect(sot('GK')).toBe(5);
    expect(sot('DEF')).toBe(2);
    expect(sot('MID')).toBe(1.5);
    expect(sot('FWD')).toBe(1);
  });

  it('tapers defensive work upward for attacking positions', () => {
    const clear = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, clearances: 2 }, pos, DEFAULT_SCORING_RULES).breakdown
        .clearances;
    expect(clear('GK')).toBe(0.5);
    expect(clear('DEF')).toBe(1);
    expect(clear('MID')).toBe(2);
    expect(clear('FWD')).toBe(3);
  });

  it('scales blame by how culpable the position is', () => {
    const red = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, redCards: 1 }, pos, DEFAULT_SCORING_RULES).breakdown
        .redCards;
    expect(red('GK')).toBe(-5);
    expect(red('FWD')).toBe(-3);

    const og = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, ownGoals: 1 }, pos, DEFAULT_SCORING_RULES).breakdown
        .ownGoals;
    expect(og('DEF')).toBe(-2);
    expect(og('FWD')).toBe(-4);

    const err = (pos: 'GK' | 'DEF' | 'MID' | 'FWD') =>
      computeMatchPoints({ ...baseStat, errorsLeadingToGoal: 1 }, pos, DEFAULT_SCORING_RULES)
        .breakdown.errorLeadingToGoal;
    expect(err('GK')).toBe(-4);
    expect(err('FWD')).toBe(-1);
  });

  it('omits a zero-valued rule rather than showing +0', () => {
    const rules = {
      ...DEFAULT_SCORING_RULES,
      tacklePoints: { GK: 0, DEF: 0, MID: 0, FWD: 0 },
    };
    const result = computeMatchPoints({ ...baseStat, tackles: 6 }, 'DEF', rules);
    expect(result.breakdown.tackles).toBeUndefined();
  });

  it('scores penalties saved and missed from match data', () => {
    const saved = computeMatchPoints({ ...baseStat, penaltiesSaved: 1 }, 'GK', DEFAULT_SCORING_RULES);
    expect(saved.breakdown.penaltySaved).toBe(5);
    const missed = computeMatchPoints({ ...baseStat, penaltiesMissed: 1 }, 'FWD', DEFAULT_SCORING_RULES);
    expect(missed.breakdown.penaltyMissed).toBe(-3); // a striker should score it
  });

  it('applies a free-form bonus in either direction', () => {
    expect(
      computeMatchPoints({ ...baseStat, bonusPoints: -5 }, 'DEF', DEFAULT_SCORING_RULES).rawPoints
    ).toBe(-5);
    expect(
      computeMatchPoints({ ...baseStat, bonusPoints: 7 }, 'DEF', DEFAULT_SCORING_RULES).rawPoints
    ).toBe(7);
  });
});


/**
 * These cases are transcribed from real Pitch API payloads (2026/2027 season)
 * so the engine is pinned against the shape the API actually returns, not the
 * shape it was originally assumed to return.
 */
describe('real Pitch API payloads', () => {
  it('scores Lukas Hornicek (GK, m_2R0ffv): 4 saves, clean sheet', () => {
    const result = computeMatchPoints(
      { ...baseStat, saves: 4, goalsConceded: 0, cleanSheet: true, minutesPlayed: 90 },
      'GK',
      DEFAULT_SCORING_RULES
    );
    expect(result.breakdown.saves).toBe(8); // 4 x 2
    expect(result.breakdown.everyNSavesBonus).toBe(1);
    expect(result.breakdown.cleanSheet).toBe(4);
    expect(result.rawPoints).toBe(13);
  });

  it('scores Antonin Kinsky (GK, m_2R0ffv): 0 saves, 2 conceded, no clean sheet', () => {
    const result = computeMatchPoints(
      { ...baseStat, saves: 0, goalsConceded: 2, cleanSheet: false, minutesPlayed: 90 },
      'GK',
      DEFAULT_SCORING_RULES
    );
    expect(result.breakdown.goalsConceded).toBe(-2);
    expect(result.breakdown.cleanSheet).toBeUndefined();
    expect(result.rawPoints).toBe(-2);
  });

  it('scores Andrew Robertson (DEF, m_2R0ffv): 68 min, team conceded 2', () => {
    const result = computeMatchPoints(
      {
        ...baseStat,
        minutesPlayed: 68,
        clearances: 2,
        ballsRecovered: 1,
        keyPasses: 1,
        shotsOnTarget: 1,
        goalsConceded: 2,
      },
      'DEF',
      DEFAULT_SCORING_RULES
    );
    expect(result.breakdown.clearances).toBe(1);
    expect(result.breakdown.ballsRecovered).toBe(1);
    expect(result.breakdown.chancesCreated).toBe(1.5); // defender creating is rarer
    expect(result.breakdown.shotsOnTarget).toBe(2);
    expect(result.breakdown.goalsConceded).toBe(-2);
    expect(result.rawPoints).toBe(3.5);
  });

  it('scores Rayan Cherki (MID, m_4HsQJz): 2 goals + 1 yellow', () => {
    const result = computeMatchPoints(
      { ...baseStat, goals: 2, yellowCards: 1 },
      'MID',
      DEFAULT_SCORING_RULES
    );
    expect(result.breakdown.goals).toBe(10);
    expect(result.breakdown.yellowCards).toBe(-1);
    expect(result.rawPoints).toBe(9);
  });

  it('scores Andrew Robertson dribbles at the defender rate', () => {
    const result = computeMatchPoints(
      { ...baseStat, dribblesSuccess: 1 },
      'DEF',
      DEFAULT_SCORING_RULES
    );
    expect(result.breakdown.dribbles).toBe(2);
  });

  it('scores Donnarumma (GK, m_4HsQJz): own goal plus 4 conceded', () => {
    const result = computeMatchPoints(
      { ...baseStat, ownGoals: 1, goalsConceded: 4 },
      'GK',
      DEFAULT_SCORING_RULES
    );
    expect(result.breakdown.ownGoals).toBe(-2);
    expect(result.breakdown.goalsConceded).toBe(-4);
    expect(result.rawPoints).toBe(-6);
  });

  it('never awards penalty saves or misses from API data alone', () => {
    // Pitch exposes no `saved_penalties` key and no penalty event type, so
    // these only ever arrive via manual adjustment.
    const result = computeMatchPoints(baseStat, 'GK', DEFAULT_SCORING_RULES);
    expect(result.breakdown.penaltySaved).toBeUndefined();
    expect(result.breakdown.penaltyMissed).toBeUndefined();
  });
});
