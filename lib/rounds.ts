/**
 * Gameweeks are stored as plain numeric strings ("1", "2", …). Pitch is not
 * consistent about `round_name`: most matches say "3", but some European ties
 * come back as "League Stage - Round 3". Anything that is not purely numeric
 * would otherwise become its own gameweek and, because letters sort after
 * digits, permanently pose as the newest one.
 */
export function normalizeRound(name: string | null | undefined): string | null {
  if (name == null) return null;
  const trimmed = String(name).trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return String(Number(trimmed));
  const trailing = trimmed.match(/(\d+)\s*$/);
  return trailing ? String(Number(trailing[1])) : trimmed;
}

/** Newest-first: numeric rounds descending, any non-numeric leftovers last. */
export function compareRoundsDesc(a: string, b: string): number {
  const na = Number(a);
  const nb = Number(b);
  const aNum = Number.isFinite(na);
  const bNum = Number.isFinite(nb);
  if (aNum && bNum) return nb - na;
  if (aNum) return -1;
  if (bNum) return 1;
  return b.localeCompare(a);
}

/**
 * The gameweek being played right now is not the highest round number: a
 * rescheduled fixture (La Liga moves games for the Supercopa) can be played
 * weeks early under round 23 and would otherwise freeze the "latest" pointer
 * there. Each round is placed in time by the median kickoff of its fixtures, so
 * one or two outliers cannot drag it, and the most recent round wins.
 *
 * A round only counts once it has `minFixtures` games in, so the table does not
 * flip to a new gameweek on its Friday opener and show everyone on +0. If no
 * round reaches the bar, every round is eligible again.
 */
export function pickLatestRound(
  fixtures: Array<{ round?: string | null; date?: Date | string | null }>,
  minFixtures = 1
): string | null {
  const byRound = new Map<string, number[]>();
  for (const f of fixtures) {
    if (!f.round || !f.date) continue;
    const t = new Date(f.date).getTime();
    if (!Number.isFinite(t)) continue;
    const list = byRound.get(f.round) ?? [];
    list.push(t);
    byRound.set(f.round, list);
  }

  const all = Array.from(byRound.entries());
  const qualified = all.filter(([, times]) => times.length >= minFixtures);
  const pool = qualified.length ? qualified : all;

  let latest: string | null = null;
  let latestMedian = -Infinity;
  for (const [round, times] of pool) {
    times.sort((x, y) => x - y);
    const mid = Math.floor(times.length / 2);
    const median = times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
    if (
      median > latestMedian ||
      (median === latestMedian && latest !== null && compareRoundsDesc(round, latest) < 0)
    ) {
      latest = round;
      latestMedian = median;
    }
  }
  return latest;
}

// ---------------------------------------------------------------------------
// Matchday keys. Domestic and European rounds run on different calendars, so
// they are kept apart: "L15" is League matchday 15 (Premier League + La Liga
// round 15), "E7" is the seventh European midweek of the season (Champions,
// Europa and Conference League games of that week together — their official
// matchday numbers do not line up with each other).
// ---------------------------------------------------------------------------

export type MatchdayFixture = {
  id: string;
  domestic: boolean;
  round: string | null | undefined;
  date: Date | string | null | undefined;
};

/** A European week needs this many games to be its own matchday; a stray
 *  rescheduled tie joins the nearest real one instead. */
const MIN_EUROPE_WEEK_FIXTURES = 4;

function weekStartUtc(d: Date): number {
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
}

export function assignMatchdayKeys(fixtures: MatchdayFixture[]): Map<string, string | null> {
  const keys = new Map<string, string | null>();
  const europeWeek = new Map<string, number>();
  const weekCounts = new Map<number, number>();

  for (const f of fixtures) {
    if (f.domestic) {
      const r = normalizeRound(f.round);
      keys.set(f.id, r && /^\d+$/.test(r) ? `L${r}` : null);
      continue;
    }
    const t = f.date ? new Date(f.date) : null;
    if (!t || !Number.isFinite(t.getTime())) {
      keys.set(f.id, null);
      continue;
    }
    const w = weekStartUtc(t);
    europeWeek.set(f.id, w);
    weekCounts.set(w, (weekCounts.get(w) ?? 0) + 1);
  }

  const weeks = Array.from(weekCounts.keys()).sort((a, b) => a - b);
  const real = weeks.filter((w) => (weekCounts.get(w) ?? 0) >= MIN_EUROPE_WEEK_FIXTURES);
  const numbered = real.length ? real : weeks;
  const numberOf = new Map(numbered.map((w, i) => [w, i + 1]));
  const resolve = (w: number) => {
    if (numberOf.has(w)) return numberOf.get(w)!;
    const before = numbered.filter((n) => n < w);
    const anchor = before.length ? before[before.length - 1] : numbered[0];
    return numberOf.get(anchor)!;
  };

  for (const [id, w] of Array.from(europeWeek.entries())) keys.set(id, `E${resolve(w)}`);
  return keys;
}

/** "L15" -> "League MD 15", "E7" -> "Europe MD 7". */
export function formatMatchday(key: string | null | undefined): string {
  if (!key) return '—';
  const m = /^([LE])(\d+)$/.exec(key);
  if (!m) return /^\d+$/.test(key) ? `Gameweek ${key}` : key;
  return `${m[1] === 'L' ? 'League' : 'Europe'} MD ${m[2]}`;
}

/** Compact form for chart axes and chips: "L15", "E7". */
export function shortMatchday(key: string | null | undefined): string {
  return key ?? '?';
}

/** Matchday keys, newest first, placed in time by each one's median kickoff. */
export function orderMatchdaysNewestFirst(
  fixtures: Array<{ round?: string | null; date?: Date | string | null }>
): string[] {
  const byRound = new Map<string, number[]>();
  for (const f of fixtures) {
    if (!f.round || !f.date) continue;
    const t = new Date(f.date).getTime();
    if (!Number.isFinite(t)) continue;
    const list = byRound.get(f.round) ?? [];
    list.push(t);
    byRound.set(f.round, list);
  }
  const median = (times: number[]) => {
    const s = times.slice().sort((x, y) => x - y);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  };
  const byDate = Array.from(byRound.entries())
    .map(([key, times]) => ({ key, at: median(times) }))
    .sort((a, b) => b.at - a.at || compareRoundsDesc(a.key, b.key))
    .map((r) => r.key);

  // Postponed games can put League MD 6's median after MD 7's. Keep where
  // League and Europe interleave, but within each kind count down in order.
  const kindOf = (k: string) => (/^[LE]\d+$/.test(k) ? k[0] : '');
  const numberOf = (k: string) => Number(k.slice(1));
  const sortedByKind = new Map<string, string[]>();
  for (const k of byDate) {
    const kind = kindOf(k);
    if (!kind) continue;
    sortedByKind.set(kind, [...(sortedByKind.get(kind) ?? []), k]);
  }
  for (const list of Array.from(sortedByKind.values())) list.sort((a, b) => numberOf(b) - numberOf(a));
  const cursor = new Map<string, number>();
  return byDate.map((k) => {
    const kind = kindOf(k);
    if (!kind) return k;
    const i = cursor.get(kind) ?? 0;
    cursor.set(kind, i + 1);
    return sortedByKind.get(kind)![i];
  });
}

/** "L15" -> { kind: 'League', number: '15' }, for two-line badges. */
export function splitMatchday(key: string | null | undefined): { kind: string; number: string } {
  const m = key ? /^([LE])(\d+)$/.exec(key) : null;
  if (!m) return { kind: 'GW', number: key ?? '?' };
  return { kind: m[1] === 'L' ? 'League MD' : 'Europe MD', number: m[2] };
}
