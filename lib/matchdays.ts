import type { AnyBulkWriteOperation, Db } from 'mongodb';
import { COLLECTIONS } from '@/lib/collections';
import { isDomesticLeague } from '@/lib/eligibility';
import { assignMatchdayKeys } from '@/lib/rounds';
import type { Fixture } from '@/lib/types';

/**
 * Recomputes every fixture's `matchday` key ("L15" / "E7"). European weeks are
 * numbered across the whole season, so a newly synced week can only be placed
 * by looking at all of them — cheap: one read of ~600 small documents and a
 * write only where a key changed.
 */
export async function refreshMatchdays(db: Db): Promise<number> {
  const col = db.collection<Fixture>(COLLECTIONS.fixtures);
  const fixtures = await col
    .find({}, { projection: { league: 1, round: 1, date: 1, matchday: 1 } })
    .toArray();

  const keys = assignMatchdayKeys(
    fixtures.map((f) => ({
      id: f._id.toString(),
      domestic: isDomesticLeague(f.league),
      round: f.round,
      date: f.date,
    }))
  );

  const ops: AnyBulkWriteOperation<Fixture>[] = [];
  for (const f of fixtures) {
    const key = keys.get(f._id.toString()) ?? null;
    if ((f.matchday ?? null) !== key) {
      ops.push({ updateOne: { filter: { _id: f._id }, update: { $set: { matchday: key } } } });
    }
  }
  for (let i = 0; i < ops.length; i += 100) {
    await col.bulkWrite(ops.slice(i, i + 100), { ordered: false });
  }
  return ops.length;
}
