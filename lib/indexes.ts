import type { Db } from 'mongodb';
import { COLLECTIONS } from '@/lib/collections';

/**
 * Every sync and recalculation upserts by (fixtureId, playerId) or pitchId.
 * Without these, each of those writes is a full collection scan, so a matchday
 * run grows quadratically with the season and eventually blows the workflow's
 * timeout. createIndex is a no-op when the index already exists.
 */
export async function ensureIndexes(db: Db) {
  await Promise.all([
    db
      .collection(COLLECTIONS.pointsLedger)
      .createIndex({ fixtureId: 1, playerId: 1 }, { unique: true }),
    db.collection(COLLECTIONS.pointsLedger).createIndex({ playerId: 1 }),
    db
      .collection(COLLECTIONS.playerMatchStats)
      .createIndex({ fixtureId: 1, playerId: 1 }, { unique: true }),
    db.collection(COLLECTIONS.playerMatchStats).createIndex({ playerId: 1 }),
    db.collection(COLLECTIONS.fixtures).createIndex({ pitchId: 1 }, { unique: true }),
    db.collection(COLLECTIONS.fixtures).createIndex({ round: 1 }),
    db.collection(COLLECTIONS.fixtures).createIndex({ matchday: 1 }),
    db.collection(COLLECTIONS.clubs).createIndex({ pitchId: 1 }, { unique: true }),
    db.collection(COLLECTIONS.players).createIndex({ pitchId: 1 }),
    db.collection(COLLECTIONS.squadEntries).createIndex({ teamId: 1, isActive: 1 }),
    db.collection(COLLECTIONS.squadEntries).createIndex({ playerId: 1, isActive: 1 }),
  ]);
}
