import { describe, expect, it } from 'vitest';
import {
  assignMatchdayKeys,
  compareRoundsDesc,
  formatMatchday,
  normalizeRound,
  orderMatchdaysNewestFirst,
  pickLatestRound,
  splitMatchday,
} from './rounds';

describe('normalizeRound', () => {
  it('keeps plain numbers', () => expect(normalizeRound('14')).toBe('14'));
  it('strips Pitch labels to the number', () =>
    expect(normalizeRound('League Stage - Round 3')).toBe('3'));
  it('drops leading zeros', () => expect(normalizeRound('03')).toBe('3'));
  it('handles empty values', () => {
    expect(normalizeRound(null)).toBeNull();
    expect(normalizeRound('  ')).toBeNull();
  });
  it('leaves unnumbered labels alone', () => expect(normalizeRound('Final')).toBe('Final'));
});

describe('compareRoundsDesc', () => {
  it('sorts numerically, newest first, text last', () => {
    expect(['2', 'Final', '16', '3', '23'].sort(compareRoundsDesc)).toEqual([
      '23',
      '16',
      '3',
      '2',
      'Final',
    ]);
  });
});

describe('pickLatestRound', () => {
  const at = (d: string) => new Date(`${d}T20:00:00Z`);
  it('ignores a rescheduled game played early under a high round number', () => {
    const fixtures = [
      ...Array.from({ length: 10 }, () => ({ round: '14', date: at('2026-11-30') })),
      ...Array.from({ length: 10 }, () => ({ round: '15', date: at('2026-12-07') })),
      { round: '23', date: at('2026-12-02') },
      { round: '23', date: at('2026-12-02') },
    ];
    expect(pickLatestRound(fixtures)).toBe('15');
  });
  it('is not dragged by one postponed match', () => {
    const fixtures = [
      ...Array.from({ length: 9 }, () => ({ round: '8', date: at('2026-10-05') })),
      { round: '8', date: at('2026-12-09') },
      ...Array.from({ length: 10 }, () => ({ round: '15', date: at('2026-12-07') })),
    ];
    expect(pickLatestRound(fixtures)).toBe('15');
  });
  it('returns null with no fixtures', () => expect(pickLatestRound([])).toBeNull());
  it('waits for a new round to fill before switching to it', () => {
    const fixtures = [
      ...Array.from({ length: 10 }, () => ({ round: '15', date: at('2026-12-07') })),
      { round: '16', date: at('2026-12-11') },
    ];
    expect(pickLatestRound(fixtures, 5)).toBe('15');
    expect(pickLatestRound(fixtures, 1)).toBe('16');
  });
  it('falls back to any round when none meets the bar', () =>
    expect(pickLatestRound([{ round: '1', date: at('2026-08-21') }], 5)).toBe('1'));
});

describe('assignMatchdayKeys', () => {
  const eu = (id: string, date: string) => ({ id, domestic: false, round: '1', date: `${date}T19:00:00Z` });
  it('keys domestic fixtures by their round', () => {
    const keys = assignMatchdayKeys([
      { id: 'a', domestic: true, round: '15', date: '2026-12-06T15:00:00Z' },
      { id: 'b', domestic: true, round: 'League Stage - Round 3', date: '2026-09-01T15:00:00Z' },
    ]);
    expect(keys.get('a')).toBe('L15');
    expect(keys.get('b')).toBe('L3');
  });
  it('numbers European midweeks in date order, whatever each cup calls them', () => {
    const fixtures = [
      ...['1', '2', '3', '4'].map((n) => eu(`ucl${n}`, '2026-09-09')), // Wed
      ...['1', '2', '3', '4'].map((n) => eu(`uel${n}`, '2026-09-17')), // next Thu
      ...['1', '2'].map((n) => eu(`ucl6-${n}`, '2026-12-08')), // Tue
      ...['1', '2'].map((n) => eu(`uecl5-${n}`, '2026-12-10')), // Thu, same week
    ];
    const keys = assignMatchdayKeys(fixtures);
    expect(keys.get('ucl1')).toBe('E1');
    expect(keys.get('uel1')).toBe('E2');
    expect(keys.get('ucl6-1')).toBe('E3');
    expect(keys.get('uecl5-2')).toBe('E3');
  });
  it('folds a stray rescheduled tie into the previous European matchday', () => {
    const fixtures = [
      ...['1', '2', '3', '4'].map((n) => eu(`w1-${n}`, '2026-10-14')),
      eu('stray', '2026-10-28'),
      ...['1', '2', '3', '4'].map((n) => eu(`w2-${n}`, '2026-11-04')),
    ];
    const keys = assignMatchdayKeys(fixtures);
    expect(keys.get('stray')).toBe('E1');
    expect(keys.get('w2-1')).toBe('E2');
  });
});

describe('matchday labels', () => {
  it('formats keys', () => {
    expect(formatMatchday('L15')).toBe('League MD 15');
    expect(formatMatchday('E7')).toBe('Europe MD 7');
    expect(formatMatchday('3')).toBe('Gameweek 3');
    expect(splitMatchday('E7')).toEqual({ kind: 'Europe MD', number: '7' });
  });
  it('orders League and Europe matchdays by when they were played', () => {
    const at = (d: string) => `${d}T20:00:00Z`;
    expect(
      orderMatchdaysNewestFirst([
        { round: 'L14', date: at('2026-11-29') },
        { round: 'E6', date: at('2026-12-09') },
        { round: 'L15', date: at('2026-12-06') },
      ])
    ).toEqual(['E6', 'L15', 'L14']);
  });
  it('keeps each kind in number order despite postponed games', () => {
    const at = (d: string) => `${d}T20:00:00Z`;
    expect(
      orderMatchdaysNewestFirst([
        { round: 'L6', date: at('2026-10-21') },
        { round: 'L7', date: at('2026-10-19') },
        { round: 'E4', date: at('2026-10-20') },
      ])
    ).toEqual(['L7', 'E4', 'L6']);
  });
});
