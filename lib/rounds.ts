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
