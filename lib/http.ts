import { NextResponse } from 'next/server';

/**
 * Read endpoints change once a day (after the matchday workflow) or when an
 * admin edits a squad. Vercel's edge serves a cached copy for a minute, then
 * keeps serving it while one background request refreshes it — visitors never
 * wait on MongoDB, and any change is live within about a minute.
 */
export const PUBLIC_CACHE = 'public, s-maxage=60, stale-while-revalidate=3600';

export function cachedJson(data: unknown, init?: { status?: number }) {
  return NextResponse.json(data, {
    status: init?.status,
    headers: { 'Cache-Control': PUBLIC_CACHE },
  });
}
