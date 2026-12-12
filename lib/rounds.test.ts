import { describe, expect, it } from 'vitest';
import { compareRoundsDesc, normalizeRound, pickLatestRound } from './rounds';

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
