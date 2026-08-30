import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';

export async function GET() {
  const db = await getDb();
  const clubs = await db.collection(COLLECTIONS.clubs).find({}).sort({ name: 1 }).toArray();
  return NextResponse.json({
    clubs: clubs.map((c) => ({
      id: c._id.toString(),
      name: c.name,
      league: c.league,
      pitchId: c.pitchId,
    })),
  });
}
