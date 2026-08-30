import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { COLLECTIONS } from '@/lib/collections';
import { auditSquads } from '@/lib/audit';
import { isManageAuthorized } from '@/lib/manage-auth';

export async function POST(request: NextRequest) {
  if (!isManageAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as { locked?: boolean; force?: boolean };
  const locked = body.locked !== false;

  const db = await getDb();

  if (locked) {
    // Locking is meant to be permanent for the season, so refuse to freeze an
    // incomplete set rather than trapping a team at 1x scoring.
    const audits = await auditSquads();
    const incomplete = audits.filter((a) => !a.captain || !a.viceCaptain);
    if (incomplete.length > 0 && !body.force) {
      return NextResponse.json(
        {
          error: 'Every team needs a captain and vice-captain before locking',
          incomplete: incomplete.map((a) => a.name),
        },
        { status: 400 }
      );
    }
  }

  await db.collection(COLLECTIONS.config).updateOne(
    { _id: 'app_config' as never },
    { $set: { captainsLocked: locked, captainsLockedAt: locked ? new Date() : null } }
  );

  return NextResponse.json({ ok: true, captainsLocked: locked });
}
