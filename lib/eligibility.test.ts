import { describe, expect, it } from 'vitest';
import { ObjectId } from 'mongodb';
import {
  appearanceTeamPitchId,
  eligibilityOf,
  isDomesticLeague,
  resolverFromClubs,
} from './eligibility';
import type { Club } from './types';

const club = (pitchId: string, name: string, league: string): Club => ({
  _id: new ObjectId(),
  pitchId,
  name,
  league,
});

const NEWCASTLE = club('t_nufc', 'Newcastle United', 'Premier League');
const BARCELONA = club('t_fcb', 'Barcelona', 'La Liga');
const JUVENTUS = club('t_juve', 'Juventus', 'Europa League');

describe('isDomesticLeague', () => {
  it('accepts only the two auctioned leagues', () => {
    expect(isDomesticLeague('Premier League')).toBe(true);
    expect(isDomesticLeague('La Liga')).toBe(true);
    expect(isDomesticLeague('Champions League')).toBe(false);
    expect(isDomesticLeague('Europa League')).toBe(false);
    expect(isDomesticLeague('Serie A')).toBe(false);
    expect(isDomesticLeague(null)).toBe(false);
  });
});

describe('eligibilityOf', () => {
  it('scores a domestic club in any competition, including Europe', () => {
    expect(eligibilityOf(BARCELONA, 'Champions League').eligible).toBe(true);
    expect(eligibilityOf(NEWCASTLE, 'Premier League').eligible).toBe(true);
  });

  it('does not score a club outside the two leagues', () => {
    const verdict = eligibilityOf(JUVENTUS, 'Europa League');
    expect(verdict.eligible).toBe(false);
    expect(verdict.clubName).toBe('Juventus');
  });

  it('falls back to the fixture competition for an unseeded club', () => {
    // A Premier League fixture can only contain Premier League clubs, so a
    // missing club record there is a seeding gap, not an ineligible player.
    expect(eligibilityOf(null, 'Premier League').eligible).toBe(true);
    // Outside the domestic competitions an unplaceable club earns nothing.
    expect(eligibilityOf(null, 'Champions League').eligible).toBe(false);
  });
});

describe('appearanceTeamPitchId', () => {
  it('reads the club the player actually lined up for', () => {
    expect(appearanceTeamPitchId({ raw: { team_id: 't_juve' } })).toBe('t_juve');
  });

  it('returns null when the stored row has no usable team', () => {
    expect(appearanceTeamPitchId({ raw: {} })).toBeNull();
    expect(appearanceTeamPitchId({ raw: { team_id: '' } })).toBeNull();
    expect(appearanceTeamPitchId({ raw: { team_id: 42 } })).toBeNull();
    expect(appearanceTeamPitchId({ raw: undefined as never })).toBeNull();
  });
});

describe('resolverFromClubs', () => {
  const resolve = resolverFromClubs([NEWCASTLE, BARCELONA, JUVENTUS]);

  it('splits the Woltemade case by the club he played for, not by the player', () => {
    // Newcastle in the Premier League: counts.
    expect(resolve('t_nufc', 'Premier League').eligible).toBe(true);
    // Juventus in the Europa League, same player, same season: does not.
    expect(resolve('t_juve', 'Europa League').eligible).toBe(false);
  });

  it('keeps European points for players still at a domestic club', () => {
    expect(resolve('t_fcb', 'Champions League').eligible).toBe(true);
  });
});
