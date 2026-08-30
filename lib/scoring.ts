import type { PlayerMatchStat, PlayerPosition, ScoringRulesPayload } from '@/lib/types';

export function computeMatchPoints(
  stat: Pick<
    PlayerMatchStat,
    | 'minutesPlayed'
    | 'goals'
    | 'assists'
    | 'shotsOnTarget'
    | 'keyPasses'
    | 'dribblesSuccess'
    | 'saves'
    | 'clearances'
    | 'ballsRecovered'
    | 'penaltiesSaved'
    | 'penaltiesMissed'
    | 'goalsConceded'
    | 'ownGoals'
    | 'yellowCards'
    | 'redCards'
    | 'cleanSheet'
    | 'isMotm'
    | 'ownGoalHatTrick'
    | 'bonusPoints'
    | 'penaltiesWon'
    | 'penaltiesConceded'
    | 'errorsLeadingToGoal'
    | 'bigChancesMissed'
    | 'bigChancesCreated'
    | 'clearancesOffLine'
    | 'lastManTackles'
    | 'woodworkHits'
    | 'tackles'
    | 'interceptions'
    | 'blocks'
    | 'foulsCommitted'
  >,
  position: PlayerPosition,
  rules: ScoringRulesPayload
): { breakdown: Record<string, number>; rawPoints: number } {
  const breakdown: Record<string, number> = {};

  if (stat.goals > 0) {
    breakdown.goals = stat.goals * rules.goalPoints[position];
  }
  if (stat.assists > 0) {
    breakdown.assists = stat.assists * rules.assistPoints[position];
  }
  if (stat.goals >= 3) {
    breakdown.hatTrickBonus = rules.hatTrickBonus[position];
  }
  if (stat.assists >= 3) {
    breakdown.hatTrickAssistBonus = rules.hatTrickAssistBonus[position];
  }
  if (stat.keyPasses > 0) {
    breakdown.chancesCreated = stat.keyPasses * rules.chanceCreatedPoints[position];
  }
  if (stat.shotsOnTarget > 0) {
    breakdown.shotsOnTarget = stat.shotsOnTarget * rules.shotOnTargetPoints[position];
  }
  if (stat.dribblesSuccess > 0 && rules.dribblePoints[position] !== 0) {
    breakdown.dribbles = stat.dribblesSuccess * rules.dribblePoints[position];
  }
  if (stat.cleanSheet && rules.cleanSheetPoints[position] !== 0) {
    breakdown.cleanSheet = rules.cleanSheetPoints[position];
  }
  if (stat.saves > 0 && rules.savePoints[position] !== 0) {
    breakdown.saves = stat.saves * rules.savePoints[position];
  }
  if (position === 'GK' && rules.everyNSavesBonus.n > 0) {
    const saveBonusCount = Math.floor(stat.saves / rules.everyNSavesBonus.n);
    if (saveBonusCount > 0) {
      breakdown.everyNSavesBonus = saveBonusCount * rules.everyNSavesBonus.points;
    }
  }
  if (stat.clearances > 0) {
    breakdown.clearances = stat.clearances * rules.clearancePoints[position];
  }
  if (stat.ballsRecovered > 0 && rules.ballRecoveredPoints[position] !== 0) {
    breakdown.ballsRecovered = stat.ballsRecovered * rules.ballRecoveredPoints[position];
  }
  if (stat.penaltiesSaved > 0) {
    breakdown.penaltySaved = stat.penaltiesSaved * rules.penaltySavedPoints;
  }
  if ((position === 'GK' || position === 'DEF') && stat.goalsConceded > 0) {
    breakdown.goalsConceded = stat.goalsConceded * rules.goalConcededPenalty;
  }
  if (stat.penaltiesMissed > 0) {
    breakdown.penaltyMissed = stat.penaltiesMissed * rules.penaltyMissedPenalty[position];
  }
  if (stat.yellowCards > 0 && rules.yellowCardPenalty[position] !== 0) {
    breakdown.yellowCards = stat.yellowCards * rules.yellowCardPenalty[position];
  }
  if (stat.redCards > 0) {
    breakdown.redCards = stat.redCards * rules.redCardPenalty[position];
  }
  if (stat.ownGoals > 0) {
    breakdown.ownGoals = stat.ownGoals * rules.ownGoalPenalty[position];
  }
  // -30 is severe enough that it is never inferred; it must be confirmed in
  // league-config.json before it applies.
  if (stat.ownGoalHatTrick) {
    breakdown.ownGoalHatTrick = rules.ownGoalHatTrickPenalty;
  }
  if (stat.bonusPoints) {
    breakdown.manualAdjustment = stat.bonusPoints;
  }
  if (stat.isMotm && rules.motmBonus[position] !== 0) {
    breakdown.motm = rules.motmBonus[position];
  }

  // A zero rule value means the action is not scored, so it produces no
  // breakdown entry rather than a noisy "+0".
  const perAction: Array<[string, number, number]> = [
    ['penaltiesWon', stat.penaltiesWon, rules.penaltyWonPoints[position]],
    ['penaltiesConceded', stat.penaltiesConceded, rules.penaltyConcededPenalty[position]],
    ['errorLeadingToGoal', stat.errorsLeadingToGoal, rules.errorLeadingToGoalPenalty[position]],
    ['bigChancesMissed', stat.bigChancesMissed, rules.bigChanceMissedPenalty[position]],
    ['bigChancesCreated', stat.bigChancesCreated, rules.bigChanceCreatedPoints[position]],
    ['clearanceOffLine', stat.clearancesOffLine, rules.clearanceOffLinePoints[position]],
    ['lastManTackle', stat.lastManTackles, rules.lastManTacklePoints[position]],
    ['woodwork', stat.woodworkHits, rules.woodworkPoints[position]],
    ['tackles', stat.tackles, rules.tacklePoints[position]],
    ['interceptions', stat.interceptions, rules.interceptionPoints[position]],
    ['blocks', stat.blocks, rules.blockPoints[position]],
    ['foulsCommitted', stat.foulsCommitted, rules.foulPenalty[position]],
  ];
  for (const [key, count, points] of perAction) {
    if (count > 0 && points !== 0) breakdown[key] = count * points;
  }

  const rawPoints = round2(Object.values(breakdown).reduce((sum, v) => sum + v, 0));
  return { breakdown, rawPoints };
}

/** Clearances are worth 0.5, so totals can land on binary-float noise like 6.999999. */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export const DEFAULT_SCORING_RULES: ScoringRulesPayload = {
  goalPoints: { GK: 10, DEF: 6, MID: 5, FWD: 4 },
  assistPoints: { GK: 5, DEF: 4, MID: 3, FWD: 3 },
  hatTrickBonus: { GK: 100, DEF: 30, MID: 15, FWD: 10 },
  hatTrickAssistBonus: { GK: 100, DEF: 30, MID: 15, FWD: 10 },
  chanceCreatedPoints: { GK: 3, DEF: 1.5, MID: 1, FWD: 1 },
  shotOnTargetPoints: { GK: 5, DEF: 2, MID: 1.5, FWD: 1 },
  dribblePoints: { GK: 3, DEF: 2, MID: 1.5, FWD: 1 },
  cleanSheetPoints: { GK: 4, DEF: 4, MID: 1, FWD: 0 },
  savePoints: { GK: 2, DEF: 0, MID: 0, FWD: 0 },
  everyNSavesBonus: { n: 3, points: 1 },
  clearancePoints: { GK: 0.25, DEF: 0.5, MID: 1, FWD: 1.5 },
  ballRecoveredPoints: { GK: 0, DEF: 1, MID: 1.5, FWD: 2 },
  penaltySavedPoints: 5,
  goalConcededPenalty: -1,
  penaltyMissedPenalty: { GK: -1, DEF: -1.5, MID: -2, FWD: -3 },
  yellowCardPenalty: { GK: -1, DEF: -0.5, MID: -1, FWD: -2 },
  redCardPenalty: { GK: -5, DEF: -4, MID: -3, FWD: -3 },
  ownGoalPenalty: { GK: -2, DEF: -2, MID: -3, FWD: -4 },
  ownGoalHatTrickPenalty: -30,
  motmBonus: { GK: 7, DEF: 7, MID: 6, FWD: 5 },
  captainMultiplier: 2,
  viceCaptainMultiplier: 1.5,

  penaltyWonPoints: { GK: 5, DEF: 4, MID: 2, FWD: 2 },
  penaltyConcededPenalty: { GK: -3, DEF: -2, MID: -2.5, FWD: -3 },
  errorLeadingToGoalPenalty: { GK: -4, DEF: -3, MID: -2, FWD: -1 },
  bigChanceMissedPenalty: { GK: -0.5, DEF: -0.5, MID: -1, FWD: -2 },
  bigChanceCreatedPoints: { GK: 5, DEF: 3, MID: 2, FWD: 2 },
  clearanceOffLinePoints: { GK: 2, DEF: 3, MID: 4, FWD: 5 },
  lastManTacklePoints: { GK: 2, DEF: 2, MID: 3, FWD: 4 },
  woodworkPoints: { GK: 5, DEF: 2, MID: 1.5, FWD: 1 },
  tacklePoints: { GK: 0.5, DEF: 0.5, MID: 1, FWD: 1 },
  interceptionPoints: { GK: 0.5, DEF: 0.5, MID: 1, FWD: 1.5 },
  blockPoints: { GK: 1, DEF: 1, MID: 1.5, FWD: 2 },
  foulPenalty: { GK: -1, DEF: -0.5, MID: -0.5, FWD: -0.5 },
};
