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
    expect(result.breakdown.hatTrickBonus).toBe(10);
    expect(result.rawPoints).toBe(25);
  });

  it('adds hat-trick assist bonus for 3+ assists', () => {
    const result = computeMatchPoints({ ...baseStat, assists: 3 }, 'MID', DEFAULT_SCORING_RULES);
    expect(result.breakdown.hatTrickAssistBonus).toBe(15);
    expect(result.rawPoints).toBe(24);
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

  it('scores recoveries for every outfield position but not keepers', () => {
    for (const pos of ['DEF', 'MID', 'FWD'] as const) {
      expect(
        computeMatchPoints({ ...baseStat, ballsRecovered: 4 }, pos, DEFAULT_SCORING_RULES).breakdown
          .ballsRecovered
      ).toBe(4);
    }
    // A keeper collecting the ball is not a defensive action.
    expect(
      computeMatchPoints({ ...baseStat, ballsRecovered: 4 }, 'GK', DEFAULT_SCORING_RULES).breakdown
        .ballsRecovered
    ).toBeUndefined();
  });

  it('restricts the every-3-saves bonus to goalkeepers', () => {
    const def = computeMatchPoints({ ...baseStat, saves: 3 }, 'DEF', DEFAULT_SCORING_RULES);
    expect(def.breakdown.everyNSavesBonus).toBeUndefined();
  });

  it('awards the MOTM bonus only when flagged', () => {
    const withMotm = computeMatchPoints({ ...baseStat, isMotm: true }, 'FWD', DEFAULT_SCORING_RULES);
    expect(withMotm.breakdown.motm).toBe(5);
    expect(computeMatchPoints(baseStat, 'FWD', DEFAULT_SCORING_RULES).breakdown.motm).toBeUndefined();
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

  it('scores penalties saved and missed once league-config supplies them', () => {
    const saved = computeMatchPoints({ ...baseStat, penaltiesSaved: 1 }, 'GK', DEFAULT_SCORING_RULES);
    expect(saved.breakdown.penaltySaved).toBe(5);
    const missed = computeMatchPoints({ ...baseStat, penaltiesMissed: 1 }, 'FWD', DEFAULT_SCORING_RULES);
    expect(missed.breakdown.penaltyMissed).toBe(-2);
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
    expect(result.breakdown.chancesCreated).toBe(1);
    expect(result.breakdown.shotsOnTarget).toBe(1);
    expect(result.breakdown.goalsConceded).toBe(-2);
    expect(result.rawPoints).toBe(2);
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
